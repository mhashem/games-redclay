// Ties it together: input, race clock, HUD, panels, main loop.
{
  const $ = id => document.getElementById(id), DT = 1 / 120, KEY = 'red-clay-run.v2';
  const MEDALS = [['Gold', 185], ['Silver', 205], ['Bronze', 240]];
  const fmt = t => { const n = Math.floor(t * 10 + 1e-6); return Math.floor(n / 600) + ':' + String(Math.floor(n / 10) % 60).padStart(2, '0') + '.' + n % 10; };
  const mobile = matchMedia('(pointer:coarse)').matches, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let best = null; try { best = JSON.parse(localStorage.getItem(KEY)); if (!best || !(best.time > 0) || !Array.isArray(best.splits)) best = null; } catch (e) { best = null; }

  const game = { mode: 'load', t: 0, splits: [], count: 0, stuck: 0, auto: false, low: false };
  const keys = {}, pad = { l: 0, r: 0, g: 0, b: 0 };
  let w, car, stage, clockT = 0, acc = 0, last = 0, noteTimer = 0;

  if (mobile) document.documentElement.classList.add('touch');
  $('medals').innerHTML = MEDALS.map(m => `<li><span>${m[0]}</span><b class="num">${fmt(m[1]).slice(0, -2)}</b></li>`).join('');
  $('keys').textContent = mobile ? 'Steer with your left thumb, gas and brake with your right. Tap 4H for low range and locked diffs.' : 'Arrow keys or WASD to drive, space for the handbrake. L switches to low range with locked diffs for rocks, ruts and deep mud. R gets you back on the road, P pauses.';
  const showBest = () => { if (best) $('medals').innerHTML = MEDALS.map(m => `<li><span>${m[0]}</span><b class="num">${fmt(m[1]).slice(0, -2)}</b></li>`).join('') + `<li><span>Your best</span><b class="num">${fmt(best.time)}</b></li>`; };

  // The route strip is the road's own shape, stretched along the top
  function drawRoute() {
    const pts = []; let lo = 1e9, hi = -1e9; for (let i = 0; i < w.N; i += 5) { lo = Math.min(lo, w.X[i]); hi = Math.max(hi, w.X[i]); }
    const map = s => { const p = w.at(s); return [8 + 544 * (p.z - w.Z[0]) / (w.Z[w.N - 1] - w.Z[0]), 6 + 40 * (p.x - lo) / (hi - lo)]; };
    for (let s = w.START; s <= w.FINISH; s += 8) pts.push(map(s).map(v => v.toFixed(1)).join(' '));
    const d = 'M' + pts.join('L');
    $('route').innerHTML = `<path d="${d}" fill="none" stroke="#12301f" stroke-width="8" stroke-linejoin="round" opacity=".85"/><path d="${d}" fill="none" stroke="#fbf0d2" stroke-width="3.4" stroke-linejoin="round"/><path id="done" d="${d}" pathLength="1000" fill="none" stroke="#f3ae24" stroke-width="4.6" stroke-linejoin="round" stroke-dasharray="0 1100"/>` + w.gates.map((s, i) => { const [x, y] = map(s); return `<rect x="${x - 4}" y="${y - 4}" width="8" height="8" fill="${i === 4 ? '#b5441f' : '#fbf0d2'}" stroke="#12301f" stroke-width="2"/>`; }).join('') + '<circle id="dot" r="8" fill="#f3ae24" stroke="#12301f" stroke-width="3"/>';
    game.map = map;
  }
  const ARROWS = { bend: g => g === 'Hard' ? 'M30 34V18Q30 11 23 11H8M15 4L8 11L15 18' : g === 'Medium' ? 'M29 34V25Q29 19 24 15L12 7M12 18V7H23' : 'M25 34V24Q25 18 21 13L16 6M13 16L16 6L26 9', jump: () => 'M5 32H18L30 22M14 15Q23 4 34 10M28 4L34 10L27 15', water: () => 'M4 14Q9 8 14 14T24 14T34 14M4 26Q9 20 14 26T24 26T34 26', mud: () => 'M20 5Q8 20 12 28Q20 38 28 28Q32 20 20 5', ruts: () => 'M4 24Q9 12 14 24T24 24T34 24M4 34H36', rocks: () => 'M4 32L10 20L18 22L22 12L31 16L36 32Z', climb: () => 'M4 34L22 10L36 34M22 10L18 22' };
  function showNote() {
    const n = w.notes.find(n => n.kind === 'bend' ? n.s > car.s - 4 && n.s < car.s + 115 : n.end > car.s && n.s < car.s + 95), el = $('note');
    if (!n || game.mode !== 'race') { el.hidden = true; return; }
    if (game.note !== n) { game.note = n; const a = $('arrow'); a.setAttribute('d', ARROWS[n.kind](n.grade)); a.setAttribute('transform', n.kind === 'bend' && n.dir < 0 ? 'translate(40 0) scale(-1 1)' : ''); $('ntext').textContent = n.text; el.classList.toggle('hot', n.grade === 'Hard'); }
    const d = Math.max(0, Math.round((n.s - car.s) / 10) * 10); $('ndist').textContent = (d ? 'in ' + d + ' m' : 'now') + (n.low && !car.low ? ', use low range' : ''); el.hidden = false;
  }

  function setLow(v) { if (Math.abs(car.vf) >= 14 && v !== game.low) return; game.low = v; $('range').textContent = v ? '4L locked' : '4H'; $('range').classList.toggle('on', v); }
  function reset() { Car.place(car, w.START); car.low = false; setLow(false); car.events.length = 0; Object.assign(game, { t: 0, splits: [], stuck: 0, note: null }); for (let i = 0; i < 120; i++) Car.step(car, { throttle: 0, brake: 0, steer: 0 }, DT); stage.snap(); $('split').textContent = ''; $('rescue').hidden = true; }
  function begin() { Sound.start(); reset(); game.mode = 'count'; game.count = 3.2; game.shown = 0; $('title').hidden = $('panel').hidden = true; $('hud').hidden = false; document.activeElement?.blur(); }
  function rescue() { if (game.mode !== 'race') return; const s = Math.max(w.START, car.s - 6); Car.place(car, s); game.stuck = 0; stage.snap(); $('rescue').hidden = true; }
  function pause() { if (game.mode !== 'race' && game.mode !== 'count') return; game.was = game.mode; game.mode = 'pause'; Sound.silence(); panel('Paused', fmt(game.t), 'The clock is stopped.', 'Resume'); }
  function resume() { game.mode = game.was; $('panel').hidden = true; last = 0; document.activeElement?.blur(); }
  function panel(h, t, sub, go) {
    $('phead').textContent = h; $('ptime').textContent = t; $('psub').textContent = sub; $('pgo').textContent = go; $('pagain').hidden = go !== 'Resume';
    const ref = game.mode === 'done' ? game.old : best; $('psplits').innerHTML = game.splits.map((s, i) => `<tr><td>${i === 4 ? 'Finish' : 'Checkpoint ' + (i + 1)}</td><td>${fmt(s)}</td><td>${ref ? delta(s - ref.splits[i]) : ''}</td></tr>`).join('');
    $('panel').hidden = false; $('pgo').focus({ preventScroll: true });
  }
  const delta = d => (d < 0 ? '−' : '+') + Math.abs(d).toFixed(1);
  function finish() {
    const t = game.t, medal = MEDALS.find(m => t <= m[1]), old = best, rec = !old || t < old.time; game.old = old; game.mode = 'done';
    if (rec) { best = { time: t, splits: game.splits.slice() }; try { localStorage.setItem(KEY, JSON.stringify(best)); } catch (e) { } }
    Sound.win(); $('note').hidden = true;
    setTimeout(() => { if (game.mode !== 'done') return; Sound.silence(); const next = MEDALS.filter(m => t > m[1]).pop();
      panel(medal ? medal[0] + '!' : 'Finished', fmt(t), (rec && old ? 'New best, ' + (old.time - t).toFixed(1) + ' s quicker. ' : !rec ? (t - old.time).toFixed(1) + ' s off your best. ' : '') + (next ? next[0] + ' is ' + (t - next[1]).toFixed(1) + ' s away.' : 'Nothing left to beat but yourself.'), 'Race again'); game.old = null; }, 1700);
  }
  function input() {
    if (game.auto) { const a = Car.autopilot(car, .9); if (a.low !== game.low) setLow(a.low); return a; }
    const k = (...c) => c.some(x => keys[x]) ? 1 : 0;
    return { throttle: Math.max(k('ArrowUp', 'KeyW'), pad.g), brake: Math.max(k('ArrowDown', 'KeyS'), pad.b), steer: Math.max(k('ArrowLeft', 'KeyA'), pad.l) - Math.max(k('ArrowRight', 'KeyD'), pad.r), hand: !!keys.Space, low: game.low };
  }
  // One slice of game time. Kept apart from drawing so a test can run a whole race.
  function tick(dt) {
    const m = game.mode;
    if (m === 'count') {
      game.count -= dt; const n = Math.ceil(game.count - .2); if (n !== game.shown && n > 0) { game.shown = n; $('big').textContent = n; Sound.beep(false); }
      Car.step(car, { throttle: 0, brake: 0, steer: 0, hand: true, low: game.low }, dt); car.throttle = input().throttle;
      if (game.count <= .2) { game.mode = 'race'; $('big').textContent = 'Go'; Sound.beep(true); setTimeout(() => { if ($('big').textContent === 'Go') $('big').textContent = ''; }, 800); }
    } else if (m === 'race') {
      Car.step(car, input(), dt); game.t += dt;
      const i = game.splits.length;
      if (i < 5 && car.s >= w.gates[i] && Math.abs(car.lat) < 14) { game.splits.push(game.t); if (i === 4) finish(); else { Sound.gate(); $('split').textContent = 'Checkpoint ' + (i + 1) + (best ? '  ' + delta(game.t - best.splits[i]) : ''); game.splitT = 4; } }
      game.stuck = Math.abs(car.vf) < .5 && game.t > 4 || car.tipped > .8 || Math.abs(car.lat) > 13 ? game.stuck + dt : 0;
      if (car.dist > 45) rescue();
    } else if (m === 'done') Car.step(car, { throttle: 0, brake: car.vf > 1 ? .55 : 0, steer: Math.max(-1, Math.min(1, Car.autopilot(car).steer)), hand: car.vf < 1 }, dt);
    for (const e of car.events) { stage.burst(car, e.type, e.v); if (e.type === 'hit') Sound.hit(e.v); else if (e.type === 'land') Sound.land(); else if (e.type === 'shift') Sound.clunk(); else Sound.splash(); } car.events.length = 0;
  }
  function hud(dt) {
    $('time').textContent = fmt(game.t); $('kmh').textContent = Math.round(Math.hypot(car.vx, car.vz) * 3.6); $('rescue').hidden = !(game.stuck > 2.2 && game.mode === 'race'); $('rescue').textContent = car.upright < .4 ? 'Roll it back upright' : 'Back to the road';
    $('gear').textContent = car.dir < 0 ? 'R' : car.gear; $('rpm').style.transform = `scaleX(${Math.min(1, car.rpm / 5200).toFixed(3)})`;
    car.wh.forEach((o, i) => { const e = $('w' + i), slip = Math.max(Math.abs(o.slip) / 2.2, Math.abs(o.side) / 2), y = car.ax[i >> 1].d + car.ax[i >> 1].t * (i % 2 ? .86 : -.86); e.setAttribute('y', (i > 1 ? 40 : 12) - y * 34); e.setAttribute('fill', !o.on ? 'none' : slip > 1 ? '#e2562b' : slip > .45 ? '#f3ae24' : '#fbf0d2'); });
    $('tilt').setAttribute('transform', `rotate(${(-car.roll * 57.3).toFixed(1)} 32 33)`);
    if (game.splitT > 0 && (game.splitT -= dt) <= 0) $('split').textContent = '';
    const s = Math.max(w.START, Math.min(w.FINISH, car.s)), [x, y] = game.map(s), dot = $('dot'); dot.setAttribute('cx', x); dot.setAttribute('cy', y); $('done').setAttribute('stroke-dasharray', (s - w.START) / (w.FINISH - w.START) * 1000 + ' 1100');
    showNote();
  }

  // Screen size and automatic quality: drops resolution, then shadows, if the device can't keep up
  let quality = 0, slow = 0, frames = 0, avg = 16; const ratios = mobile ? [1.4, 1.15, .95, .75] : [1.5, 1.2, 1, .75];
  const fit = () => stage && stage.resize(innerWidth, innerHeight, Math.min(devicePixelRatio || 1, ratios[Math.min(3, quality)]));
  addEventListener('resize', fit);
  function watch(ms) { if (ms > 200) return; avg += (ms - avg) * .05; if (++frames > 80 && avg > 22 && quality < 4) { quality++; frames = 0; avg = 16; stage.quality(quality); if (quality === 4) stage.shadows(false); fit(); } }

  function loop(now) {
    requestAnimationFrame(loop); if (game.hold) return;
    const ms = last ? now - last : 16; last = now; watch(ms); const dt = Math.min(.05, ms / 1000);
    if (game.mode !== 'pause') { clockT += dt; acc += dt; while (acc >= DT) { tick(DT); acc -= DT; } }
    if (game.mode !== 'title' && (noteTimer += dt) > .05) { hud(noteTimer); noteTimer = 0; }
    if (game.mode !== 'pause') Sound.update(car, game.mode !== 'title');
    stage.draw(car, game.mode === 'pause' ? 0 : dt, game.mode === 'title' ? 'title' : 'race', clockT);
  }

  // Input
  const DRIVE = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD']);
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey) return; const live = game.mode === 'race' || game.mode === 'count';
    if (DRIVE.has(e.code) && live) { keys[e.code] = true; e.preventDefault(); }
    if (e.repeat) return;
    if (e.code === 'KeyR') rescue(); else if ((e.code === 'KeyL' || e.code === 'KeyQ') && live) setLow(!game.low); else if (e.code === 'KeyM') $('mute').click(); else if (e.code === 'KeyP' || e.code === 'Escape') { if (game.mode === 'pause') resume(); else pause(); }
    else if (e.code === 'Enter' && game.mode === 'title' && e.target.tagName !== 'BUTTON') begin();
  });
  addEventListener('keyup', e => { keys[e.code] = false; });
  const drop = () => { for (const k in keys) keys[k] = false; for (const k in pad) pad[k] = 0; document.querySelectorAll('#touch .on').forEach(b => b.classList.remove('on')); };
  addEventListener('blur', drop); document.addEventListener('visibilitychange', () => { if (document.hidden) { drop(); pause(); } });
  for (const [id, k] of [['tl', 'l'], ['tr', 'r'], ['tg', 'g'], ['tb', 'b']]) {
    const b = $(id), set = v => { pad[k] = v; b.classList.toggle('on', !!v); };
    b.addEventListener('pointerdown', e => { e.preventDefault(); set(1); try { b.setPointerCapture(e.pointerId); } catch (x) { } }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => set(0)); b.addEventListener('contextmenu', e => e.preventDefault());
    // Slide a thumb between left and right without lifting
    if (k === 'l' || k === 'r') b.addEventListener('pointermove', e => { if (!b.hasPointerCapture(e.pointerId)) return; const L = $('tl').getBoundingClientRect(), left = e.clientX < L.right + 5; pad.l = left ? 1 : 0; pad.r = left ? 0 : 1; $('tl').classList.toggle('on', left); $('tr').classList.toggle('on', !left); });
    if (k === 'l' || k === 'r') b.addEventListener('pointerup', () => { pad.l = pad.r = 0; $('tl').classList.remove('on'); $('tr').classList.remove('on'); });
  }
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch') document.documentElement.classList.add('touch'); }, true);
  $('go').onclick = begin; $('range').onclick = () => { setLow(!game.low); document.activeElement?.blur(); }; $('pause').onclick = pause; $('pagain').onclick = begin; $('pgo').onclick = () => game.mode === 'pause' ? resume() : begin(); $('rescue').onclick = rescue;
  $('mute').onclick = () => { const on = Sound.toggle(); $('waves').setAttribute('d', on ? 'M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12' : 'M17 9.5l5 5M22 9.5l-5 5'); document.activeElement?.blur(); };

  async function boot(saved) {
    try {
      if (!window.THREE) throw new Error('three');
      const tex = await Stage.load(p => { $('go').textContent = 'Loading ' + Math.round(p * 100) + '%'; }); $('go').textContent = 'Building the jungle…'; await new Promise(r => setTimeout(r, 40));
      w = World.build(); car = Car.create(w, w.START); stage = Stage.create($('view'), w, tex, { mobile, calm }); fit(); drawRoute(); reset(); showBest();
      game.mode = 'title';
      if (saved && saved.t > 0 && Array.isArray(saved.splits)) { Car.place(car, saved.s); game.t = saved.t; game.splits = saved.splits; $('title').hidden = true; $('hud').hidden = false; game.mode = 'race'; pause(); }
      $('go').disabled = false; $('go').textContent = 'Start race'; requestAnimationFrame(loop);
    } catch (e) { console.error(e); $('go').textContent = !window.THREE || String(e.message).startsWith('img/') ? 'Couldn’t load the game files. Reload to retry.' : 'This device can’t show the 3D view'; }
  }
  const hot = window.claude?.hot;
  hot?.snapshot?.(() => car && (game.mode === 'race' || game.mode === 'pause') ? { t: game.t, s: car.s, splits: game.splits } : {});
  const go = d => setTimeout(() => (document.fonts?.load ? Promise.race([Promise.all([document.fonts.load('400 92px "Saira Stencil One"'), document.fonts.load('700 46px "Saira Condensed"')]), new Promise(r => setTimeout(r, 1500))]).catch(() => { }) : Promise.resolve()).then(() => boot(d)), 30);
  if (hot?.ready) hot.ready(go); else go(hot?.data ?? {});
  window.redclay = { game, tick, hud, begin, get car() { return car; }, get w() { return w; }, get stage() { return stage; } }; // for the automated drive test
}
