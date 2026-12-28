// All sound is made in code: engine, gravel, knocks, insects and birds.
(function () {
  let tb, tbG, wasGas = 0, creakAt = 0, ac, out, eng, oscs, lp, grit, gritF, on = true, rpm = 0, nextBird = 0;
  function start() {
    if (ac) { ac.resume(); return; }
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.gain.value = on ? .5 : 0;
      const cmp = ac.createDynamicsCompressor(); out.connect(cmp).connect(ac.destination);
      eng = ac.createGain(); eng.gain.value = 0; lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 400; lp.connect(eng).connect(out);
      oscs = [['sawtooth', 1, .5], ['square', .5, .4], ['sawtooth', 1.51, .16]].map(([t, m, g]) => { const o = ac.createOscillator(), a = ac.createGain(); o.type = t; a.gain.value = g; o.connect(a).connect(lp); o.start(); return [o, m]; });
      const len = ac.sampleRate * 2, b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const loop = () => { const s = ac.createBufferSource(); s.buffer = b; s.loop = true; s.start(0, Math.random()); return s; };
      grit = ac.createGain(); grit.gain.value = 0; gritF = ac.createBiquadFilter(); gritF.type = 'bandpass'; gritF.frequency.value = 700; gritF.Q.value = .6; loop().connect(gritF).connect(grit).connect(out);
      const bugF = ac.createBiquadFilter(); bugF.type = 'bandpass'; bugF.frequency.value = 5200; bugF.Q.value = 9; const bug = ac.createGain(); bug.gain.value = .035; const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 13; lg.gain.value = .025; lfo.connect(lg).connect(bug.gain); lfo.start(); loop().connect(bugF).connect(bug).connect(out);
      start.buf = b; tb = ac.createOscillator(); tbG = ac.createGain(); tb.type = 'sine'; tbG.gain.value = 0; tb.connect(tbG).connect(out); tb.start();
    } catch (e) { ac = null; }
  }
  function tone(f0, f1, t, v, type = 'sine', at = 0) { if (!ac) return; const o = ac.createOscillator(), g = ac.createGain(), n = ac.currentTime + at; o.type = type; o.frequency.setValueAtTime(f0, n); o.frequency.exponentialRampToValueAtTime(f1, n + t); g.gain.setValueAtTime(0.0001, n); g.gain.linearRampToValueAtTime(v, n + .01); g.gain.exponentialRampToValueAtTime(.0001, n + t); o.connect(g).connect(out); o.start(n); o.stop(n + t + .02); }
  function burst(f, t, v) { if (!ac) return; const s = ac.createBufferSource(), q = ac.createBiquadFilter(), g = ac.createGain(), n = ac.currentTime; s.buffer = start.buf; q.type = 'lowpass'; q.frequency.value = f; g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(.0001, n + t); s.connect(q).connect(g).connect(out); s.start(n, Math.random()); s.stop(n + t); }
  function hiss() { const s = ac.createBufferSource(), q = ac.createBiquadFilter(), g = ac.createGain(), n = ac.currentTime; s.buffer = start.buf; q.type = 'bandpass'; q.frequency.setValueAtTime(4200, n); q.frequency.exponentialRampToValueAtTime(1300, n + .28); q.Q.value = 1.4; g.gain.setValueAtTime(.16, n); g.gain.exponentialRampToValueAtTime(.0001, n + .3); s.connect(q).connect(g).connect(out); s.start(n, Math.random()); s.stop(n + .32); }
  function update(c, live) {
    if (!ac) return; const n = ac.currentTime, v = Math.abs(c.vf);
    rpm += (Math.min(1.1, (c.rpm - 600) / 4400) - rpm) * .35; const f = 22 + c.rpm / 60 * c.sp.firing * .5;
    if (c.sp.turbo) { tb.frequency.setTargetAtTime(1500 + c.boost * 4200 + c.rpm * .3, n, .08); tbG.gain.setTargetAtTime(live ? c.boost * .014 : 0, n, .08); if (wasGas > .5 && c.gas < .2 && c.boost > .4) hiss(); wasGas = c.gas; }
    const strain = Math.max(c.stress[0], c.stress[1]); if (live && c.wear && strain > .82 && n > creakAt) { creakAt = n + .22 + Math.random() * .3; tone(170 + Math.random() * 60, 95, .16, .10 * Math.min(1.6, strain), 'sawtooth'); burst(420, .12, .25 * strain); }
    for (const [o, m] of oscs) o.frequency.setTargetAtTime(f * m, n, .03); lp.frequency.setTargetAtTime(210 + rpm * 620 + c.gas * 620, n, .05);
    eng.gain.setTargetAtTime(live ? .15 + c.gas * .15 : 0, n, .08); const down = c.wheelsDown[2] || c.wheelsDown[3];
    grit.gain.setTargetAtTime(live && down ? Math.min(.55, v * .011 + c.slip * .06 + c.scrape * .5) : 0, n, .06); gritF.frequency.setTargetAtTime(c.surf === 'water' ? 1500 : c.surf === 'mud' ? 320 : 520 + v * 14, n, .1);
    if (n > nextBird) { nextBird = n + 2 + Math.random() * 5; const b = 1500 + Math.random() * 1700, k = 2 + (Math.random() * 4 | 0); for (let i = 0; i < k; i++) tone(b, b * (1.15 + Math.random() * .4), .11, .035, 'sine', i * .15); }
  }
  window.Sound = { start, update, get on() { return on; }, toggle() { on = !on; if (out) out.gain.setTargetAtTime(on ? .5 : 0, ac.currentTime, .03); return on; }, silence() { if (ac) { eng.gain.setTargetAtTime(0, ac.currentTime, .05); tbG.gain.setTargetAtTime(0, ac.currentTime, .05); grit.gain.setTargetAtTime(0, ac.currentTime, .05); } },
    beep(hi) { tone(hi ? 880 : 440, hi ? 880 : 440, hi ? .6 : .18, .22, 'triangle'); }, gate() { [660, 880, 1100].forEach((f, i) => tone(f, f, .16, .16, 'triangle', i * .08)); }, win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, f, .35, .18, 'triangle', i * .13)); },
    air(out_) { burst(out_ ? 3800 : 1700, .9, .22); },
    hit(v) { burst(300, .3, Math.min(1.2, v * .09)); tone(110, 40, .22, .4); }, snap() { burst(1500, .5, 1.4); tone(240, 45, .5, .7, 'square'); }, gear() { burst(900, .05, .18); }, refuse() { tone(180, 170, .12, .16, 'square'); }, clunk() { burst(500, .12, .5); tone(150, 80, .09, .3, 'square'); }, land() { burst(180, .25, .7); }, splash() { burst(2600, .7, .6); } };
})();
