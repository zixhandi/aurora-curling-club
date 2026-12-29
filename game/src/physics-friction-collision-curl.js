// Aurora Curling Club — stone physics: ice friction, spin curl,
// stone-on-stone elastic collisions, hog/back/sideline removals.
// One integrator drives the real game, the aim preview and the AI's
// candidate simulations, so what you preview is what physics does.
'use strict';

var PHYSICS = {
  friction: 1.5,          // m/s^2 deceleration on unswept ice
  sweepFrictionCut: 0.22, // full sweeping cuts friction by 22%
  sweepCurlCut: 0.5,      // full sweeping halves the curl
  curlK: 0.85,            // lateral curl accel = spin*curlK/(1.6+speed)
  restitution: 0.9,       // stone collision bounciness
  stopSpeed: 0.045        // below this a stone is at rest
};

// Advance every stone in `world` ({stones, activeId}) by dt seconds.
// sweepIntensity 0..1 applies to the delivered (active) stone only.
// Returns events: {type:'collision',x,y,impact} / {type:'removed',stone,why}
function stepPhysics(world, dt, sweepIntensity) {
  var events = [];
  var sub = Math.max(1, Math.ceil(dt / (1 / 160)));
  var h = dt / sub;
  for (var s = 0; s < sub; s++) {
    var i, j, st;
    for (i = 0; i < world.stones.length; i++) {
      st = world.stones[i];
      if (st.removed) continue;
      var speed = Math.hypot(st.vx, st.vy);
      if (speed <= 0) continue;
      var sweeping = st.id === world.activeId ? sweepIntensity : 0;
      // Curl: lateral acceleration perpendicular to travel, stronger as
      // the stone slows (that late bite is what makes curling curl).
      // Clockwise spin (spin=+1) curls right, counter-clockwise left.
      if (st.spin !== 0 && speed > PHYSICS.stopSpeed) {
        var curl = st.spin * PHYSICS.curlK / (1.6 + speed) *
          (1 - PHYSICS.sweepCurlCut * sweeping);
        st.vx += curl * (st.vy / speed) * h;
        st.vy += curl * (-st.vx / speed) * h;
      }
      // Friction opposite the direction of travel.
      var fric = PHYSICS.friction * (1 - PHYSICS.sweepFrictionCut * sweeping);
      var ns = speed - fric * h;
      if (ns <= PHYSICS.stopSpeed && speed < 0.35) {
        st.vx = 0; st.vy = 0;
      } else {
        var k = Math.max(0, ns) / speed;
        st.vx *= k; st.vy *= k;
      }
      st.x += st.vx * h;
      st.y += st.vy * h;
      st.angle += st.spin * speed * 0.55 * h; // handle rotation visual
      // Out of play: sidelines and back line remove a stone at once.
      if (!st.removed && (Math.abs(st.x) > SHEET.halfWidth || st.y > SHEET.backY || st.y < -2.2)) {
        st.removed = true;
        st.vx = 0; st.vy = 0;
        events.push({ type: 'removed', stone: st, why: st.y > SHEET.backY ? 'back' : 'side' });
      }
    }
    // Collisions: equal-mass elastic exchange along the line of centres,
    // with restitution and a whisper of tangential friction + spin transfer.
    for (i = 0; i < world.stones.length; i++) {
      for (j = i + 1; j < world.stones.length; j++) {
        var a = world.stones[i], b = world.stones[j];
        if (a.removed || b.removed) continue;
        var dx = b.x - a.x, dy = b.y - a.y;
        var d = Math.hypot(dx, dy), minD = SHEET.stoneR * 2;
        if (d === 0 || d >= minD) continue;
        var nx = dx / d, ny = dy / d;
        var overlap = (minD - d) / 2;
        a.x -= nx * overlap; a.y -= ny * overlap;
        b.x += nx * overlap; b.y += ny * overlap;
        var rvn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rvn >= 0) continue; // already separating
        var impulse = -(1 + PHYSICS.restitution) / 2 * rvn;
        a.vx -= impulse * nx; a.vy -= impulse * ny;
        b.vx += impulse * nx; b.vy += impulse * ny;
        // Tangential friction drags a little sideways motion across.
        var tx = -ny, ty = nx;
        var rvt = (b.vx - a.vx) * tx + (b.vy - a.vy) * ty;
        a.vx += rvt * 0.04 * tx; a.vy += rvt * 0.04 * ty;
        b.vx -= rvt * 0.04 * tx; b.vy -= rvt * 0.04 * ty;
        // Spin transfer: the struck stone picks up some rotation.
        b.spin = clamp(b.spin + a.spin * 0.35, -1, 1);
        a.spin *= 0.6;
        if (world.activeId === a.id || world.activeId === b.id) world.touched = true;
        events.push({
          type: 'collision', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2,
          impact: Math.abs(rvn), a: a, b: b
        });
      }
    }
  }
  return events;
}

function allStopped(world) {
  for (var i = 0; i < world.stones.length; i++) {
    var st = world.stones[i];
    if (!st.removed && (st.vx !== 0 || st.vy !== 0)) return false;
  }
  return true;
}

// Clone the live stones, add a hypothetical delivery, run it to rest.
// Used for the player's aim-preview dots and every AI candidate shot.
// sweepMode: 'none' | 'full' | 'auto' (sweep while predicted short of
// targetY). Returns final stones, the delivered stone's path, and events.
function simulateShot(state, team, angle, speed, spin, sweepMode, targetY) {
  var stones = state.stones.filter(function (s) { return !s.removed; }).map(function (s) {
    return { id: s.id, team: s.team, x: s.x, y: s.y, vx: 0, vy: 0, spin: s.spin, angle: s.angle, removed: false };
  });
  var delivered = {
    id: 9999, team: team, x: 0, y: SHEET.hackY,
    vx: Math.sin(angle) * speed, vy: Math.cos(angle) * speed,
    spin: spin, angle: 0, removed: false
  };
  stones.push(delivered);
  var world = { stones: stones, activeId: delivered.id, touched: false };
  var path = [{ x: 0, y: 0 }];
  var collisions = 0, t = 0, lastPath = 0;
  while (!allStopped(world) && t < 20) {
    var sweep = 0;
    if (sweepMode === 'full') sweep = 1;
    else if (sweepMode === 'auto' && !delivered.removed) {
      var v = Math.hypot(delivered.vx, delivered.vy);
      var stopY = delivered.y + (v * v) / (2 * PHYSICS.friction) *
        (delivered.vy / Math.max(0.001, v));
      if (stopY < (targetY || SHEET.teeY) - 0.25 && delivered.y < SHEET.teeY) sweep = 1;
    }
    var ev = stepPhysics(world, 1 / 90, sweep);
    for (var i = 0; i < ev.length; i++) if (ev[i].type === 'collision') collisions++;
    t += 1 / 90;
    if (t - lastPath > 0.12 && !delivered.removed) {
      path.push({ x: delivered.x, y: delivered.y });
      lastPath = t;
    }
  }
  path.push({ x: delivered.x, y: delivered.y });
  return { stones: stones, delivered: delivered, path: path, collisions: collisions, touched: world.touched };
}
