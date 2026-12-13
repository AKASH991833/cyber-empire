/* Cyber Empire - sound. Everything is synthesised; no audio files to load. */
(function () {
  var CE = (window.CE = window.CE || {});
  var A = (CE.Audio = {
    ctx: null, muted: false, hum: null, humGain: null, ready: false
  });

  function ac() {
    if (!A.ctx) {
      var C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      A.ctx = new C();
    }
    if (A.ctx.state === 'suspended') A.ctx.resume();
    return A.ctx;
  }

  A.unlock = function () {
    var c = ac();
    if (!c || A.ready) return;
    A.ready = true;
    var osc = c.createOscillator(), osc2 = c.createOscillator(), g = c.createGain(), filt = c.createBiquadFilter();
    osc.type = 'triangle'; osc.frequency.value = 110;
    osc2.type = 'sine'; osc2.frequency.value = 165;
    filt.type = 'lowpass'; filt.frequency.value = 700;
    g.gain.value = 0.0;
    osc.connect(filt); osc2.connect(filt); filt.connect(g); g.connect(c.destination);
    osc.start(); osc2.start();
    A.hum = { osc: osc, osc2: osc2 };
    A.humGain = g;
    if (!A.muted) g.gain.setTargetAtTime(0.055, c.currentTime, 1.2);
  };

  A.setMuted = function (m) {
    A.muted = !!m;
    var c = ac();
    if (c && A.humGain) A.humGain.gain.setTargetAtTime(A.muted ? 0 : 0.055, c.currentTime, 0.15);
  };

  function tone(freq, dur, type, vol, slideTo) {
    if (A.muted) return;
    var c = ac();
    if (!c) return;
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, c.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
    g.gain.setValueAtTime(0.0001, c.currentTime);
    g.gain.exponentialRampToValueAtTime(vol || 0.08, c.currentTime + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    o.connect(g); g.connect(c.destination);
    o.start(); o.stop(c.currentTime + dur + 0.02);
  }

  function noise(dur, vol, freq) {
    if (A.muted) return;
    var c = ac();
    if (!c) return;
    var n = Math.floor(c.sampleRate * dur);
    var buf = c.createBuffer(1, n, c.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var src = c.createBufferSource();
    src.buffer = buf;
    var f = c.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = freq || 2400; f.Q.value = 0.8;
    var g = c.createGain(); g.gain.value = vol || 0.05;
    src.connect(f); f.connect(g); g.connect(c.destination);
    src.start();
  }

  A.key = function () { noise(0.03, 0.055, 2600 + Math.random() * 900); };
  A.enter = function () { tone(520, 0.05, 'square', 0.045); };
  A.type = function () { tone(880, 0.02, 'sine', 0.012); };
  A.error = function () { tone(150, 0.18, 'sawtooth', 0.05, 90); };
  A.denied = function () { tone(220, 0.09, 'square', 0.04, 180); };
  A.success = function () {
    tone(523.25, 0.14, 'sine', 0.07);
    setTimeout(function () { tone(659.25, 0.14, 'sine', 0.07); }, 110);
    setTimeout(function () { tone(783.99, 0.26, 'sine', 0.07); }, 220);
  };
  A.chime = function () { tone(1046, 0.1, 'sine', 0.04); };
  A.alarm = function () {
    tone(300, 0.22, 'square', 0.05, 220);
    setTimeout(function () { tone(300, 0.22, 'square', 0.05, 220); }, 260);
  };
  A.connect = function () { tone(440, 0.08, 'sine', 0.05); setTimeout(function () { tone(660, 0.1, 'sine', 0.04); }, 90); };
})();
