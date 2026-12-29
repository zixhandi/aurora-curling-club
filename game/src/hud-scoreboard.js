// Aurora Curling Club — HUD and frame composition: top score bar with
// stone pips and hammer, left scoreboard (ends table, difficulty,
// counting + free-guard status), right full-sheet minimap, power bar
// with guard/draw/takeout bands, spin indicator, sweep meter, banners,
// pause/help overlays and the trophy screen.
'use strict';

var FONT = '"Trebuchet MS", Verdana, sans-serif';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(8,22,44,0.88)';
  rr(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(120,190,255,0.55)'; ctx.lineWidth = 2; ctx.stroke();
}
function text(ctx, str, x, y, size, color, align, weight) {
  ctx.fillStyle = color;
  ctx.font = (weight || 'bold') + ' ' + size + 'px ' + FONT;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function drawFrame(ctx, state) {
  drawArena(ctx, state);
  drawSheet(ctx, state);
  drawAimPreview(ctx, state);
  // Skip stands by the house calling the shot.
  var turnTeam = state.phase === 'slide' && activeStone(state) ? activeStone(state).team : teamToThrow(state);
  var skipP = project(state, 2.8, SHEET.teeY + 0.4);
  if (skipP.s <= 58) drawCurler(ctx, state, 2.8, SHEET.teeY + 0.4, turnTeam, 'skip', 0, true);
  // Stones far-to-near so near stones overlap correctly.
  var count = countingStones(state.stones);
  var countingIds = {};
  count.stones.forEach(function (s) { countingIds[s.id] = true; });
  state.stones.filter(function (s) { return !s.removed; })
    .sort(function (a, b) { return b.y - a.y; })
    .forEach(function (s) { drawStone(ctx, state, s, !!countingIds[s.id]); });
  // People: thrower during aim, sweepers during the slide.
  if (state.phase === 'aim' || state.phase === 'aiAim') {
    var team = teamToThrow(state);
    drawStone(ctx, state, { team: team, x: 0, y: 0, angle: state.aim.spin * 0.6, removed: false }, false);
    drawCurler(ctx, state, -0.95, -0.55, team, 'throw', 0, false);
  }
  if (state.phase === 'slide') {
    sweeperPositions(state).forEach(function (sw) {
      drawCurler(ctx, state, sw.x, sw.y, sw.team, 'sweep', sw.stroke, sw.side < 0);
    });
  }
  drawParticles(ctx, state);
  drawHud(ctx, state, count);
  if (state.banner.t > 0 && state.phase !== 'over') drawBanner(ctx, state);
  if (state.phase === 'over') drawTrophyScreen(ctx, state);
  if (state.paused) drawOverlay(ctx, 'PAUSED', 'Press P to resume · R to restart the match');
  if (state.help) drawHelp(ctx);
}

function drawAimPreview(ctx, state) {
  if ((state.phase !== 'aim' && state.phase !== 'aiAim') || !state.previewPath) return;
  var path = state.previewPath;
  var show = Math.max(2, Math.floor(path.length * 0.72));
  for (var i = 1; i < show; i++) {
    var p = project(state, path[i].x, path[i].y);
    if (p.y < 90) continue;
    var fade = 1 - i / show;
    ctx.fillStyle = 'rgba(255,145,0,' + (0.25 + fade * 0.65) + ')';
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(4, p.s * 0.095) * (0.6 + fade * 0.6), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.5; ctx.stroke();
  }
}

function drawHud(ctx, state, count) {
  // ---- Top score bar ----
  panel(ctx, 300, 12, 1000, 64);
  var endLabel = state.extraEnds > 0 ? 'EXTRA END' : 'END ' + Math.min(state.end, MATCH.ends) + ' / ' + MATCH.ends;
  text(ctx, 'YOU', 532, 44, 34, TEAMS.you.light, 'right');
  text(ctx, String(state.total.you), 586, 44, 46, '#ffffff', 'center');
  text(ctx, endLabel, 800, 32, 24, '#ffd60a', 'center');
  text(ctx, 'HAMMER: ' + TEAMS[state.hammer].name, 800, 58, 19, '#a8dadc', 'center');
  text(ctx, String(state.total.ai), 1022, 44, 46, '#ffffff', 'center');
  text(ctx, 'AI', 1078, 44, 34, TEAMS.ai.light, 'left');
  // Stone pips: remaining stones this end.
  drawPips(ctx, state, 'you', 326, 44);
  drawPips(ctx, state, 'ai', 1152, 44);
  // ---- Left scoreboard panel ----
  panel(ctx, 20, 92, 272, 738);
  text(ctx, 'SCOREBOARD', 156, 122, 26, '#ffd60a', 'center');
  drawScoreTable(ctx, state, 40, 150, 232, 30);
  var ly = 150 + 30 * (MATCH.ends + 2) + 26;
  text(ctx, 'AI LEVEL: ' + AI_LEVELS[state.difficulty].name, 156, ly, 23, '#ffffff', 'center');
  text(ctx, '(D to change)', 156, ly + 28, 17, '#90a4ae', 'center', 'normal');
  ly += 72;
  // Counting chip.
  ctx.fillStyle = count.team ? TEAMS[count.team].color : '#37474f';
  rr(ctx, 40, ly - 22, 232, 46, 10); ctx.fill();
  text(ctx, count.team ? 'COUNTING: ' + TEAMS[count.team].name + ' × ' + count.count : 'HOUSE EMPTY',
    156, ly + 1, 23, count.team === 'ai' ? '#4a2c00' : '#ffffff', 'center');
  ly += 58;
  // Free guard chip.
  ctx.fillStyle = freeGuardActive(state) ? '#ff8f00' : '#263238';
  rr(ctx, 40, ly - 22, 232, 46, 10); ctx.fill();
  text(ctx, freeGuardActive(state)
    ? 'FREE GUARD: ON (' + (state.throwIndex + 1) + '/4)'
    : 'FREE GUARD: OFF', 156, ly + 1, 20, '#ffffff', 'center');
  ly += 56;
  text(ctx, 'Last shot:', 40, ly, 19, '#90a4ae', 'left', 'normal');
  text(ctx, state.lastShot ? TEAMS[state.lastShot.team].name + ' ' + state.lastShot.kind.toUpperCase() : '—',
    40, ly + 28, 22, '#ffffff', 'left');
  if (state.lastShot && state.lastShot.label) {
    text(ctx, state.lastShot.label, 40, ly + 56, 17, '#a8dadc', 'left', 'normal');
  }
  // Controls reminder at panel foot.
  var cy = Math.max(648, ly + 104);
  ['Mouse / ←→ aim', '↑↓ or wheel: power', 'Q / E: spin', 'Hold Space: charge,', 'release to throw',
   'Slide: hold Space to sweep', 'P pause · R restart · H help'].forEach(function (line) {
    text(ctx, line, 40, cy, 17, '#b0bec5', 'left', 'normal');
    cy += 23;
  });
  // ---- Right minimap panel ----
  panel(ctx, 1308, 92, 272, 738);
  text(ctx, 'SHEET MAP', 1444, 122, 26, '#ffd60a', 'center');
  drawMinimap(ctx, state);
  text(ctx, '● YOU (red)   ● AI (yellow)', 1444, 618, 18, '#ffffff', 'center');
  text(ctx, 'Gold ring = counting stone', 1444, 662, 18, '#ffd60a', 'center', 'normal');
  text(ctx, 'Dashed ring = protected guard', 1444, 694, 18, '#ffab40', 'center', 'normal');
  text(ctx, 'Orange line = predicted path', 1444, 726, 18, '#ffcc80', 'center', 'normal');
  text(ctx, 'Hammer throws the last stone', 1444, 770, 18, '#a8dadc', 'center', 'normal');
  // ---- Bottom: message + power/sweep bar ----
  // During aim/slide the message lives inside the slim bottom panel so
  // it never covers the thrower or the foreground stone.
  if (state.message && state.phase === 'endBanner') {
    ctx.fillStyle = 'rgba(8,22,44,0.88)';
    ctx.font = 'bold 21px ' + FONT;
    var mw = Math.min(980, ctx.measureText(state.message).width + 90);
    rr(ctx, 800 - mw / 2, 916, mw, 44, 12); ctx.fill();
    text(ctx, state.message, 800, 939, 21, '#ffffff', 'center');
  }
  if (state.phase === 'aim' || state.phase === 'aiAim') drawPowerBar(ctx, state);
  if (state.phase === 'slide') drawSweepMeter(ctx, state);
  if (state.uiScoreboardBig) drawBigScoreboard(ctx, state);
}

function drawPips(ctx, state, team, x, y) {
  var left = stonesLeft(state, team);
  for (var i = 0; i < MATCH.stonesPerTeam; i++) {
    ctx.beginPath();
    ctx.arc(x + i * 24, y, 9, 0, Math.PI * 2);
    ctx.fillStyle = i < left ? TEAMS[team].color : 'rgba(255,255,255,0.18)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
  }
}

function drawScoreTable(ctx, state, x, y, w, rowH) {
  var rows = MATCH.ends + (state.extraEnds > 0 ? 1 : 0);
  text(ctx, 'END', x + 34, y, 19, '#90a4ae', 'center');
  text(ctx, 'YOU', x + w / 2 + 8, y, 19, TEAMS.you.light, 'center');
  text(ctx, 'AI', x + w - 34, y, 19, TEAMS.ai.light, 'center');
  for (var e = 0; e < rows; e++) {
    var ry = y + rowH * (e + 1);
    var isCurrent = e === state.scores.you.length && state.phase !== 'over';
    if (isCurrent) {
      ctx.fillStyle = 'rgba(255,214,64,0.18)';
      rr(ctx, x, ry - rowH / 2 + 2, w, rowH - 2, 6); ctx.fill();
    }
    text(ctx, e < MATCH.ends ? String(e + 1) : 'E', x + 34, ry, 21, '#ffffff', 'center');
    var ys = state.scores.you[e], as = state.scores.ai[e];
    text(ctx, ys == null ? '·' : String(ys), x + w / 2 + 8, ry, 22, '#ffffff', 'center');
    text(ctx, as == null ? '·' : String(as), x + w - 34, ry, 22, '#ffffff', 'center');
  }
  var ty = y + rowH * (rows + 1) + 4;
  ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x, ty - rowH / 2); ctx.lineTo(x + w, ty - rowH / 2); ctx.stroke();
  text(ctx, 'TOTAL', x + 44, ty, 20, '#ffd60a', 'center');
  text(ctx, String(state.total.you), x + w / 2 + 8, ty, 26, '#ffffff', 'center');
  text(ctx, String(state.total.ai), x + w - 34, ty, 26, '#ffffff', 'center');
}

function drawMinimap(ctx, state) {
  var mx = 1386, my = 146, mw = 116, mh = 442;
  var sx = mw / (SHEET.halfWidth * 2), sy = mh / 29.5;
  function mp(wx, wy) { return { x: mx + mw / 2 + wx * sx, y: my + mh - (wy + 2.5) * sy }; }
  ctx.fillStyle = '#e8f4fd';
  rr(ctx, mx, my, mw, mh, 8); ctx.fill();
  ctx.strokeStyle = '#5b8fc4'; ctx.lineWidth = 2; ctx.stroke();
  // FGZ band + house.
  var fgzTop = mp(0, SHEET.teeY - SHEET.houseR), fgzBot = mp(0, SHEET.hogY);
  ctx.fillStyle = 'rgba(255,176,0,0.30)';
  ctx.fillRect(mx + 2, fgzTop.y, mw - 4, fgzBot.y - fgzTop.y);
  var tee = mp(0, SHEET.teeY);
  ['#1565c0', '#ffffff', '#d32f2f', '#ffffff'].forEach(function (c, i) {
    ctx.beginPath();
    ctx.arc(tee.x, tee.y, SHEET.rings[i] * sx, 0, Math.PI * 2);
    ctx.fillStyle = c; ctx.fill();
  });
  // Hog + back lines with side labels.
  [[SHEET.hogY, '#c62828', 'HOG'], [SHEET.backY, '#37474f', 'BACK']].forEach(function (L) {
    var p = mp(0, L[0]);
    ctx.strokeStyle = L[1]; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(mx, p.y); ctx.lineTo(mx + mw, p.y); ctx.stroke();
    text(ctx, L[2], mx + mw + 8, p.y, 16, L[1] === '#c62828' ? '#ff8a80' : '#b0bec5', 'left');
  });
  text(ctx, 'HOUSE', mx + mw + 8, tee.y, 16, '#90caf9', 'left');
  // Aim line.
  if ((state.phase === 'aim' || state.phase === 'aiAim') && state.previewPath) {
    ctx.strokeStyle = 'rgba(255,145,0,0.9)'; ctx.lineWidth = 3;
    ctx.beginPath();
    state.previewPath.forEach(function (pt, i) {
      var p = mp(pt.x, pt.y);
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
  }
  // Stones.
  state.stones.filter(function (s) { return !s.removed; }).forEach(function (s) {
    var p = mp(s.x, s.y);
    ctx.beginPath(); ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
    ctx.fillStyle = TEAMS[s.team].color; ctx.fill();
    ctx.strokeStyle = '#263238'; ctx.lineWidth = 2; ctx.stroke();
  });
  if (state.phase === 'aim' || state.phase === 'aiAim') {
    var hp = mp(0, 0);
    ctx.beginPath(); ctx.arc(hp.x, hp.y, 8, 0, Math.PI * 2);
    ctx.fillStyle = TEAMS[teamToThrow(state)].color; ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
  }
}

function drawPowerBar(ctx, state) {
  // Slim bottom panel: message line + power bands + spin, low enough
  // to leave the thrower and foreground stone fully visible.
  var x = 430, y = 936, w = 640, h = 38;
  panel(ctx, x - 16, 896, w + 226, 96);
  var label = state.phase === 'aiAim'
    ? 'AI IS PLANNING: ' + (state.aiPlan ? state.aiPlan.kind.toUpperCase() + ' — ' + state.aiPlan.label : '…')
    : (state.aim.charging ? 'CHARGING — RELEASE TO THROW!' : (state.message || 'POWER — hold Space / mouse to charge'));
  text(ctx, label, x, 918, 20, state.aim.charging ? '#ffd60a' : '#ffffff', 'left');
  var angle = state.phase === 'aiAim' && state.aiPlan ? state.aiPlan.angle : state.aim.angle;
  text(ctx, 'ANGLE ' + (angle >= 0 ? '+' : '') + (angle * 57.3).toFixed(1) + '°',
    x + w + 206, 918, 19, '#a8dadc', 'right');
  // Bands: guard / draw / takeout weight zones.
  var bands = [
    { to: 40, c: '#2e7d32', t: 'GUARD' },
    { to: 62, c: '#1565c0', t: 'DRAW' },
    { to: 100, c: '#c62828', t: 'TAKEOUT' }
  ];
  var from = 0;
  bands.forEach(function (b) {
    ctx.fillStyle = b.c;
    ctx.fillRect(x + w * from / 100, y, w * (b.to - from) / 100, h);
    text(ctx, b.t, x + w * (from + b.to) / 200, y + h / 2 + 1, 18, 'rgba(255,255,255,0.92)', 'center');
    from = b.to;
  });
  var power = state.phase === 'aiAim' && state.aiPlan
    ? speedToPower(state.aiPlan.speed) : state.aim.power;
  ctx.fillStyle = 'rgba(255,255,255,0.30)';
  ctx.fillRect(x, y, w * power / 100, h);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x + w * power / 100 - 3, y - 6, 6, h + 12);
  ctx.strokeStyle = '#0b1e3a'; ctx.lineWidth = 2;
  ctx.strokeRect(x + w * power / 100 - 3, y - 6, 6, h + 12);
  text(ctx, String(Math.round(power)), x + w + 26, y + h / 2 + 1, 36, '#ffffff', 'left');
  // Spin indicator: curved arrow + CW/CCW beside it.
  var spin = state.phase === 'aiAim' && state.aiPlan ? state.aiPlan.spin : state.aim.spin;
  var cx = x + w + 122, cy2 = y + h / 2;
  ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath();
  if (spin > 0) ctx.arc(cx, cy2, 16, -0.4, Math.PI * 1.25);
  else ctx.arc(cx, cy2, 16, Math.PI + 0.4, -Math.PI * 0.25, true);
  ctx.stroke();
  var tipA = spin > 0 ? Math.PI * 1.25 : -Math.PI * 0.25;
  var tipX = cx + Math.cos(tipA) * 16, tipY = cy2 + Math.sin(tipA) * 16;
  ctx.fillStyle = '#ffd60a';
  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(tipX - 11, tipY - (spin > 0 ? 2 : 11));
  ctx.lineTo(tipX + 2, tipY - (spin > 0 ? 12 : -3));
  ctx.closePath(); ctx.fill();
  text(ctx, spin > 0 ? 'CW' : 'CCW', cx + 26, cy2 + 1, 20, '#ffd60a', 'left');
}

function drawSweepMeter(ctx, state) {
  var x = 430, y = 936, w = 640, h = 38;
  panel(ctx, x - 16, 896, w + 226, 96);
  var st = activeStone(state);
  var mine = st && st.team === 'you';
  text(ctx, mine ? 'SWEEP! Hold Space / mouse — farther & straighter'
    : 'AI STONE SLIDING' + (state.sweep.active ? ' — AI IS SWEEPING' : ''),
    x, 918, 21, state.sweep.active ? '#ffd60a' : '#ffffff', 'left');
  if (st) {
    text(ctx, 'FASTEST STONE', x + w + 206, 918, 16, '#90a4ae', 'right');
    var fastest = 0;
    state.stones.forEach(function (s) { if (!s.removed) fastest = Math.max(fastest, Math.hypot(s.vx, s.vy)); });
    text(ctx, fastest.toFixed(1) + ' m/s', x + w + 26, y + h / 2 + 1, 30, '#ffffff', 'left');
  }
  ctx.fillStyle = '#263238';
  rr(ctx, x, y, w, h, 8); ctx.fill();
  var grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, '#ffb300'); grad.addColorStop(1, '#ff5722');
  ctx.fillStyle = grad;
  if (state.sweep.intensity > 0.01) {
    rr(ctx, x, y, w * state.sweep.intensity, h, 8); ctx.fill();
  }
  text(ctx, 'SWEEP ' + Math.round(state.sweep.intensity * 100) + '%',
    x + w / 2, y + h / 2 + 1, 23, '#ffffff', 'center');
}

function drawBanner(ctx, state) {
  var alpha = clamp(state.banner.t, 0, 1);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = 'bold 58px ' + FONT;
  var w = Math.max(ctx.measureText(state.banner.title).width, 420) + 90;
  var by = state.bannerY || 138;
  ctx.fillStyle = 'rgba(8,22,44,0.88)';
  rr(ctx, 800 - w / 2, by, w, state.banner.sub ? 118 : 84, 16); ctx.fill();
  ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, state.banner.title, 800, by + 44, 54, '#ffd60a', 'center');
  if (state.banner.sub) text(ctx, state.banner.sub, 800, by + 90, 25, '#ffffff', 'center');
  ctx.restore();
}

function drawBigScoreboard(ctx, state) {
  ctx.fillStyle = '#08162c';
  rr(ctx, 320, 190, 540, 490, 16); ctx.fill();
  ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, 'MATCH SCOREBOARD', 590, 238, 36, '#ffd60a', 'center');
  drawScoreTable(ctx, state, 400, 292, 380, 52);
  text(ctx, 'Hammer: ' + TEAMS[state.hammer].name + ' throws last',
    590, 292 + 52 * (MATCH.ends + 2) + 20, 24, '#a8dadc', 'center');
}

function drawOverlay(ctx, title, sub) {
  ctx.fillStyle = 'rgba(4,12,26,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, title, 800, 440, 84, '#ffd60a', 'center');
  text(ctx, sub, 800, 530, 30, '#ffffff', 'center');
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(4,12,26,0.82)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 380, 120, 840, 760);
  text(ctx, 'HOW TO PLAY', 800, 180, 48, '#ffd60a', 'center');
  var lines = [
    '4 ends, 6 stones each per end. Closest stone to the button',
    'scores 1 point per stone beating the opponent\'s best.',
    'Hammer (last stone) passes to the team that did not score;',
    'a blank end keeps the hammer. Tied after 4? Extra end!',
    '',
    'AIM: mouse or ← → keys · POWER: ↑ ↓ or wheel,',
    'then hold Space / mouse to charge and release to throw.',
    'SPIN: Q = counter-clockwise (curls left),',
    '       E = clockwise (curls right). Curl bites late!',
    'SWEEP: while your stone slides, hold Space / mouse',
    '(or scrub the mouse) — sweeping cuts friction 22%',
    'and halves curl, so the stone runs farther & straighter.',
    '',
    'Hog line: stop short without touching a stone = removed.',
    'Free guard zone: first 4 stones, guards cannot be',
    'knocked out — violation restores the guard.',
    '',
    'P pause · R restart · D AI level · M mute · H close help'
  ];
  var y = 248;
  lines.forEach(function (line) {
    text(ctx, line, 800, y, 27, '#ffffff', 'center', 'normal');
    y += 36;
  });
}

function drawTrophyScreen(ctx, state) {
  var won = state.winner === 'you';
  ctx.fillStyle = 'rgba(4,12,26,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 470, 140, 660, 700);
  // Trophy cup.
  var cx = 800, cy = 302;
  ctx.fillStyle = '#ffd60a';
  ctx.beginPath();
  ctx.moveTo(cx - 78, cy - 110);
  ctx.lineTo(cx + 78, cy - 110);
  ctx.quadraticCurveTo(cx + 74, cy + 6, cx + 26, cy + 34);
  ctx.lineTo(cx + 26, cy + 66);
  ctx.lineTo(cx + 58, cy + 66);
  ctx.lineTo(cx + 58, cy + 92);
  ctx.lineTo(cx - 58, cy + 92);
  ctx.lineTo(cx - 58, cy + 66);
  ctx.lineTo(cx - 26, cy + 66);
  ctx.lineTo(cx - 26, cy + 34);
  ctx.quadraticCurveTo(cx - 74, cy + 6, cx - 78, cy - 110);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#b8860b'; ctx.lineWidth = 5; ctx.stroke();
  ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 13;
  ctx.beginPath(); ctx.arc(cx - 92, cy - 62, 34, Math.PI * 0.5, Math.PI * 1.55); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx + 92, cy - 62, 34, -Math.PI * 0.55, Math.PI * 0.5); ctx.stroke();
  ctx.fillStyle = '#fff3b0';
  ctx.beginPath(); ctx.arc(cx, cy - 52, 30, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d32f2f';
  ctx.beginPath(); ctx.arc(cx, cy - 52, 17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(cx, cy - 52, 7, 0, Math.PI * 2); ctx.fill();
  text(ctx, won ? 'YOU WIN!' : 'AI WINS', 800, 466, 72, won ? '#ffd60a' : '#ff8a80', 'center');
  text(ctx, 'FINAL  YOU ' + state.total.you + ' — ' + state.total.ai + '  AI', 800, 528, 36, '#ffffff', 'center');
  drawScoreTable(ctx, state, 620, 568, 360, 32);
  text(ctx, 'Press R for a rematch', 800, 568 + 32 * (MATCH.ends + 2) + 16, 25, '#a8dadc', 'center');
  // Confetti over the panel (deterministic scatter).
  var confetti = ['#ffd60a', '#e63946', '#2ee6a8', '#38b6ff', '#ff8fa3'];
  for (var i = 0; i < 80; i++) {
    var hx = Math.sin(i * 127.1) * 43758.5453, hy = Math.sin(i * 311.7) * 12543.123;
    var fx = 486 + (hx - Math.floor(hx)) * 628;
    var fy = 156 + (hy - Math.floor(hy)) * 668;
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(i * 0.7);
    ctx.fillStyle = confetti[i % confetti.length];
    ctx.globalAlpha = 0.85;
    ctx.fillRect(-6, -3, 12, 6);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}
