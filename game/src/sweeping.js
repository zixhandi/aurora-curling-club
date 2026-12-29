// Aurora Curling Club — sweeping: two sweepers run with the delivered
// stone; holding Space / mouse (or scrubbing the mouse fast) builds
// intensity, which cuts ice friction by up to 22% and halves the curl,
// so a swept draw travels measurably farther and straighter.
'use strict';

// Update sweep intensity toward the player's/AI's intent each frame.
function updateSweep(state, wantSweep, dt) {
  var sw = state.sweep;
  var target = (wantSweep && state.phase === 'slide') ? 1 : 0;
  var rate = target > sw.intensity ? 3.2 : 1.6; // bites fast, fades slower
  sw.intensity = clamp(sw.intensity + Math.sign(target - sw.intensity) * rate * dt, 0, 1);
  if (Math.abs(target - sw.intensity) < 0.02) sw.intensity = target;
  sw.active = sw.intensity > 0.25;
  return sw.intensity;
}

// Where the two sweepers stand: either side of the stone, slightly ahead,
// brooms working the ice in front of it. phase drives the broom stroke.
function sweeperPositions(state) {
  var st = activeStone(state);
  if (!st || st.removed || st.y > SHEET.teeY - 0.8) return []; // sweepers peel off at the house
  var speed = Math.hypot(st.vx, st.vy);
  var dirx = speed > 0.1 ? st.vx / speed : 0;
  var diry = speed > 0.1 ? st.vy / speed : 1;
  var px = -diry, py = dirx; // perpendicular
  var out = [];
  for (var side = -1; side <= 1; side += 2) {
    out.push({
      x: st.x + px * side * 0.95 + dirx * 0.55,
      y: st.y + py * side * 0.95 + diry * 0.55,
      side: side,
      team: st.team,
      stroke: Math.sin(state.time * (state.sweep.active ? 13 : 3) + side * 1.7),
      running: speed > 0.4
    });
  }
  return out;
}

function activeStone(state) {
  for (var i = 0; i < state.stones.length; i++) {
    if (state.stones[i].id === state.activeId) return state.stones[i];
  }
  return null;
}
