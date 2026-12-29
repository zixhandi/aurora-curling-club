// Aurora Curling Club — match flow: 4 ends (+ extra ends while tied),
// 6 stones per team per end thrown alternately, hammer (last stone)
// passes to the team that did not score, blank ends keep the hammer,
// free-guard-zone protection for the first 4 stones, end scoring by
// stones closer to the button than the opponent's best.
'use strict';

function createMatch(seed, difficulty) {
  var state = {
    seed: seed, rng: makeRng(seed),
    difficulty: difficulty == null ? 1 : difficulty,
    end: 1, extraEnds: 0,
    scores: { you: [], ai: [] },
    total: { you: 0, ai: 0 },
    hammer: 'you',            // player throws last in end 1
    throwIndex: 0,            // 0..11 within the end
    stones: [], nextStoneId: 1,
    phase: 'aim', phaseT: 0,  // aim | aiAim | slide | endBanner | over
    aim: { angle: 0, power: 46, spin: 1, charging: false, chargeT: 0 },
    activeId: null, touched: false, snapshot: null,
    sweep: { intensity: 0, active: false },
    aiPlan: null, lastShot: null,
    banner: { title: '', sub: '', t: 0 },
    cam: { y: 11.2, base: 58 },
    time: 0, paused: false, help: false, muted: false,
    winner: null, endResult: null, particles: [], trail: [],
    message: 'End 1 — you have the hammer, so AI throws first. Watch the guard, then answer.'
  };
  state.phase = teamToThrow(state) === 'you' ? 'aim' : 'aiAim';
  return state;
}

// Non-hammer throws first, teams alternate, hammer throws stone 12.
function teamToThrow(state) {
  return state.throwIndex % 2 === 0 ? otherTeam(state.hammer) : state.hammer;
}
function stonesThrown(state, team) {
  var n = 0;
  for (var i = 0; i < state.throwIndex; i++) {
    var t = i % 2 === 0 ? otherTeam(state.hammer) : state.hammer;
    if (t === team) n++;
  }
  return n;
}
function stonesLeft(state, team) { return MATCH.stonesPerTeam - stonesThrown(state, team); }
function freeGuardActive(state) { return state.throwIndex < FGZ_STONES; }

function setBanner(state, title, sub, seconds) {
  state.banner = { title: title, sub: sub || '', t: seconds || 2.2 };
}

// Which team is counting right now, and with how many stones.
function countingStones(stones) {
  var inPlay = stones.filter(function (s) { return !s.removed && inHouse(s); })
    .map(function (s) { return { stone: s, d: distToTee(s.x, s.y) }; })
    .sort(function (a, b) { return a.d - b.d; });
  if (!inPlay.length) return { team: null, count: 0, stones: [] };
  var team = inPlay[0].stone.team;
  var oppBest = Infinity;
  inPlay.forEach(function (e) { if (e.stone.team !== team) oppBest = Math.min(oppBest, e.d); });
  var counting = inPlay.filter(function (e) { return e.stone.team === team && e.d < oppBest; });
  return { team: team, count: counting.length, stones: counting.map(function (e) { return e.stone; }) };
}

// Release a stone. Snapshots the sheet first so a free-guard violation
// can be rewound exactly.
function deliver(state, team, angle, speed, spin, kind, label) {
  state.snapshot = state.stones.filter(function (s) { return !s.removed; }).map(function (s) {
    return { id: s.id, team: s.team, x: s.x, y: s.y, spin: s.spin, angle: s.angle, guard: isGuard(s) };
  });
  var stone = {
    id: state.nextStoneId++, team: team, x: 0, y: SHEET.hackY,
    vx: Math.sin(angle) * speed, vy: Math.cos(angle) * speed,
    spin: spin, angle: 0, removed: false
  };
  state.stones.push(stone);
  state.activeId = stone.id;
  state.touched = false;
  state.phase = 'slide';
  state.phaseT = 0;
  state.sweep.intensity = 0;
  state.trail = [];
  state.lastShot = { team: team, kind: kind || 'draw', label: label || '' };
  return stone;
}

// Called once every stone is at rest after a delivery. Applies the hog
// line rule and free-guard protection, then advances the turn or scores
// the end. Returns a result object describing what happened.
function resolveDelivery(state) {
  var delivered = activeStone(state);
  var result = { hogRemoved: false, guardRestored: false, endScored: null };
  // Hog line: a delivered stone that stops short of the hog line without
  // touching another stone is removed.
  if (delivered && !delivered.removed && !state.touched &&
      delivered.y + SHEET.stoneR < SHEET.hogY) {
    delivered.removed = true;
    result.hogRemoved = true;
    setBanner(state, 'HOG LINE!', 'Stone stopped short and is removed.', 2.0);
  }
  // Free guard zone: during the first 4 stones, an opponent guard may
  // not be knocked out of play. Violation restores the sheet and the
  // delivered stone is removed instead.
  if (state.throwIndex < FGZ_STONES && state.snapshot && delivered) {
    var thrower = delivered.team;
    var violated = state.snapshot.some(function (snap) {
      if (!snap.guard || snap.team === thrower) return false;
      var now = null;
      state.stones.forEach(function (s) { if (s.id === snap.id) now = s; });
      return !now || now.removed;
    });
    if (violated) {
      result.guardRestored = true;
      var restored = state.snapshot.map(function (snap) {
        return { id: snap.id, team: snap.team, x: snap.x, y: snap.y, vx: 0, vy: 0, spin: snap.spin, angle: snap.angle, removed: false };
      });
      delivered.removed = true;
      state.stones = restored.concat([delivered]);
      setBanner(state, 'FREE GUARD ZONE', 'Guard restored — delivered stone removed.', 2.4);
    }
  }
  state.snapshot = null;
  state.activeId = null;
  state.sweep.intensity = 0;
  state.throwIndex++;
  if (state.throwIndex >= MATCH.stonesPerTeam * 2) {
    result.endScored = scoreEnd(state);
  } else {
    state.phase = teamToThrow(state) === 'you' ? 'aim' : 'aiAim';
    state.phaseT = 0;
    state.aiPlan = null;
    if (state.phase === 'aim') {
      state.aim.power = 46; state.aim.angle = 0;
      state.message = 'Your stone ' + (stonesThrown(state, 'you') + 1) + ' of 6 — aim with mouse or arrow keys.';
    }
  }
  return result;
}

// Score the finished end, rotate the hammer, and either set up the next
// end (or an extra end while tied) or finish the match.
function scoreEnd(state) {
  var count = countingStones(state.stones);
  var points = count.count;
  var scorer = count.team;
  state.scores.you.push(scorer === 'you' ? points : 0);
  state.scores.ai.push(scorer === 'ai' ? points : 0);
  if (scorer) state.total[scorer] += points;
  var endLabel = state.extraEnds > 0 ? 'Extra end' : 'End ' + state.end;
  var result = { scorer: scorer, points: points, end: state.end, extra: state.extraEnds };
  state.endResult = result;
  if (scorer) {
    setBanner(state,
      endLabel + ' — ' + TEAMS[scorer].name + ' SCORE' + (scorer === 'you' ? '' : 'S') + ' ' + points,
      'Total  YOU ' + state.total.you + ' — ' + state.total.ai + '  AI', 3.0);
    state.hammer = otherTeam(scorer); // hammer passes to the team that did not score
  } else {
    setBanner(state, endLabel + ' — BLANK', 'No score. Hammer stays with ' + TEAMS[state.hammer].name + '.', 3.0);
    // blank end: hammer unchanged
  }
  var regulationDone = state.end >= MATCH.ends;
  if (regulationDone && state.total.you !== state.total.ai) {
    state.winner = state.total.you > state.total.ai ? 'you' : 'ai';
    state.phase = 'over';
    state.phaseT = 0;
    setBanner(state, state.winner === 'you' ? 'YOU WIN THE CLUB TROPHY!' : 'AI WINS THE MATCH',
      'Final  YOU ' + state.total.you + ' — ' + state.total.ai + '  AI   ·   press R for a rematch', 999);
  } else {
    state.phase = 'endBanner';
    state.phaseT = 0;
    result.nextEnd = regulationDone ? 'extra' : state.end + 1;
  }
  return result;
}

// Clear the sheet and start the next end (called after the end banner).
function startNextEnd(state) {
  if (state.end >= MATCH.ends) state.extraEnds++;
  else state.end++;
  state.stones = [];
  state.throwIndex = 0;
  state.activeId = null;
  state.aiPlan = null;
  state.phase = teamToThrow(state) === 'you' ? 'aim' : 'aiAim';
  state.phaseT = 0;
  var label = state.extraEnds > 0 ? 'Extra end — winner takes the match!' : 'End ' + state.end + ' of ' + MATCH.ends;
  state.message = label + '  Hammer: ' + TEAMS[state.hammer].name + '.';
  setBanner(state, label.toUpperCase(), 'Hammer: ' + TEAMS[state.hammer].name + ' throws last', 2.0);
}
