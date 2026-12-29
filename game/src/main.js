// Aurora Curling Club — game loop, keyboard/mouse input, camera,
// aim preview, AI turn timing, and ?shot= screenshot poses.
// Keyboard alone can play the whole match: arrows aim/power, Q/E spin,
// hold+release Space to throw, hold Space to sweep, P pause, R restart.
'use strict';

function updateGame(state, dt, input) {
  input = input || {};
  var events = [];
  if (input.pause) { state.paused = !state.paused; }
  if (input.help) { state.help = !state.help; }
  if (input.mute) { state.muted = SoundBank.toggleMute(); }
  if (state.paused || state.help) return events;
  state.time += dt;
  if (state.banner.t > 0 && state.banner.t < 900) state.banner.t -= dt;
  updateParticles(state, dt);

  if (input.difficulty && state.phase !== 'slide') {
    state.difficulty = (state.difficulty + 1) % 3;
    state.message = 'AI level: ' + AI_LEVELS[state.difficulty].name + ' (applies to the next AI stone).';
    events.push({ type: 'click' });
  }

  if (state.phase === 'aim') {
    if (input.setAngle != null) state.aim.angle = clamp(input.setAngle, -0.16, 0.16);
    if (input.angleDelta) state.aim.angle = clamp(state.aim.angle + input.angleDelta * dt, -0.16, 0.16);
    if (input.powerDelta) state.aim.power = clamp(state.aim.power + input.powerDelta, 5, 100);
    if (input.spinSet) state.aim.spin = input.spinSet;
    if (input.chargeHeld) {
      state.aim.chargeT += dt;
      state.aim.charging = state.aim.chargeT > 0.15;
      if (state.aim.charging) state.aim.power = clamp(state.aim.power + 52 * dt, 5, 100);
    } else {
      if (state._chargeWas) {
        // Release: throw at the charged power.
        var stone = deliver(state, 'you', state.aim.angle, powerToSpeed(state.aim.power), state.aim.spin,
          state.aim.power > 64 ? 'takeout' : state.aim.power < 41 ? 'guard' : 'draw', 'your delivery');
        events.push({ type: 'throw', stone: stone });
        state.message = 'Stone away! Hold Space / mouse to sweep it farther and straighter.';
      }
      state.aim.chargeT = 0;
      state.aim.charging = false;
    }
    state._chargeWas = !!input.chargeHeld;
    if (state.phase === 'aim') refreshPreview(state, 'you', state.aim.angle, powerToSpeed(state.aim.power), state.aim.spin);
  } else if (state.phase === 'aiAim') {
    state.phaseT += dt;
    if (!state.aiPlan) {
      state.aiPlan = aiChooseShot(state, 'ai');
      refreshPreview(state, 'ai', state.aiPlan.angle, state.aiPlan.speed, state.aiPlan.spin);
      state.message = 'AI skip calls: ' + state.aiPlan.label + '.';
    }
    if (state.phaseT > 1.1) {
      var plan = state.aiPlan;
      deliver(state, 'ai', plan.angle, plan.speed, plan.spin, plan.kind, plan.label);
      events.push({ type: 'throw' });
      state.message = 'AI throws a ' + plan.kind + ' — ' + plan.label + '.';
    }
  } else if (state.phase === 'slide') {
    var st = activeStone(state);
    var wantSweep = st && st.team === 'you'
      ? !!(input.sweepHeld || input.chargeHeld)
      : aiSweepDecision(state);
    var intensity = updateSweep(state, wantSweep, dt);
    var physEvents = stepPhysics(state, dt, intensity);
    physEvents.forEach(function (e) {
      events.push(e);
      if (e.type === 'collision' && e.impact > 0.7) {
        spawnParticles(state, e.x, e.y, Math.min(16, 4 + e.impact * 2), '#ffffff', 1.1);
        if (e.impact > 2.2) setBanner(state, 'TAKEOUT!', 'Granite on granite at ' + e.impact.toFixed(1) + ' m/s', 1.4);
      }
      if (e.type === 'removed') spawnParticles(state, e.stone.x, Math.min(e.stone.y, SHEET.backY), 10, '#b0bec5', 0.9);
    });
    if (st && !st.removed) {
      state.trail.push({ x: st.x, y: st.y });
      if (state.trail.length > 46) state.trail.shift();
      if (intensity > 0.3 && Math.hypot(st.vx, st.vy) > 1) {
        spawnParticles(state, st.x, st.y + 0.55, 2, '#e1f5fe', 0.55);
      }
    }
    events.push({ type: 'slideSound', speed: st ? Math.hypot(st.vx, st.vy) : 0, sweep: intensity });
    if (allStopped(state)) {
      var result = resolveDelivery(state);
      events.push({ type: 'resolved', result: result });
      if (result.endScored) {
        if (state.phase === 'over') events.push({ type: state.winner === 'you' ? 'win' : 'lose' });
        else events.push({ type: result.endScored.scorer ? 'score' : 'blank', points: result.endScored.points });
      }
    }
  } else if (state.phase === 'endBanner') {
    state.phaseT += dt;
    if (state.phaseT > 2.8) startNextEnd(state);
  } else if (state.phase === 'over') {
    if (state.winner === 'you' && state.rng() < 0.35) {
      spawnParticles(state, (state.rng() * 2 - 1) * 2.4, 20 + state.rng() * 5, 3,
        ['#ffd60a', '#e63946', '#2ee6a8', '#38b6ff'][Math.floor(state.rng() * 4)], 0.8);
    }
  }

  updateCamera(state, dt);
  return events;
}

// Aim preview dots come from the real simulator (unswept).
function refreshPreview(state, team, angle, speed, spin) {
  var key = team + '|' + angle.toFixed(4) + '|' + speed.toFixed(3) + '|' + spin + '|' + state.stones.length + '|' + state.throwIndex;
  if (state._previewKey === key) return;
  state._previewKey = key;
  state.previewPath = simulateShot(state, team, angle, speed, spin, 'none').path;
}

function updateCamera(state, dt) {
  if (state.camLock) return;
  var ty = 11.2, tbase = 58;
  if (state.phase === 'aim' || state.phase === 'aiAim') { ty = 7.6; tbase = 72; }
  else if (state.phase === 'slide') {
    var st = activeStone(state);
    var y = st ? st.y : 10;
    ty = clamp(y + 3.2, 7.6, 20.6);
    tbase = lerp(72, 90, clamp((y - 8) / 13, 0, 1));
  } else if (state.phase === 'over') { ty = 15.5; tbase = 66; }
  var k = 1 - Math.exp(-2.4 * dt);
  state.cam.y = lerp(state.cam.y, ty, k);
  state.cam.base = lerp(state.cam.base, tbase, k);
}

// ---------- screenshot poses (?shot=cover|aim|sweep|house|takeout|scoreboard|laststone|victory) ----------
// Each pose builds a real match situation through the game's own state
// and freezes it; the maker script renders drawFrame at 1600x1000.
function poseStone(state, team, x, y) {
  var s = { id: state.nextStoneId++, team: team, x: x, y: y, vx: 0, vy: 0, spin: 1, angle: x * 1.3, removed: false };
  state.stones.push(s);
  return s;
}
function poseSetup(state, end, youScores, aiScores, hammer, throwIndex) {
  state.end = end;
  state.scores = { you: youScores.slice(), ai: aiScores.slice() };
  state.total = {
    you: youScores.reduce(function (a, b) { return a + b; }, 0),
    ai: aiScores.reduce(function (a, b) { return a + b; }, 0)
  };
  state.hammer = hammer;
  state.throwIndex = throwIndex;
  state.camLock = true;
  state.time = 3.7;
}
function applyShotPose(state, name) {
  state.stones = []; state.particles = []; state.trail = [];
  state.banner = { title: '', sub: '', t: 0 };
  state.uiScoreboardBig = false;
  state.bannerY = 0;
  state.previewPath = null; state._previewKey = null;
  if (name === 'cover') {
    poseSetup(state, 3, [1, 0], [0, 2], 'you', 7);
    poseStone(state, 'you', 0.3, 22.6); poseStone(state, 'ai', -0.95, 23.85);
    poseStone(state, 'you', 0.15, 20.15); poseStone(state, 'ai', 1.45, 21.8);
    poseStone(state, 'you', -1.65, 24.6); poseStone(state, 'ai', -0.55, 19.35);
    poseStone(state, 'ai', 2.05, 20.9);
    state.phase = 'aim';
    state.aim = { angle: -0.012, power: 46, spin: 1, charging: false, chargeT: 0 };
    state.cam = { y: 11.2, base: 58 };
    state.lastShot = { team: 'ai', kind: 'draw', label: 'draw front-right' };
    state.message = 'End 3 — you have the hammer. Red is counting 1.';
    refreshPreview(state, 'you', state.aim.angle, powerToSpeed(46), 1);
  } else if (name === 'aim') {
    poseSetup(state, 1, [], [], 'you', 1);
    poseStone(state, 'ai', -0.4, 20.05);
    state.phase = 'aim';
    state.aim = { angle: 0.035, power: 52, spin: -1, charging: true, chargeT: 0.4 };
    state.cam = { y: 7.2, base: 74 };
    state.lastShot = { team: 'ai', kind: 'guard', label: 'centre guard' };
    state.message = 'Aim with mouse or ← → · Q/E spin · release to throw.';
    refreshPreview(state, 'you', state.aim.angle, powerToSpeed(52), -1);
  } else if (name === 'sweep') {
    poseSetup(state, 2, [2], [0], 'ai', 4);
    poseStone(state, 'ai', 0.5, 23.2); poseStone(state, 'you', -0.2, 20.3);
    poseStone(state, 'ai', 1.35, 19.6);
    var st = poseStone(state, 'you', 0.25, 14.2);
    st.vx = 0.18; st.vy = 5.2; st.spin = 1;
    state.activeId = st.id;
    state.phase = 'slide';
    state.sweep.intensity = 0.92; state.sweep.active = true;
    state.cam = { y: 13.4, base: 86 };
    state.trail = [];
    for (var i = 0; i < 16; i++) state.trail.push({ x: 0.25 - i * 0.012, y: 14.2 - i * 0.42 });
    spawnParticles(state, 0.25, 14.9, 22, '#e1f5fe', 0.8);
    state.lastShot = { team: 'you', kind: 'draw', label: 'draw to the button' };
    state.message = 'SWEEP! Sweeping cuts friction 22% and halves the curl.';
  } else if (name === 'house') {
    poseSetup(state, 3, [1, 0], [0, 2], 'you', 9);
    poseStone(state, 'you', 0.25, 22.75); poseStone(state, 'you', -0.78, 23.52);
    poseStone(state, 'ai', 0.98, 23.92); poseStone(state, 'ai', -1.55, 22.15);
    poseStone(state, 'you', 1.72, 22.4); poseStone(state, 'ai', 0.1, 20.15);
    poseStone(state, 'you', -1.12, 19.8); poseStone(state, 'ai', 2.12, 24.35);
    poseStone(state, 'you', -2.25, 24.85);
    state.phase = 'aim';
    state.aim = { angle: 0.02, power: 71, spin: 1, charging: false, chargeT: 0 };
    state.cam = { y: 21.3, base: 92 };
    state.lastShot = { team: 'ai', kind: 'draw', label: 'draw back of house' };
    state.message = 'House close-up: gold rings = counting stones, with distance to the button.';
  } else if (name === 'takeout') {
    poseSetup(state, 3, [0, 2], [3, 0], 'ai', 9);
    poseStone(state, 'you', -0.85, 23.6); poseStone(state, 'ai', -0.3, 20.2);
    poseStone(state, 'you', 1.25, 20.6); poseStone(state, 'ai', 1.9, 24.5);
    var target = poseStone(state, 'you', 0.72, 23.3);
    var shooter = poseStone(state, 'ai', 0.55, 22.42);
    shooter.vx = 0.5; shooter.vy = 7.6; shooter.spin = -1;
    state.activeId = shooter.id;
    state.phase = 'slide';
    state.sweep.intensity = 0;
    // Step the real physics through the collision for an honest impact frame.
    for (var k = 0; k < 6; k++) stepPhysics(state, 1 / 120, 0);
    spawnParticles(state, target.x, target.y, 16, '#ffe082', 1.6);
    state.cam = { y: 20.9, base: 90 };
    state.trail = [];
    for (var j = 0; j < 12; j++) state.trail.push({ x: 0.55 - j * 0.02, y: 22.42 - j * 0.5 });
    setBanner(state, 'TAKEOUT!', 'AI removes the counting red stone', 2.0);
    state.lastShot = { team: 'ai', kind: 'takeout', label: 'takeout on YOU stone' };
    state.message = 'Takeout weight: granite on granite.';
  } else if (name === 'scoreboard') {
    poseSetup(state, 3, [2, 0, 3], [0, 2, 0], 'ai', 12);
    poseStone(state, 'you', 0.3, 22.7); poseStone(state, 'you', -0.8, 23.5);
    poseStone(state, 'you', 1.15, 23.4); poseStone(state, 'ai', 1.9, 24.6);
    poseStone(state, 'ai', -1.7, 21.9);
    state.phase = 'endBanner';
    state.uiScoreboardBig = true;
    state.cam = { y: 11.2, base: 58 };
    state.lastShot = { team: 'you', kind: 'draw', label: 'draw to the button' };
    state.message = 'End 3: YOU score 3. Hammer passes to AI for end 4.';
  } else if (name === 'laststone') {
    poseSetup(state, 4, [2, 0, 1], [0, 2, 2], 'you', 11);
    poseStone(state, 'ai', 0.35, 23.12); poseStone(state, 'ai', -1.02, 23.72);
    poseStone(state, 'you', 1.18, 22.62); poseStone(state, 'you', -0.15, 20.2);
    poseStone(state, 'ai', 0.95, 20.55); poseStone(state, 'you', -1.85, 24.4);
    poseStone(state, 'ai', 2.15, 24.2); poseStone(state, 'you', -2.3, 22.5);
    poseStone(state, 'ai', -0.6, 19.5);
    state.phase = 'aim';
    state.aim = { angle: 0.008, power: 47, spin: 1, charging: false, chargeT: 0 };
    state.cam = { y: 12.6, base: 62 };
    setBanner(state, 'LAST STONE', 'Draw inside 0.45 m to steal the match', 2.0);
    state.bannerY = 560;
    state.lastShot = { team: 'ai', kind: 'draw', label: 'draw to the button' };
    state.message = 'End 4, hammer stone: YOU 3 — 4 AI. One stone decides it.';
    refreshPreview(state, 'you', state.aim.angle, powerToSpeed(47), 1);
  } else if (name === 'victory') {
    poseSetup(state, 4, [2, 0, 3, 2], [0, 2, 0, 1], 'ai', 12);
    poseStone(state, 'you', 0.28, 22.8); poseStone(state, 'you', -0.85, 23.45);
    poseStone(state, 'ai', 1.25, 23.8); poseStone(state, 'you', 0.1, 20.25);
    poseStone(state, 'ai', -1.8, 22.3);
    state.phase = 'over';
    state.winner = 'you';
    state.cam = { y: 15.5, base: 66 };
    var colors = ['#ffd60a', '#e63946', '#2ee6a8', '#38b6ff', '#ff8fa3'];
    for (var c = 0; c < 90; c++) {
      spawnParticles(state, (state.rng() * 2 - 1) * 2.6, 19.5 + state.rng() * 6, 1, colors[c % colors.length], 0.7);
    }
    state.message = '';
  }
  return state;
}

// ---------- browser boot ----------
var AuroraCurling = {
  state: null,
  newMatch: function (seed, difficulty) {
    AuroraCurling.state = createMatch(seed == null ? 20261229 : seed, difficulty);
    return AuroraCurling.state;
  },
  updateGame: updateGame,
  applyShotPose: applyShotPose,
  drawFrame: drawFrame
};

if (typeof document !== 'undefined') {
  (function boot() {
    var canvas = document.getElementById('game');
    var ctx = canvas.getContext('2d');
    var params = new URLSearchParams(window.location.search);
    var shot = params.get('shot');
    var state = AuroraCurling.newMatch(20261229, 1);
    var keys = {}, pressed = {};
    var mouse = { x: 800, y: 500, down: false, speed: 0, lastX: 800, lastY: 500, lastT: 0 };
    if (shot) {
      document.body.classList.add('shot');
      applyShotPose(state, shot);
      drawFrame(ctx, state);
      return;
    }
    function handleEvents(events) {
      events.forEach(function (e) {
        if (e.type === 'throw') SoundBank.throwStone();
        else if (e.type === 'collision') SoundBank.collision(e.impact);
        else if (e.type === 'removed') SoundBank.removed();
        else if (e.type === 'score') SoundBank.score(e.points);
        else if (e.type === 'blank') SoundBank.blank();
        else if (e.type === 'win') SoundBank.win();
        else if (e.type === 'lose') SoundBank.lose();
        else if (e.type === 'click') SoundBank.click();
        else if (e.type === 'slideSound') {
          SoundBank.setSlide(clamp(e.speed / 13, 0, 1));
          SoundBank.setSweep(e.sweep);
        }
      });
      if (state.phase !== 'slide') { SoundBank.setSlide(0); SoundBank.setSweep(0); }
    }
    var lastTs = 0;
    function frame(ts) {
      var dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
      lastTs = ts;
      var input = {
        angleDelta: (keys.ArrowRight ? 0.055 : 0) - (keys.ArrowLeft ? 0.055 : 0),
        powerDelta: ((keys.ArrowUp ? 26 : 0) - (keys.ArrowDown ? 26 : 0)) * dt,
        spinSet: pressed.KeyQ ? -1 : pressed.KeyE ? 1 : 0,
        chargeHeld: !!(keys.Space || mouse.down),
        sweepHeld: !!(keys.Space || keys.KeyS || mouse.down || mouse.speed > 950),
        pause: !!pressed.KeyP,
        help: !!pressed.KeyH,
        mute: !!pressed.KeyM,
        difficulty: !!pressed.KeyD
      };
      if (pressed.KeyR) {
        var diff = state.difficulty;
        state = AuroraCurling.newMatch(20261229 + Math.floor(Math.random() * 100000), diff);
        state.message = 'New match! End 1 — you have the hammer.';
      }
      pressed = {};
      mouse.speed *= Math.pow(0.02, dt); // scrub energy decays fast
      handleEvents(updateGame(state, dt, input));
      drawFrame(ctx, state);
      requestAnimationFrame(frame);
    }
    window.addEventListener('keydown', function (ev) {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(ev.code) >= 0) ev.preventDefault();
      if (!keys[ev.code]) pressed[ev.code] = true;
      keys[ev.code] = true;
      SoundBank.unlock();
    });
    window.addEventListener('keyup', function (ev) { keys[ev.code] = false; });
    function mousePos(ev) {
      var rect = canvas.getBoundingClientRect();
      return {
        x: (ev.clientX - rect.left) / rect.width * VIEW_W,
        y: (ev.clientY - rect.top) / rect.height * VIEW_H
      };
    }
    canvas.addEventListener('mousemove', function (ev) {
      var p = mousePos(ev);
      var now = performance.now();
      var dtm = Math.max(1, now - mouse.lastT) / 1000;
      mouse.speed = Math.hypot(p.x - mouse.lastX, p.y - mouse.lastY) / dtm;
      mouse.lastX = p.x; mouse.lastY = p.y; mouse.lastT = now;
      mouse.x = p.x; mouse.y = p.y;
      if (state.phase === 'aim' && !mouse.down) {
        state.aim.angle = clamp((p.x - 800) / 7000, -0.16, 0.16);
      }
    });
    canvas.addEventListener('mousedown', function (ev) {
      SoundBank.unlock();
      var p = mousePos(ev);
      // Click the spin indicator to flip rotation.
      if (state.phase === 'aim' && p.x > 1130 && p.x < 1290 && p.y > 896 && p.y < 992) {
        state.aim.spin = -state.aim.spin;
        return;
      }
      mouse.down = true;
    });
    window.addEventListener('mouseup', function () { mouse.down = false; });
    canvas.addEventListener('wheel', function (ev) {
      ev.preventDefault();
      if (state.phase === 'aim') {
        state.aim.power = clamp(state.aim.power - Math.sign(ev.deltaY) * 1.5, 5, 100);
      }
    }, { passive: false });
    requestAnimationFrame(frame);
  })();
}
