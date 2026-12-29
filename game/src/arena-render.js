// Aurora Curling Club — arena rendering: packed stands, banners and
// floodlights around a tilted top-down sheet with mild perspective
// (near stones draw bigger), pebbled ice with reflections and long
// shadows, granite stones with team handles, thrower, sweepers and skip.
'use strict';

// World (metres) -> screen projection. cam.y is the world y at screen
// centre, cam.base the horizontal px-per-metre there.
function project(state, wx, wy) {
  var rel = wy - state.cam.y;
  var s = state.cam.base * clamp(1 - 0.016 * rel, 0.52, 1.3);
  return {
    x: VIEW_W / 2 + wx * s,
    y: 520 - state.cam.base * TILT * (rel - 0.008 * rel * rel),
    s: s
  };
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function ellipse(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.save(); ctx.translate(x, y); ctx.scale(1, ry / rx);
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.restore();
}

// Deterministic crowd: rows of heads in both side stands.
var CROWD = (function () {
  var rng = makeRng(20261229);
  var colors = ['#c98a5e', '#cbb26a', '#4d8f84', '#c06a52', '#8fb6c4', '#d8d29a', '#cf8a96', '#7fae8c', '#a894b8', '#d3b28c'];
  var people = [];
  for (var side = 0; side < 2; side++) {
    for (var row = 0; row < 17; row++) {
      for (var i = 0; i < 34; i++) {
        var t = i / 33;
        var x = side === 0 ? 318 + t * 268 : 1014 + t * 268;
        var y = 150 + row * 52 + (rng() - 0.5) * 10;
        people.push({ x: x + (rng() - 0.5) * 8, y: y, c: colors[Math.floor(rng() * colors.length)], r: 5.5 + rng() * 2.5, bob: rng() * 6.28 });
      }
    }
  }
  return people;
})();

// Pebbled-ice speckle in world coordinates (deterministic).
var ICE_SPECKLE = (function () {
  var rng = makeRng(777);
  var pts = [];
  for (var i = 0; i < 700; i++) {
    pts.push({ x: (rng() * 2 - 1) * SHEET.halfWidth, y: -2 + rng() * 29.5, r: 0.5 + rng() * 1.4, a: 0.05 + rng() * 0.13 });
  }
  return pts;
})();

function drawArena(ctx, state) {
  // Hall backdrop: deep blue gradient, far wall sign, floodlight glows.
  var g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, '#0b1e3a'); g.addColorStop(0.45, '#12325e'); g.addColorStop(1, '#0a1830');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Aurora ribbons in the rafters (club namesake).
  ctx.save();
  ctx.globalAlpha = 0.35;
  ['#2ee6a8', '#38b6ff', '#b388ff'].forEach(function (c, i) {
    ctx.strokeStyle = c; ctx.lineWidth = 16 - i * 4; ctx.lineCap = 'round';
    ctx.beginPath();
    for (var x = 0; x <= VIEW_W; x += 80) {
      var y = 96 + i * 22 + Math.sin(x / 260 + i * 1.4 + state.time * 0.25) * 18;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  });
  ctx.restore();
  // Far-wall signs flanking the sheet (centre stays clear for the house).
  ctx.fillStyle = '#081426';
  rr(ctx, 322, 84, 252, 42, 10); ctx.fill();
  rr(ctx, 1026, 84, 252, 42, 10); ctx.fill();
  ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 3;
  rr(ctx, 322, 84, 252, 42, 10); ctx.stroke();
  rr(ctx, 1026, 84, 252, 42, 10); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 27px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('AURORA', 448, 106);
  ctx.fillText('CURLING CLUB', 1152, 106);
  // Floodlights.
  [[360, 128], [1240, 128]].forEach(function (p) {
    var rg = ctx.createRadialGradient(p[0], p[1], 4, p[0], p[1], 190);
    rg.addColorStop(0, 'rgba(255,250,210,0.55)');
    rg.addColorStop(1, 'rgba(255,250,210,0)');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.arc(p[0], p[1], 190, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff8d6';
    for (var i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(p[0] + i * 22, p[1], 8, 0, Math.PI * 2); ctx.fill(); }
  });
  // Side stands: tiered benches + crowd.
  [0, 1].forEach(function (side) {
    var x0 = side === 0 ? 306 : 1002;
    ctx.fillStyle = '#16294d';
    ctx.fillRect(x0, 132, 292, 868);
    for (var row = 0; row < 17; row++) {
      ctx.fillStyle = row % 2 ? '#1b3462' : '#14284e';
      ctx.fillRect(x0, 132 + row * 52, 292, 26);
    }
  });
  CROWD.forEach(function (p) {
    var bob = Math.sin(state.time * 2.2 + p.bob) * 1.6;
    ctx.fillStyle = p.c;
    ctx.beginPath(); ctx.arc(p.x, p.y + bob, p.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,220,190,0.9)';
    ctx.beginPath(); ctx.arc(p.x, p.y - p.r * 0.85 + bob, p.r * 0.55, 0, Math.PI * 2); ctx.fill();
  });
  // Side banners.
  drawSideBanner(ctx, 318, 150, 'SWEEP!', '#e63946');
  drawSideBanner(ctx, 1170, 150, 'HURRY HARD!', '#1565c0');
}

function drawSideBanner(ctx, x, y, text, color) {
  ctx.save();
  ctx.fillStyle = color;
  rr(ctx, x, y, 112, 210, 8); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.stroke();
  ctx.translate(x + 56, y + 105);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

function sheetQuad(ctx, state, y0, y1, halfW) {
  var a = project(state, -halfW, y0), b = project(state, halfW, y0);
  var c = project(state, halfW, y1), d = project(state, -halfW, y1);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
  ctx.closePath();
  return { a: a, b: b, c: c, d: d };
}

function drawSheet(ctx, state) {
  // Ice slab with a darker apron.
  sheetQuad(ctx, state, -3.4, 27.6, SHEET.halfWidth + 0.55);
  ctx.fillStyle = '#7fb2d9'; ctx.fill();
  var ice = ctx.createLinearGradient(0, 120, 0, 1000);
  ice.addColorStop(0, '#dceefb'); ice.addColorStop(0.55, '#eef7ff'); ice.addColorStop(1, '#d8ecfa');
  sheetQuad(ctx, state, -3.2, 27.4, SHEET.halfWidth);
  ctx.fillStyle = ice; ctx.fill();
  ctx.strokeStyle = '#5b8fc4'; ctx.lineWidth = 3; ctx.stroke();
  // Pebble speckle + skate scratches.
  ICE_SPECKLE.forEach(function (p) {
    var q = project(state, p.x, p.y);
    if (q.y < 80 || q.y > 1010) return;
    ctx.fillStyle = 'rgba(120,170,220,' + p.a + ')';
    ctx.beginPath(); ctx.arc(q.x, q.y, p.r * q.s / 60, 0, Math.PI * 2); ctx.fill();
  });
  ctx.strokeStyle = 'rgba(140,190,235,0.35)';
  ctx.lineWidth = 2;
  for (var i = 0; i < 7; i++) {
    var y0 = 2 + i * 3.4;
    var p1 = project(state, -2.4 + (i % 3), y0), p2 = project(state, 2.2 - (i % 4) * 0.7, y0 + 2.6);
    ctx.beginPath(); ctx.moveTo(p1.x, p1.y);
    ctx.quadraticCurveTo((p1.x + p2.x) / 2, (p1.y + p2.y) / 2 - 14, p2.x, p2.y);
    ctx.stroke();
  }
  // Free guard zone shading between hog line and house.
  sheetQuad(ctx, state, SHEET.hogY, SHEET.teeY - SHEET.houseR, SHEET.halfWidth);
  ctx.fillStyle = freeGuardActive(state) ? 'rgba(255,176,0,0.20)' : 'rgba(255,176,0,0.07)';
  ctx.fill();
  // Centre line.
  var c0 = project(state, 0, -3), c1 = project(state, 0, 27.2);
  ctx.strokeStyle = 'rgba(21,101,192,0.5)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(c0.x, c0.y); ctx.lineTo(c1.x, c1.y); ctx.stroke();
  // House rings: blue, white, red, button.
  var ringColors = ['#1565c0', '#ffffff', '#d32f2f', '#ffffff'];
  SHEET.rings.forEach(function (r, i) {
    var c = project(state, 0, SHEET.teeY);
    ellipse(ctx, c.x, c.y, r * c.s, r * c.s * TILT);
    ctx.fillStyle = ringColors[i]; ctx.fill();
    ctx.strokeStyle = 'rgba(10,40,80,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  });
  // Tee line + back line + hog line with labels kept clear of the centre.
  drawSheetLine(ctx, state, SHEET.teeY, 'rgba(21,101,192,0.75)', 3, 'TEE');
  drawSheetLine(ctx, state, SHEET.backY, '#37474f', 5, 'BACK LINE');
  drawSheetLine(ctx, state, SHEET.hogY, '#c62828', 7, 'HOG LINE');
  var fgz = project(state, -SHEET.halfWidth + 0.12, (SHEET.hogY + SHEET.teeY - SHEET.houseR) / 2);
  if (fgz.y > 140 && fgz.y < 900) {
    ctx.fillStyle = '#8d5a00';
    ctx.font = 'bold ' + Math.max(15, fgz.s * 0.3) + 'px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(freeGuardActive(state) ? 'FREE GUARD ZONE — PROTECTED' : 'FREE GUARD ZONE', fgz.x + 8, fgz.y);
  }
  // Hacks at the delivery end.
  [-0.45, 0.45].forEach(function (hx) {
    var p = project(state, hx, SHEET.hackY - 0.25);
    ctx.fillStyle = '#263238';
    rr(ctx, p.x - p.s * 0.16, p.y - p.s * 0.07, p.s * 0.32, p.s * 0.14, 4); ctx.fill();
  });
  // Light reflection streak down the middle of the ice.
  var r0 = project(state, -0.7, -2), r1 = project(state, 0.7, 27);
  var rg = ctx.createLinearGradient(r0.x, 0, r1.x, 0);
  rg.addColorStop(0, 'rgba(255,255,255,0)');
  rg.addColorStop(0.5, 'rgba(255,255,255,0.20)');
  rg.addColorStop(1, 'rgba(255,255,255,0)');
  sheetQuad(ctx, state, -3, 27.2, 1.5);
  ctx.fillStyle = rg; ctx.fill();
}

function drawSheetLine(ctx, state, y, color, width, label) {
  var a = project(state, -SHEET.halfWidth, y), b = project(state, SHEET.halfWidth, y);
  if (a.y < 70 || a.y > 1010) return;
  ctx.strokeStyle = color; ctx.lineWidth = width;
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.fillStyle = color;
  ctx.font = 'bold ' + Math.max(15, a.s * 0.28) + 'px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(label, a.x + 12, a.y - Math.max(13, a.s * 0.2));
}

function drawStone(ctx, state, stone, highlight) {
  var p = project(state, stone.x, stone.y);
  if (p.y < 40 || p.y > 1060) return;
  var rx = SHEET.stoneR * p.s, ry = rx * TILT;
  // Long shadow + reflection.
  ctx.fillStyle = 'rgba(30,70,120,0.28)';
  ellipse(ctx, p.x + rx * 0.55, p.y + ry * 0.75, rx * 1.05, ry * 0.8); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ellipse(ctx, p.x, p.y + ry * 1.15, rx * 0.8, ry * 0.45); ctx.fill();
  // Granite body.
  var g = ctx.createRadialGradient(p.x - rx * 0.35, p.y - ry * 0.6, rx * 0.15, p.x, p.y, rx * 1.15);
  g.addColorStop(0, '#b9c6d4'); g.addColorStop(0.6, '#7d8fa3'); g.addColorStop(1, '#4c5d70');
  ellipse(ctx, p.x, p.y, rx, ry);
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = '#2e3d4d'; ctx.lineWidth = Math.max(2, rx * 0.06); ctx.stroke();
  // Running band.
  ellipse(ctx, p.x, p.y, rx * 0.78, ry * 0.78);
  ctx.strokeStyle = 'rgba(240,248,255,0.65)'; ctx.lineWidth = Math.max(2, rx * 0.09); ctx.stroke();
  // Team handle: coloured cap + grip bar rotated by stone angle.
  var team = TEAMS[stone.team];
  ellipse(ctx, p.x, p.y - ry * 0.18, rx * 0.52, ry * 0.52);
  ctx.fillStyle = team.color; ctx.fill();
  ctx.strokeStyle = team.dark; ctx.lineWidth = Math.max(2, rx * 0.07); ctx.stroke();
  ctx.save();
  ctx.translate(p.x, p.y - ry * 0.18);
  ctx.rotate(stone.angle || 0);
  ctx.fillStyle = team.dark;
  rr(ctx, -rx * 0.42, -ry * 0.16, rx * 0.84, ry * 0.32, ry * 0.16); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  rr(ctx, -rx * 0.42, -ry * 0.16, rx * 0.84, ry * 0.13, ry * 0.06); ctx.fill();
  ctx.restore();
  if (highlight) {
    // Counting stone: pulsing gold ring + distance to button.
    var pulse = 1 + Math.sin(state.time * 4) * 0.05;
    ellipse(ctx, p.x, p.y, rx * 1.28 * pulse, ry * 1.28 * pulse);
    ctx.strokeStyle = '#ffb300'; ctx.lineWidth = 5; ctx.stroke();
    ctx.fillStyle = '#5d3a00';
    ctx.font = 'bold ' + Math.max(17, rx * 0.52) + 'px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var label = distToTee(stone.x, stone.y).toFixed(2) + 'm';
    var tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(255,214,64,0.92)';
    var lx = p.x + (stone.x >= 0 ? 26 : -26);
    rr(ctx, lx - tw / 2 - 8, p.y - ry - 34, tw + 16, 28, 8); ctx.fill();
    ctx.fillStyle = '#4a2c00';
    ctx.fillText(label, lx, p.y - ry - 19);
  }
  // Protected guard shield while the free guard zone is live.
  if (freeGuardActive(state) && isGuard(stone) && !stone.removed) {
    ellipse(ctx, p.x, p.y, rx * 1.18, ry * 1.18);
    ctx.strokeStyle = 'rgba(255,143,0,0.9)';
    ctx.setLineDash([8, 6]); ctx.lineWidth = 4; ctx.stroke();
    ctx.setLineDash([]);
  }
}

// Stylised curler figure. pose: 'throw' (lunging delivery), 'sweep'
// (broom stroke), 'skip' (standing, broom pointing), 'watch'.
function drawCurler(ctx, state, wx, wy, team, pose, stroke, flip) {
  var p = project(state, wx, wy);
  if (p.y < 40 || p.y > 1080) return;
  var u = p.s / 62; // unit scale: ~1 at mid-sheet
  var h = 118 * u;
  var colors = TEAMS[team];
  ctx.save();
  ctx.translate(p.x, p.y);
  if (flip) ctx.scale(-1, 1);
  // Shadow.
  ctx.fillStyle = 'rgba(30,70,120,0.30)';
  ellipse(ctx, 14 * u, 4 * u, 34 * u, 9 * u); ctx.fill();
  var lean = pose === 'throw' ? 0.5 : pose === 'sweep' ? 0.34 : 0.08;
  var hipY = -h * 0.46, shoulderY = -h * 0.78;
  var shoulderX = lean * h * 0.42;
  ctx.lineCap = 'round';
  // Legs.
  ctx.strokeStyle = '#263238'; ctx.lineWidth = 13 * u;
  ctx.beginPath();
  if (pose === 'throw') {
    ctx.moveTo(0, hipY); ctx.lineTo(30 * u, -6 * u);           // sliding leg
    ctx.moveTo(0, hipY); ctx.lineTo(-34 * u, -26 * u); ctx.lineTo(-40 * u, -2 * u); // trailing leg
  } else if (pose === 'sweep') {
    var step = Math.sin(state.time * 9 + (stroke || 0)) * 12 * u;
    ctx.moveTo(0, hipY); ctx.lineTo(14 * u + step, -2 * u);
    ctx.moveTo(0, hipY); ctx.lineTo(-14 * u - step, -2 * u);
  } else {
    ctx.moveTo(0, hipY); ctx.lineTo(13 * u, -2 * u);
    ctx.moveTo(0, hipY); ctx.lineTo(-13 * u, -2 * u);
  }
  ctx.stroke();
  // Torso (team jacket).
  ctx.strokeStyle = colors.color; ctx.lineWidth = 26 * u;
  ctx.beginPath(); ctx.moveTo(0, hipY); ctx.lineTo(shoulderX, shoulderY); ctx.stroke();
  ctx.strokeStyle = colors.dark; ctx.lineWidth = 26 * u;
  ctx.beginPath(); ctx.moveTo(0, hipY); ctx.lineTo(shoulderX * 0.25, hipY - h * 0.08); ctx.stroke();
  // Head + cap.
  var headX = shoulderX + lean * 12 * u, headY = shoulderY - h * 0.13;
  ctx.fillStyle = '#f2c49b';
  ctx.beginPath(); ctx.arc(headX, headY, 13.5 * u, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = colors.dark;
  ctx.beginPath(); ctx.arc(headX, headY - 3 * u, 13.5 * u, Math.PI, Math.PI * 2); ctx.fill();
  rr(ctx, headX + 6 * u, headY - 8 * u, 16 * u, 5 * u, 2.5 * u); ctx.fill();
  // Arms + broom.
  ctx.strokeStyle = colors.color; ctx.lineWidth = 11 * u;
  if (pose === 'throw') {
    ctx.beginPath(); ctx.moveTo(shoulderX, shoulderY); ctx.lineTo(shoulderX + 44 * u, -h * 0.34); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(shoulderX, shoulderY); ctx.lineTo(shoulderX - 30 * u, -h * 0.52); ctx.stroke();
  } else if (pose === 'sweep') {
    var sw = (stroke || 0) * 20 * u;
    var handX = shoulderX + 30 * u, handY = -h * 0.52;
    ctx.beginPath(); ctx.moveTo(shoulderX, shoulderY); ctx.lineTo(handX, handY); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(shoulderX, shoulderY); ctx.lineTo(handX - 16 * u, handY + 14 * u); ctx.stroke();
    // Broom shaft + head scrubbing the ice ahead.
    ctx.strokeStyle = '#8d6e63'; ctx.lineWidth = 6 * u;
    ctx.beginPath(); ctx.moveTo(handX - 8 * u, handY - 18 * u); ctx.lineTo(handX + 34 * u + sw, -4 * u); ctx.stroke();
    ctx.fillStyle = state.sweep.active ? '#ffb300' : '#546e7a';
    rr(ctx, handX + 16 * u + sw, -11 * u, 38 * u, 11 * u, 4 * u); ctx.fill();
  } else {
    // Skip: broom held upright, pointing at the target.
    ctx.beginPath(); ctx.moveTo(shoulderX, shoulderY); ctx.lineTo(shoulderX + 26 * u, -h * 0.6); ctx.stroke();
    ctx.strokeStyle = '#8d6e63'; ctx.lineWidth = 6 * u;
    ctx.beginPath(); ctx.moveTo(shoulderX + 26 * u, -h * 0.95); ctx.lineTo(shoulderX + 30 * u, -3 * u); ctx.stroke();
    ctx.fillStyle = '#546e7a';
    rr(ctx, shoulderX + 14 * u, -10 * u, 34 * u, 10 * u, 4 * u); ctx.fill();
  }
  ctx.restore();
}

function drawParticles(ctx, state) {
  state.particles.forEach(function (pt) {
    var p = project(state, pt.x, pt.y);
    ctx.globalAlpha = clamp(pt.life, 0, 1);
    ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(p.x, p.y - pt.z * p.s * 0.4, pt.r * p.s / 55, 0, Math.PI * 2); ctx.fill();
  });
  ctx.globalAlpha = 1;
  // Stone trail.
  if (state.trail.length > 1) {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath();
    state.trail.forEach(function (t, i) {
      var p = project(state, t.x, t.y);
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
  }
}

function spawnParticles(state, x, y, n, color, speed) {
  for (var i = 0; i < n; i++) {
    var a = state.rng() * Math.PI * 2, v = (0.3 + state.rng()) * (speed || 1.4);
    state.particles.push({
      x: x, y: y, z: state.rng() * 0.5,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 0.8 + state.rng() * 1.6,
      life: 0.7 + state.rng() * 0.6, r: 2.5 + state.rng() * 3.5, color: color
    });
  }
}
function updateParticles(state, dt) {
  state.particles = state.particles.filter(function (pt) {
    pt.life -= dt * 0.9;
    pt.x += pt.vx * dt; pt.y += pt.vy * dt;
    pt.z += pt.vz * dt; pt.vz -= 4.5 * dt;
    if (pt.z < 0) { pt.z = 0; pt.vz = 0; }
    return pt.life > 0;
  });
}
