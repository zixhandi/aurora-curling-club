// Aurora Curling Club — rink geometry and shared constants.
// The sheet is a compressed arcade rink measured in metres: hack at y=0,
// hog line at y=16.5, house centre (tee) at y=23, back line at y=25.9.
// Stones are deliberately chunky (radius 0.47 m) so they stay readable
// on a contact sheet; every rule below uses these same numbers.
'use strict';

var VIEW_W = 1600;
var VIEW_H = 1000;
var TILT = 0.50; // vertical squash of the tilted top-down camera

var SHEET = {
  halfWidth: 3.1,     // sidelines at x = +/-3.1
  hackY: 0,           // delivery point
  hogY: 16.5,         // delivered stone must cross this line
  teeY: 23,           // house centre
  houseR: 2.3,        // outer ring radius
  rings: [2.3, 1.55, 0.82, 0.34], // blue, white, red, button
  backY: 25.9,        // stones crossing this line are removed
  stoneR: 0.47
};

// Free guard zone: between hog line and house, outside the house itself.
// During the first 4 stones of an end, opponent guards here cannot be
// knocked out of play (see scoring-ends-hammer.js for enforcement).
var FGZ_STONES = 4;

var MATCH = {
  ends: 4,            // regulation ends, plus extra ends while tied
  stonesPerTeam: 6,   // per end -> 12 stones per end, 48 in regulation
  difficulties: ['ROOKIE', 'CLUB', 'PRO']
};

var TEAMS = {
  you: { name: 'YOU', color: '#e63946', dark: '#8f1d2c', light: '#ff8fa3' },
  ai: { name: 'AI', color: '#ffd60a', dark: '#9a7b00', light: '#fff3b0' }
};

function otherTeam(team) { return team === 'you' ? 'ai' : 'you'; }

// Deterministic RNG (mulberry32) so AI errors and crowd layout are stable.
function makeRng(seed) {
  var a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function lerp(a, b, t) { return a + (b - a) * t; }
function distToTee(x, y) { return Math.hypot(x, y - SHEET.teeY); }

// A stone counts as "in the house" if it touches the outer ring.
function inHouse(stone) {
  return distToTee(stone.x, stone.y) - SHEET.stoneR <= SHEET.houseR;
}

// Guard = in the free guard zone (between hog line and house, not in house).
function isGuard(stone) {
  return stone.y > SHEET.hogY && stone.y < SHEET.teeY && !inHouse(stone);
}

// Power 0..100 maps to delivery speed in m/s. A draw to the tee needs
// about 8.3 m/s (power ~46); takeouts live at 11-13.5 m/s (power 71-95).
function powerToSpeed(power) { return 3.5 + 0.105 * clamp(power, 0, 100); }
function speedToPower(speed) { return clamp((speed - 3.5) / 0.105, 0, 100); }
