/* Tiny synthesized sound effects (stone clicks, delivery whoosh, sweeping
   scrub). No audio files, created lazily after the first user gesture. */
(function () {
  'use strict';
  var ctx = null, master = null, sweepNodes = null;
  CC.Sound = { enabled: true };

  function ensure() {
    if (ctx || !CC.Sound.enabled) return ctx;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch (e) { ctx = null; }
    return ctx;
  }

  CC.Sound.unlock = function () { if (ensure() && ctx.state === 'suspended') ctx.resume(); };

  CC.Sound.click = function (strength) {
    if (!ensure()) return;
    var t = ctx.currentTime;
    var osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1900 + Math.min(900, strength * 3), t);
    osc.frequency.exponentialRampToValueAtTime(700, t + 0.07);
    gain.gain.setValueAtTime(Math.min(0.5, 0.08 + strength / 500), t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(gain); gain.connect(master);
    osc.start(t); osc.stop(t + 0.1);
  };

  CC.Sound.deliver = function () {
    if (!ensure()) return;
    var t = ctx.currentTime;
    var osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(520, t + 0.18);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.12, t + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    osc.connect(gain); gain.connect(master);
    osc.start(t); osc.stop(t + 0.3);
  };

  /* Looping filtered noise while sweeping; intensity drives volume/brightness. */
  CC.Sound.setSweep = function (intensity) {
    if (!CC.Sound.enabled || intensity <= 0.03) {
      if (sweepNodes && ctx) sweepNodes.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05);
      return;
    }
    if (!ensure()) return;
    if (!sweepNodes) {
      var len = ctx.sampleRate;
      var buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      var data = buffer.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      var src = ctx.createBufferSource(); src.buffer = buffer; src.loop = true;
      var filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = 2400; filter.Q.value = 0.7;
      var gain = ctx.createGain(); gain.gain.value = 0.0001;
      src.connect(filter); filter.connect(gain); gain.connect(master);
      src.start();
      sweepNodes = { gain: gain, filter: filter };
    }
    sweepNodes.gain.gain.setTargetAtTime(0.03 + intensity * 0.13, ctx.currentTime, 0.04);
    sweepNodes.filter.frequency.setTargetAtTime(1800 + intensity * 1800, ctx.currentTime, 0.05);
  };

  CC.Sound.cheer = function () {
    if (!ensure()) return;
    [523, 659, 784, 1046].forEach(function (freq, i) {
      var t = ctx.currentTime + i * 0.11;
      var osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = 'triangle'; osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.16, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(gain); gain.connect(master);
      osc.start(t); osc.stop(t + 0.4);
    });
  };
})();
