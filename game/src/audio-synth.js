// Aurora Curling Club — synthesized WebAudio sound bank. No audio files:
// delivery whoosh, granite clack, sweeping hiss, score chime and the
// trophy fanfare are all generated. M toggles mute.
'use strict';

var SoundBank = (function () {
  var ctx = null, master = null, muted = false;
  var sweepGain = null, slideGain = null;

  function ensure() {
    if (ctx || typeof window === 'undefined' || !window.AudioContext) return false;
    try {
      ctx = new window.AudioContext();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      // Looping filtered noise for sweeping hiss.
      var noise = noiseSource();
      var bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 0.7;
      sweepGain = ctx.createGain(); sweepGain.gain.value = 0;
      noise.connect(bp); bp.connect(sweepGain); sweepGain.connect(master);
      noise.start();
      // Looping low rumble for the sliding stone.
      var noise2 = noiseSource();
      var lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 420;
      slideGain = ctx.createGain(); slideGain.gain.value = 0;
      noise2.connect(lp); lp.connect(slideGain); slideGain.connect(master);
      noise2.start();
    } catch (e) { ctx = null; return false; }
    return true;
  }
  function noiseSource() {
    var len = ctx.sampleRate * 1.5;
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    var src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    return src;
  }
  function tone(freq, dur, type, vol, when, slideTo) {
    if (muted || !ensure()) return;
    var t = ctx.currentTime + (when || 0);
    var osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol || 0.2, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g); g.connect(master);
    osc.start(t); osc.stop(t + dur + 0.02);
  }
  return {
    unlock: function () { if (ensure() && ctx.state === 'suspended') ctx.resume(); },
    toggleMute: function () {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    isMuted: function () { return muted; },
    setSweep: function (intensity) {
      if (sweepGain && !muted) sweepGain.gain.value = intensity * 0.16;
    },
    setSlide: function (speed01) {
      if (slideGain && !muted) slideGain.gain.value = speed01 * 0.10;
    },
    throwStone: function () { tone(180, 0.35, 'sine', 0.12, 0, 90); },
    collision: function (impact) {
      var v = Math.min(0.5, 0.12 + impact * 0.07);
      tone(1180, 0.09, 'triangle', v);
      tone(640, 0.14, 'sine', v * 0.8);
    },
    removed: function () { tone(300, 0.3, 'sine', 0.14, 0, 140); },
    score: function (points) {
      for (var i = 0; i < Math.min(4, points + 1); i++) {
        tone(523 * Math.pow(1.26, i), 0.28, 'triangle', 0.2, i * 0.11);
      }
    },
    blank: function () { tone(392, 0.25, 'sine', 0.14); tone(330, 0.35, 'sine', 0.14, 0.16); },
    win: function () {
      [523, 659, 784, 1047, 784, 1047].forEach(function (f, i) {
        tone(f, 0.42, 'triangle', 0.22, i * 0.16);
      });
    },
    lose: function () {
      [440, 392, 330, 262].forEach(function (f, i) { tone(f, 0.4, 'sine', 0.16, i * 0.2); });
    },
    click: function () { tone(880, 0.06, 'square', 0.05); }
  };
})();
