// Aurora Curling Club — AI opponent strategy. The AI plans like a skip:
// it generates candidate shots (draws to the button and to counting
// spots, guards in front of the house, takeouts on opponent stones),
// simulates each one with the real physics, scores the resulting sheet,
// and plays the best. Difficulty scales both candidate depth and the
// execution error added to the chosen shot.
'use strict';

var AI_LEVELS = [
  { name: 'ROOKIE', angleErr: 0.021, powerErr: 0.095, pickFromTop: 8, refine: 1 },
  { name: 'CLUB', angleErr: 0.006, powerErr: 0.035, pickFromTop: 3, refine: 2 },
  { name: 'PRO', angleErr: 0.0025, powerErr: 0.018, pickFromTop: 1, refine: 3 }
];

// Value of a sheet position for `team`: counting stones dominate, then
// house presence, guards protecting a lead, and hammer context.
function evaluateSheet(state, stones, team) {
  var count = countingStones(stones);
  var value = 0;
  if (count.team === team) value += 3.2 * count.count;
  else if (count.team) value -= 3.2 * count.count;
  stones.forEach(function (s) {
    if (s.removed) return;
    var d = distToTee(s.x, s.y);
    var mine = s.team === team;
    if (inHouse(s)) value += (mine ? 1 : -1) * (1.15 - d * 0.32);
    else if (isGuard(s)) {
      // A guard is worth more when its owner is counting behind it.
      var protecting = count.team === s.team;
      value += (mine ? 1 : -1) * (protecting ? 0.55 : 0.28);
    }
  });
  // Last-stone context: with hammer, blanking beats conceding a steal.
  var stonesLeftTotal = MATCH.stonesPerTeam * 2 - state.throwIndex;
  if (stonesLeftTotal <= 2 && state.hammer === team && count.team === otherTeam(team)) {
    value -= 0.8;
  }
  return value;
}

// Solve angle/speed so a draw stops near (tx,ty), iterating against the
// real simulator to absorb curl. Returns {angle, speed, spin}.
function solveDraw(state, team, tx, ty, spin, iterations) {
  var dist = Math.hypot(tx, ty - SHEET.hackY);
  var speed = Math.sqrt(2 * PHYSICS.friction * dist) * 1.01;
  var angle = Math.atan2(tx, ty - SHEET.hackY);
  for (var i = 0; i < iterations; i++) {
    var sim = simulateShot(state, team, angle, speed, spin, 'auto', ty);
    var d = sim.delivered;
    if (d.removed) { speed *= 0.94; continue; }
    var errX = tx - d.x, errY = ty - d.y;
    angle += Math.atan2(errX, Math.max(6, ty)) * 0.9;
    // Range error -> speed correction (range grows with speed^2).
    var range = Math.hypot(d.x, d.y - SHEET.hackY);
    if (range > 1) speed *= Math.sqrt(dist / range) ** 0.85;
    if (Math.hypot(errX, errY) < 0.08) break;
  }
  return { angle: angle, speed: speed, spin: spin };
}

function aiCandidates(state, team, level) {
  var opp = otherTeam(team);
  var cands = [];
  var count = countingStones(state.stones);
  function addDraw(kind, tx, ty, label) {
    [1, -1].forEach(function (spin) {
      var shot = solveDraw(state, team, tx, ty, spin, level.refine);
      cands.push({ kind: kind, label: label, angle: shot.angle, speed: shot.speed, spin: spin, targetY: ty });
    });
  }
  // Draws: button, front of house, and spots that out-count the opponent.
  addDraw('draw', 0, SHEET.teeY, 'draw to the button');
  addDraw('draw', 0.85, SHEET.teeY - 0.9, 'draw front-right');
  addDraw('draw', -0.85, SHEET.teeY - 0.9, 'draw front-left');
  addDraw('draw', 0, SHEET.teeY + 1.15, 'draw back of house');
  if (count.team === opp && count.stones.length) {
    var best = count.stones[0];
    addDraw('draw', best.x * 0.55, best.y - 0.75, 'draw to out-count');
  }
  // Guards in front of the house (centre and corners).
  addDraw('guard', 0, SHEET.teeY - SHEET.houseR - 1.15, 'centre guard');
  addDraw('guard', 1.05, SHEET.teeY - SHEET.houseR - 0.75, 'corner guard');
  addDraw('guard', -1.05, SHEET.teeY - SHEET.houseR - 0.75, 'corner guard');
  // Takeouts: hit opponent stones in/near the house. Protected guards
  // are skipped during the free-guard window — the AI knows the rule.
  state.stones.forEach(function (s) {
    if (s.removed || s.team !== opp) return;
    if (!inHouse(s) && distToTee(s.x, s.y) > SHEET.houseR + 1.2) return;
    if (freeGuardActive(state) && isGuard(s)) return;
    [11.6, 12.9].forEach(function (speed) {
      [1, -1].forEach(function (spin) {
        // Aim with curl compensation: simulate once, correct the line.
        var angle = Math.atan2(s.x, s.y - SHEET.hackY);
        for (var i = 0; i < level.refine; i++) {
          var sim = simulateShot(state, team, angle, speed, spin, 'none');
          if (sim.collisions > 0) break;
          var d = sim.delivered;
          angle += Math.atan2(s.x - d.x, Math.max(8, s.y)) * 0.8;
        }
        cands.push({
          kind: 'takeout', label: 'takeout on ' + TEAMS[opp].name + ' stone',
          angle: angle, speed: speed, spin: spin, targetY: s.y
        });
      });
    });
  });
  return cands;
}

// Pick the AI's shot: simulate every candidate, keep the best sheet,
// then add execution error scaled by difficulty.
function aiChooseShot(state, team) {
  var level = AI_LEVELS[state.difficulty];
  var cands = aiCandidates(state, team, level);
  var scored = cands.map(function (c) {
    var sim = simulateShot(state, team, c.angle, c.speed, c.spin, 'auto', c.targetY);
    var value = evaluateSheet(state, sim.stones, team);
    // A delivered stone that hogs out or flies through is a wasted stone.
    if (sim.delivered.removed) value -= 0.9;
    else if (sim.delivered.y + SHEET.stoneR < SHEET.hogY && !sim.touched) value -= 1.2;
    // Free-guard violation would restore the guard and waste the stone.
    if (freeGuardActive(state)) {
      var opp = otherTeam(team);
      var violated = state.stones.some(function (s) {
        if (s.removed || s.team !== opp || !isGuard(s)) return false;
        var after = sim.stones.filter(function (x) { return x.id === s.id; })[0];
        return !after || after.removed;
      });
      if (violated) value -= 4;
    }
    return { cand: c, value: value };
  }).sort(function (a, b) { return b.value - a.value; });
  var pickIndex = Math.floor(state.rng() * Math.min(level.pickFromTop, scored.length));
  var best = scored[pickIndex].cand;
  // Gaussian-ish execution error from the match RNG.
  function gauss() { return (state.rng() + state.rng() + state.rng() - 1.5) / 1.5; }
  return {
    kind: best.kind,
    label: best.label,
    angle: best.angle + gauss() * level.angleErr,
    speed: best.speed * (1 + gauss() * level.powerErr),
    spin: best.spin,
    targetY: best.targetY,
    value: scored[pickIndex].value
  };
}

// AI sweeping: sweep when the stone is predicted to stop short of its
// target, ease off once it has the weight.
function aiSweepDecision(state) {
  var st = activeStone(state);
  if (!st || st.removed || !state.aiPlan) return false;
  if (state.aiPlan.kind === 'takeout') return false; // keep the line true
  var v = Math.hypot(st.vx, st.vy);
  if (v < 0.6) return false;
  var stopY = st.y + (v * v) / (2 * PHYSICS.friction) * (st.vy / v);
  return stopY < (state.aiPlan.targetY || SHEET.teeY) - 0.3 && st.y < SHEET.teeY - 0.5;
}
