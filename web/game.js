// Ties it together: title screen, input, trail and race rules, instruments, main loop.
{
  const $ = id => document.getElementById(id), DT = 1 / 120, KEY = 'red-clay-run.v4', list = Vehicles.list;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const fmt = t => { const n = Math.floor(t * 10 + 1e-6); return Math.floor(n / 600) + ':' + String(Math.floor(n / 10) % 60).padStart(2, '0') + '.' + n % 10; }, short = t => fmt(t).slice(0, -2);
  const mobile = matchMedia('(pointer:coarse)').matches, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const save = { truck: 'ridge', course: 'trail', paint: {}, best: {}, manual: false };
  try { const o = JSON.parse(localStorage.getItem(KEY)); if (o && o.best) Object.assign(save, o); else { const old = JSON.parse(localStorage.getItem('red-clay-run.v3')); if (old) for (const k of ['truck', 'course', 'paint', 'manual']) if (old[k] !== undefined) save[k] = old[k]; } } catch (e) { }
  if (!Vehicles[save.truck]) save.truck = 'ridge'; const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { } };
  const best = () => save.best[save.course + '/' + save.truck];

  const game = { mode: 'load', t: 0, splits: [], count: 0, stuck: 0, auto: false, tows: 0, done: 0, lock: 1, crawl: 0, manual: save.manual };
  const keys = {}, pad = { steer: 0, g: 0, b: 0 }, TURN = 3.8; // the wheel turns 220 degrees each way
  let w, car, stage, tex, clockT = 0, acc = 0, last = 0, noteTimer = 0, toastT = 0, bodyWarn = 0;
  const trail = () => w.course === 'trail';
  if (mobile) document.documentElement.classList.add('touch');

  // ---------- Title: event, truck, paint ----------
  const truck = () => Vehicles[save.truck], colour = () => save.paint[save.truck] || truck().paints[0];
  function title() {
    const v = truck(), b = best(), t = save.course === 'trail';
    document.querySelectorAll('#events button').forEach(e => e.setAttribute('aria-pressed', e.dataset.c === save.course));
    $('pitch').textContent = t ? 'Eleven obstacles, no rush. Pick the right gear, watch the axles, bring the truck home in one piece.' : '2.4 km of ruts, rocks, mud and streams against the clock.';
    $('tname').textContent = v.name; $('tkind').textContent = v.kind; $('specs').innerHTML = v.specs.map(([k, x]) => `<li><span>${k}</span><b class="num">${x}</b></li>`).join('');
    $('paints').innerHTML = v.paints.map((c, i) => `<button data-p="${c}" style="--c:${c}" aria-label="Paint ${i + 1}" aria-pressed="${c === colour()}"></button>`).join('');
    $('goal').textContent = t ? (b ? 'Your best: ' + stars(b.stars) + ' in ' + short(b.time) : 'Three stars: no tow, both axles healthy.') : v.medals.map((m, i) => ['Gold ', 'Silver ', 'Bronze '][i] + short(m)).join(', ') + (b ? '. Your best: ' + fmt(b.time) : '.');
  }
  const stars = n => '★★★☆☆☆'.slice(3 - n, 6 - n);
  function pick(step) { save.truck = list[(list.indexOf(truck()) + step + list.length) % list.length].id; keep(); seat(); title(); }
  let seat = () => { car = Car.create(w, w.START, truck()); stage.setCar(car.sp, colour()); reset(); show(); }
  const SHOW = () => trail() ? 62 : 190, show = () => { if (game.mode === 'race' || game.mode === 'count') return; Car.place(car, SHOW()); for (let i = 0; i < 140; i++) Car.step(car, { throttle: 0, brake: 0, steer: .35, hand: true }, DT); stage.snap(); }; // on the title it stands among the trees
  async function event(c) {
    if (c === save.course && w && w.course === c) return; save.course = c; keep(); title(); $('go').disabled = true; $('go').textContent = 'Building the course…'; game.mode = 'load'; await new Promise(r => setTimeout(r, 60)); raise(); await stage.ready(car, 'title'); game.mode = 'title'; $('go').disabled = false; $('go').textContent = 'Drive';
  }
  function raise() { stage?.dispose(); w?.solid?.dispose(); w = World.build(save.course); stage = Stage.create($('view'), w, tex, { mobile, calm }); stage.quality(quality); fit(); drawRoute(); seat(); }

  // The route strip is the road's own shape, stretched along the top
  function drawRoute() {
    const pts = []; let lo = 1e9, hi = -1e9; for (let i = 0; i < w.N; i += 5) { lo = Math.min(lo, w.X[i]); hi = Math.max(hi, w.X[i]); }
    const map = s => { const p = w.at(s); return [8 + 544 * (p.z - w.Z[0]) / (w.Z[w.N - 1] - w.Z[0]), 6 + 40 * (p.x - lo) / (hi - lo)]; }, marks = trail() ? w.obs.map(o => o.s) : w.gates;
    for (let s = w.START; s <= w.FINISH; s += 8) pts.push(map(s).map(v => v.toFixed(1)).join(' ')); const d = 'M' + pts.join('L');
    $('route').innerHTML = `<path d="${d}" fill="none" stroke="#12301f" stroke-width="8" stroke-linejoin="round" opacity=".85"/><path d="${d}" fill="none" stroke="#fbf0d2" stroke-width="3.4" stroke-linejoin="round"/><path id="done" d="${d}" pathLength="1000" fill="none" stroke="#f3ae24" stroke-width="4.6" stroke-linejoin="round" stroke-dasharray="0 1100"/>` + marks.map((s, i) => { const [x, y] = map(s); return `<rect id="m${i}" x="${x - 4}" y="${y - 4}" width="8" height="8" fill="#fbf0d2" stroke="#12301f" stroke-width="2"/>`; }).join('') + '<circle id="dot" r="8" fill="#f3ae24" stroke="#12301f" stroke-width="3"/>'; game.map = map;
  }
  const ARROWS = { bend: g => g === 'Hard' ? 'M30 34V18Q30 11 23 11H8M15 4L8 11L15 18' : g === 'Medium' ? 'M29 34V25Q29 19 24 15L12 7M12 18V7H23' : 'M25 34V24Q25 18 21 13L16 6M13 16L16 6L26 9', jump: () => 'M5 32H18L30 22M14 15Q23 4 34 10M28 4L34 10L27 15', water: () => 'M4 14Q9 8 14 14T24 14T34 14M4 26Q9 20 14 26T24 26T34 26', mud: () => 'M20 5Q8 20 12 28Q20 38 28 28Q32 20 20 5', ruts: () => 'M4 24Q9 12 14 24T24 24T34 24M4 34H36', rocks: () => 'M4 32L10 20L18 22L22 12L31 16L36 32Z', climb: () => 'M4 34L22 10L36 34M22 10L18 22', drop: () => 'M4 8H16L34 34M34 34V22M34 34L23 31', steps: () => 'M4 34H13V25H22V16H31V7H37', logs: () => 'M4 22A6 6 0 1 0 16 22A6 6 0 1 0 4 22M20 20A8 8 0 1 0 36 20A8 8 0 1 0 20 20M2 32H38', side: () => 'M4 34L36 14M12 20L24 12L28 18', boulders: () => 'M3 32L8 14L18 12L22 32M20 32L25 20L34 21L37 32Z', ditch: () => 'M3 12H13L20 32L27 12H37' };
  function showNote() {
    const ahead = trail() ? 60 : 95, n = w.notes.find(n => n.kind === 'bend' ? !trail() && n.s > car.s - 4 && n.s < car.s + 115 : n.end + (trail() ? car.sp.Lr : 0) > car.s && n.s < car.s + ahead), el = $('note');
    if (!n || game.mode !== 'race') { el.hidden = true; game.note = null; return; }
    if (game.note !== n) { game.note = n; const a = $('arrow'); a.setAttribute('d', ARROWS[n.kind](n.grade)); a.setAttribute('transform', n.kind === 'bend' && n.dir < 0 ? 'translate(40 0) scale(-1 1)' : ''); $('ntext').textContent = n.text; }
    const d = Math.max(0, Math.round((n.s - car.s - car.sp.half[1]) / 5) * 5), wrong = n.need && (n.need === '4L' ? !car.low : car.mode === '2H'); el.classList.toggle('hot', !!wrong || n.grade === 'Hard');
    $('ndist').textContent = wrong ? 'Needs ' + n.need + (d ? ', ' + d + ' m' : '') : n.tip || (d ? 'in ' + d + ' m' : 'now') + (n.low && !car.low ? ', use low range' : ''); el.hidden = false;
  }
  function toast(t, bad, sec = 2.6) { $('toast').textContent = t; $('toast').classList.toggle('bad', !!bad); $('toast').hidden = false; toastT = sec; }

  // ---------- Rules ----------
  function reset() { Car.place(car, w.START); Object.assign(car, { mode: car.sp.modes[0], low: false, health: [1, 1], broken: [false, false], bodyHits: 0, wear: trail(), work: [[0, 0], [0, 0]] }); car.events.length = 0; Object.assign(game, { t: 0, splits: [], stuck: 0, note: null, tows: 0, done: 0, lost: 0, from: [1, 1], lock: trail() || !car.sp.centre ? 1 : 0, crawl: 0 }); w.heal(); w.solid?.reset(); car.psi = trail() ? car.sp.tyre.trail : car.sp.tyre.road; for (let i = 0; i < 160; i++) Car.step(car, { throttle: 0, brake: 0, steer: 0 }, DT); car.events.length = 0; stage.snap(); $('split').textContent = ''; $('rescue').hidden = true; if (trail()) w.obs.forEach((o, i) => $('m' + i)?.setAttribute('fill', '#fbf0d2')); }
  function begin() { Sound.start(); reset(); $('title').hidden = $('panel').hidden = true; $('hud').hidden = false; document.activeElement?.blur(); $('big').textContent = ''; if (trail()) { game.mode = 'race'; toast('Start in ' + car.sp.modes[Math.min(1, car.sp.modes.length - 1)].replace('4L', '4H') + '. The first climb is loose.', false, 4); } else { game.mode = 'count'; game.count = 3.2; game.shown = 0; } }
  const current = () => w.obs.find(o => car.s > o.s - o.half - 14 && car.s < o.s + o.half + 6);
  function rescue() { game.crawl = 0;
    if (game.mode !== 'race') return; let s = Math.max(w.START, car.s - 6); if (trail()) { const o = current(); if (o) s = Math.max(w.START, o.s - o.half - 9); game.lost += 2 - car.health[0] - car.health[1]; game.tows++; car.health = [1, 1]; car.broken = [false, false]; game.from = [1, 1]; }
    const m = car.mode, low = car.low; Car.place(car, s); car.mode = m; car.low = low; game.stuck = 0; stage.snap(); $('rescue').hidden = true; if (trail()) toast('Winched back and repaired. Try another line.', false, 3);
  }
  function pause() { if (game.mode !== 'race' && game.mode !== 'count') return; game.was = game.mode; game.mode = 'pause'; Sound.silence(); panel('Paused', fmt(game.t), trail() ? game.done + ' of ' + w.obs.length + ' obstacles done.' : 'The clock is stopped.', 'Resume'); }
  function resume() { game.mode = game.was; $('panel').hidden = true; last = 0; document.activeElement?.blur(); }
  function home() { $('panel').hidden = $('hud').hidden = true; $('title').hidden = false; game.mode = 'title'; Sound.silence(); reset(); show(); title(); }
  const delta = d => (d < 0 ? '−' : '+') + Math.abs(d).toFixed(1), pct = v => Math.round(v * 100) + '%';
  function panel(h, t, sub, go) {
    $('phead').textContent = h; $('ptime').textContent = t; $('psub').textContent = sub; $('pgo').textContent = go; $('pagain').hidden = go !== 'Resume'; const ref = game.mode === 'done' ? game.old : best();
    $('psplits').innerHTML = trail() ? [['Front axle', pct(car.health[0])], ['Rear axle', pct(car.health[1])], ['Tows', game.tows], ['Time', fmt(game.t)]].map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('') : game.splits.map((s, i) => `<tr><td>${i === 4 ? 'Finish' : 'Checkpoint ' + (i + 1)}</td><td>${fmt(s)}</td><td>${ref && ref.splits ? delta(s - ref.splits[i]) : ''}</td></tr>`).join('');
    $('panel').hidden = false; $('pgo').focus({ preventScroll: true });
  }
  function finish() {
    const t = game.t, id = save.course + '/' + save.truck, old = save.best[id]; game.old = old; game.mode = 'done'; Sound.win(); $('note').hidden = true; let head, big, sub;
    if (trail()) { const low = Math.min(...car.health), n = !game.tows && low >= .75 ? 3 : game.tows <= 2 && low >= .4 ? 2 : 1, better = !old || n > old.stars || n === old.stars && t < old.time; if (better) save.best[id] = { stars: n, time: t }; head = n === 3 ? 'Perfect run' : 'Trail done'; big = stars(n); sub = n === 3 ? 'No tow, axles in good shape.' : game.tows ? 'Fewer tows earn the next star.' : 'Keep both axles above 75% for the last star.'; }
    else { const M = car.sp.medals, k = M.findIndex(m => t <= m), rec = !old || t < old.time; if (rec) save.best[id] = { time: t, splits: game.splits.slice() }; head = k < 0 ? 'Finished' : ['Gold!', 'Silver!', 'Bronze!'][k]; big = fmt(t); sub = (rec && old ? 'New best, ' + (old.time - t).toFixed(1) + ' s quicker. ' : !rec ? (t - old.time).toFixed(1) + ' s off your best. ' : '') + (k === 0 ? 'Nothing left to beat but yourself.' : ['Gold', 'Silver', 'Bronze'][k < 0 ? 2 : k - 1] + ' is ' + (t - M[k < 0 ? 2 : k - 1]).toFixed(1) + ' s away.'); }
    keep(); setTimeout(() => { if (game.mode !== 'done') return; Sound.silence(); panel(head, big, sub, 'Drive again'); game.old = null; }, 1700);
  }

  // ---------- Controls ----------
  function range(m) { const why = Car.setMode(car, m); if (why === 'slow') { toast(m === '4L' || car.low ? 'Slow to walking pace to change range' : 'Too fast to change', true); Sound.refuse(); } }
  function shift(d) { if (!game.manual) { game.manual = true; toast('Manual gears. Tap D for automatic.', false, 2); } game.ask = d; }
  function auto() { game.manual = !game.manual; save.manual = game.manual; keep(); toast(game.manual ? 'Manual: you change gear' : 'Automatic', false, 1.6); }
  // Locks go one step at a time: centre in high range where there is one, rear, then every axle
  const NAMES = { R: 'Rear', RF: 'All', F: 'All' }, lockSteps = () => { const P = car.sp; if (car.low || !P.lockLow) return ['Open', ...P.lockers.map(k => NAMES[k])]; return P.centre ? ['Open', 'Centre'] : ['Open']; };
  function lock() { const L = lockSteps(); if (L.length < 2) { toast('The axle lock works in 4L', true, 1.6); return; } game.lock = (Math.min(game.lock, L.length - 1) + 1) % L.length; toast(['Differentials open', car.low || !car.sp.lockLow ? (L[1] === 'All' ? 'Both axles locked' : 'Rear axle locked') : 'Centre locked, front and rear turn together', 'Both axles locked, steering gets heavy'][game.lock], false, 1.8); Sound.clunk(); }
  function air() { const T = car.sp.tyre, L = [T.road, Math.round((T.road + T.trail) / 2), T.trail, T.floor], i = L.findIndex(p => p < car.psi - .5), p = i < 0 ? T.road : L[i]; if (Car.setPsi(car, p)) { toast('Stop first, then change the pressure', true, 1.8); Sound.refuse(); return; } toast(p + ' psi' + (p === T.road ? ', for the road' : p === T.floor ? ', the limit for this rim. Go gently' : p <= T.trail ? ', long soft footprint' : ''), false, 2); Sound.air?.(p < T.road); }
  function crawl() { if (!car.low) { toast('Crawl control works in 4L', true, 1.6); return; } game.crawl = (game.crawl + 1) % 4; toast(game.crawl ? 'Crawl ' + game.crawl + ': it holds ' + (Car.CRAWL[game.crawl - 1] * 3.6).toFixed(1) + ' km/h, you steer' : 'Crawl control off', false, 1.8); }
  const CAMS = ['Chase', 'High', 'Wheel', 'Bonnet', 'Driver']; function camera() { stage.view.mode = (stage.view.mode + 1) % 5; stage.view.ready = false; toast(CAMS[stage.view.mode] + ' view', false, 1.2); }
  function input() {
    if (game.auto) { const a = Car.autopilot(car, trail() ? 1 : .9); game.lock = typeof a.lock === 'number' ? a.lock : 1; return a; }
    const k = (...c) => c.some(x => keys[x]) ? 1 : 0, soft = keys.ShiftLeft || keys.ShiftRight ? 1 : car.low ? .42 : trail() ? .7 : 1, ask = game.ask || 0; game.ask = 0;
    if (!car.low) game.crawl = 0; const inp = { throttle: Math.max(k('ArrowUp', 'KeyW') * soft, pad.g), brake: Math.max(k('ArrowDown', 'KeyS'), pad.b), steer: clamp(k('ArrowLeft', 'KeyA') - k('ArrowRight', 'KeyD') + pad.steer, -1, 1), hand: !!keys.Space, lock: game.lock, man: game.manual, shift: ask };
    if (inp.brake > .05) game.crawl = 0; return game.crawl && inp.throttle < .05 ? Car.crawl(car, inp, game.crawl, DT) : inp; // the brake pedal always takes over
  }
  // One slice of game time. Kept apart from drawing so a test can drive a whole trail.
  function tick(dt) {
    const m = game.mode;
    if (m === 'count') {
      game.count -= dt; const n = Math.ceil(game.count - .2); if (n !== game.shown && n > 0) { game.shown = n; $('big').textContent = n; Sound.beep(false); }
      Car.step(car, { throttle: 0, brake: 0, steer: 0, hand: true, lock: game.lock }, dt);
      if (game.count <= .2) { game.mode = 'race'; $('big').textContent = 'Go'; Sound.beep(true); setTimeout(() => { if ($('big').textContent === 'Go') $('big').textContent = ''; }, 800); }
    } else if (m === 'race') {
      Car.step(car, input(), dt); game.t += dt;
      if (trail()) { const o = w.obs[game.done]; if (o && car.s > o.s + o.half + car.sp.Lr + 1) { const hurt = game.from[0] + game.from[1] - car.health[0] - car.health[1]; $('m' + game.done)?.setAttribute('fill', hurt > .1 ? '#b5441f' : '#f3ae24'); game.done++; game.from = car.health.slice(); Sound.gate(); toast(o.name + (hurt < .02 ? ': clean' : ': through, axles took ' + pct(hurt / 2)), hurt > .1); } if (car.s >= w.FINISH) finish(); }
      else { const i = game.splits.length, ref = best(); if (i < 5 && car.s >= w.gates[i] && Math.abs(car.lat) < 14) { game.splits.push(game.t); if (i === 4) finish(); else { Sound.gate(); $('split').textContent = 'Checkpoint ' + (i + 1) + (ref && ref.splits ? '  ' + delta(game.t - ref.splits[i]) : ''); game.splitT = 4; } } }
      game.stuck = Math.abs(car.vf) < (trail() ? .12 : .5) && game.t > 4 && (car.throttle > .2 || car.brake > .2 || !trail()) || car.tipped > .8 || Math.abs(car.lat) > 13 || car.broken[0] && car.broken[1] ? game.stuck + dt : Math.max(0, game.stuck - dt * 2);
      if (car.dist > 45) rescue();
    } else if (m === 'done') Car.step(car, { throttle: 0, brake: car.vf > 1 ? .55 : 0, steer: clamp(Car.autopilot(car).steer, -1, 1), hand: car.vf < 1, lock: false }, dt);
    for (const e of car.events) {
      if (e.type === 'up' || e.type === 'down') { Sound.gear(); continue; } if (e.type === 'refuse') { Sound.refuse(); toast('Too fast for that gear', true, 1.4); continue; }
      if (e.type === 'break') { Sound.snap(); toast((e.axle ? 'Rear' : 'Front') + ' axle snapped' + (e.why === 'twist' ? ': too much gas' : ': hit too hard'), true, 5); game.stuck = 0; continue; }
      stage.burst(car, e.type, e.v || 0); if (e.type === 'hit') Sound.hit(e.v); else if (e.type === 'land') Sound.land(); else if (e.type === 'shift') { Sound.clunk(); if (game.mode === 'race') toast(car.mode + (car.low ? ', low range' + (car.lockN ? car.sp.lockers[car.lockN - 1] === 'R' ? ', rear axle locked' : ', both axles locked' : '') : car.mode === '4H' ? (car.sp.centre ? ', all wheels, centre ' + (car.lockC ? 'locked' : 'open') : ', four-wheel drive') : ', rear-wheel drive'), false, 2); } else Sound.splash();
    } car.events.length = 0;
  }

  // ---------- Instruments ----------
  const HUES = v => v < .6 ? '#8fc46a' : v < .88 ? '#f3ae24' : '#e2562b';
  function hud(dt) {
    const v = Math.hypot(car.vx, car.vz) * 3.6; $('time').textContent = trail() ? game.done + '/' + w.obs.length : fmt(game.t); if (trail()) $('split').textContent = fmt(game.t) + (game.tows ? ', ' + game.tows + (game.tows > 1 ? ' tows' : ' tow') : '');
    $('kmh').textContent = v < 9.5 ? v.toFixed(1) : Math.round(v); const both = car.broken[0] || car.broken[1]; $('rescue').hidden = !((game.stuck > 2.2 || both) && game.mode === 'race'); $('rescue').textContent = car.upright < .4 ? 'Roll it back upright' : both ? 'Tow and repair' : trail() ? 'Winch me back' : 'Back to the road';
    // Rev counter
    $('gear').textContent = car.dir < 0 ? 'R' : car.gear; $('gmode').textContent = car.lockup ? 'locked up' : game.manual ? 'manual' : 'auto'; const a = -130 + 260 * clamp(car.rpm / (car.sp.redline * 1.08), 0, 1); $('needle').setAttribute('transform', `rotate(${a.toFixed(1)} 50 50)`);
    const hot = car.atf > 122; $('oil').hidden = car.atf < 112; $('oil').textContent = 'Gearbox ' + Math.round(car.atf) + '°'; $('oil').classList.toggle('bad', hot);
    document.querySelectorAll('#range button').forEach(b => { b.hidden = !car.sp.modes.includes(b.dataset.m); b.setAttribute('aria-pressed', (car.wantMode || car.mode) === b.dataset.m); b.classList.toggle('busy', car.wantMode === b.dataset.m); });
    const steps = lockSteps(), at = Math.min(game.lock, steps.length - 1); $('lock').setAttribute('aria-pressed', at > 0); $('lock').disabled = steps.length < 2; $('lockv').textContent = steps[at]; $('psiv').textContent = Math.round(car.psi) + ' psi'; $('psi').setAttribute('aria-pressed', car.psi < car.sp.tyre.road - .5); $('crawl').disabled = !car.low; $('crawlv').textContent = game.crawl ? (Car.CRAWL[game.crawl - 1] * 3.6).toFixed(1) : 'Off'; $('crawl').setAttribute('aria-pressed', !!game.crawl);
    const lean = car.roll * 57.3, tip = Math.abs(lean) > 30; $('lean').setAttribute('transform', `rotate(${(-lean).toFixed(1)} 17 13)`); $('lean').setAttribute('stroke', tip ? '#ff8a61' : '#fbf0d2'); $('leanv').textContent = Math.abs(Math.round(lean)) + '°'; $('box').textContent = game.manual ? 'M' : 'D'; $('box').setAttribute('aria-pressed', game.manual);
    // Axle gauge: how each axle sits, which wheels carry or spin, and how close it is to breaking
    let worst = 0; for (const k of [0, 1]) {
      const A = car.ax[k], s = car.stress[k], n = 'ab'[k], broke = car.broken[k]; worst = Math.max(worst, s); const t = -A.t * 57.3 - car.roll * 57.3; $(n + 'x').setAttribute('transform', `rotate(${clamp(t, -32, 32).toFixed(1)} 60 24)`); $(n + 'beam').setAttribute('stroke', broke ? '#e2562b' : HUES(s)); $(n + 'beam').setAttribute('stroke-dasharray', broke ? '30 14' : '0');
      for (const i of [0, 1]) { const o = car.wh[k * 2 + i], slip = Math.max(Math.abs(o.slip) / 1.6, Math.abs(o.side) / 2), e = $(n + i); e.setAttribute('fill', !o.on ? 'none' : slip > 1 ? '#e2562b' : slip > .4 ? '#f3ae24' : '#fbf0d2'); }
      $(n + 'bar').style.transform = `scaleX(${clamp(s / 1.2, 0, 1).toFixed(3)})`; $(n + 'bar').style.background = HUES(s); $(n + 'pct').textContent = broke ? 'snapped' : trail() ? pct(car.health[k]) : ''; $(n + 'pct').style.color = trail() && car.health[k] < .5 ? '#ff9c78' : '';
    }
    const say = both ? 'Broken' : worst > .95 ? 'Stop' : worst > .72 ? 'Easy' : 'Go'; $('verdict').textContent = say; $('verdict').style.background = both || worst > .95 ? '#b5441f' : worst > .72 ? '#f3ae24' : '#2f6a3c'; $('verdict').style.color = worst > .72 && worst <= .95 && !both ? '#1b2412' : '#fbf0d2';
    $('rim').setAttribute('transform', `rotate(${(-pad.steer * TURN * 57.3 + (car.kick || 0) * 5).toFixed(1)} 60 60)`);
    if (toastT > 0 && (toastT -= dt) <= 0) $('toast').hidden = true; if (game.splitT > 0 && (game.splitT -= dt) <= 0) $('split').textContent = '';
    const s = clamp(car.s, w.START, w.FINISH), [x, y] = game.map(s), dot = $('dot'); dot.setAttribute('cx', x); dot.setAttribute('cy', y); $('done').setAttribute('stroke-dasharray', (s - w.START) / (w.FINISH - w.START) * 1000 + ' 1100'); showNote();
  }
  function dial() { const R = car.sp.redline * 1.08, p = (v, r) => { const a = (-130 + 260 * v / R - 90) / 57.2958; return [(50 + Math.cos(a) * r).toFixed(1), (50 + Math.sin(a) * r).toFixed(1)]; }; let s = `<path d="M${p(0, 44)}A44 44 0 1 1 ${p(R, 44)}" class="ring"/><path d="M${p(car.sp.redline - 350, 44)}A44 44 0 0 1 ${p(R, 44)}" class="red"/>`; for (let k = 0; k <= R; k += 500) s += `<path d="M${p(k, 44)}L${p(k, k % 1000 ? 39 : 35)}" class="tick"/>`; $('ticks').innerHTML = s; }

  // Screen size and automatic quality: drops resolution, then effects, then shadows, if the device can't keep up
  let quality = 0, frames = 0, avg = 16; const ratios = mobile ? [1.4, 1.15, .95, .75] : [1.5, 1.2, 1, .75];
  const fit = () => { if (!stage) return; stage.resize(innerWidth, innerHeight, Math.min(devicePixelRatio || 1, ratios[Math.min(3, quality)])); stage.view.lift = innerHeight > innerWidth ? 0.13 : innerHeight < 480 ? 0.19 : mobile ? 0.12 : 0.09; }; addEventListener('resize', fit);
  function watch(ms) { if (ms > 200) return; avg += (ms - avg) * .05; if (++frames > 80 && avg > 22 && quality < 4) { quality++; frames = 0; avg = 16; stage.quality(quality); if (quality === 4) stage.shadows(false); fit(); } }
  function loop(now) {
    requestAnimationFrame(loop); if (game.hold || game.mode === 'load') { last = 0; return; }
    const ms = last ? now - last : 16; last = now; watch(ms); const dt = Math.min(.05, ms / 1000);
    if (!wheel.held && pad.steer) { const back = dt * Math.min(3.2, .3 + Math.abs(car.vf) * .75); pad.steer = Math.abs(pad.steer) <= back ? 0 : pad.steer - Math.sign(pad.steer) * back; }
    if (game.mode !== 'pause') { clockT += dt; acc += dt; while (acc >= DT) { tick(DT); acc -= DT; } }
    if (game.mode !== 'title' && (noteTimer += dt) > .04) { hud(noteTimer); noteTimer = 0; }
    if (game.mode !== 'pause') Sound.update(car, game.mode !== 'title'); stage.draw(car, game.mode === 'pause' ? 0 : dt, game.mode === 'title' ? 'title' : 'race', clockT);
  }

  // ---------- Input ----------
  const DRIVE = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight']);
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey) return; const live = game.mode === 'race' || game.mode === 'count'; if (DRIVE.has(e.code) && live) { keys[e.code] = true; e.preventDefault(); } if (e.repeat) return; const c = e.code;
    if (c === 'KeyM') $('mute').click(); else if (c === 'KeyP' || c === 'Escape') { if (game.mode === 'pause') resume(); else pause(); } else if (c === 'Enter' && game.mode === 'title' && e.target.tagName !== 'BUTTON') begin(); else if (game.mode === 'title' && (c === 'ArrowLeft' || c === 'ArrowRight')) pick(c === 'ArrowLeft' ? -1 : 1);
    if (!live) return; if (c === 'KeyR') rescue(); else if (c === 'KeyL') lock(); else if (c === 'KeyT') air(); else if (c === 'KeyX') crawl(); else if (c === 'KeyE') shift(1); else if (c === 'KeyQ') shift(-1); else if (c === 'KeyG') auto(); else if (c === 'KeyC') camera(); else if (/^Digit[123]$/.test(c)) range(['2H', '4H', '4L'][c[5] - 1]);
  });
  addEventListener('keyup', e => { keys[e.code] = false; });
  const drop = () => { for (const k in keys) keys[k] = false; pad.g = pad.b = 0; wheel.held = false; for (const id of ['tg', 'tb']) $(id).style.setProperty('--p', 0); };
  addEventListener('blur', drop); document.addEventListener('visibilitychange', () => { if (document.hidden) { drop(); pause(); } });
  // Pedals: how far up you press is how hard you press
  for (const [id, k] of [['tg', 'g'], ['tb', 'b']]) {
    const b = $(id), press = e => { const r = b.getBoundingClientRect(), v = clamp(1.12 - (e.clientY - r.top) / r.height, .12, 1); pad[k] = v; if (k === 'b') game.crawl = 0; b.style.setProperty('--p', v.toFixed(2)); }, up = () => { pad[k] = 0; b.style.setProperty('--p', 0); };
    b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) { } press(e); }); b.addEventListener('pointermove', e => { if (b.hasPointerCapture(e.pointerId)) press(e); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, up); b.addEventListener('contextmenu', e => e.preventDefault());
  }
  // Steering wheel: grab it anywhere and turn. It comes back by itself, faster when the truck is rolling
  const wheel = { held: false, a: 0, id: null }; {
    const el = $('wheel'), ang = e => { const r = el.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2); };
    el.addEventListener('pointerdown', e => { e.preventDefault(); if (wheel.held) return; try { el.setPointerCapture(e.pointerId); } catch (x) { } wheel.held = true; wheel.id = e.pointerId; wheel.a = ang(e); });
    el.addEventListener('pointermove', e => { if (!wheel.held || e.pointerId !== wheel.id) return; const a = ang(e); let d = a - wheel.a; d = Math.atan2(Math.sin(d), Math.cos(d)); wheel.a = a; pad.steer = clamp(pad.steer - clamp(d, -.6, .6) / TURN, -1, 1); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, e => { if (e.pointerId === wheel.id) { wheel.held = false; wheel.id = null; } }); el.addEventListener('contextmenu', e => e.preventDefault());
  }
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch') document.documentElement.classList.add('touch'); }, true);
  const tap = (id, f) => { $(id).onclick = () => { f(); if (game.mode !== 'title') document.activeElement?.blur(); }; };
  tap('go', begin); tap('pause', pause); tap('pagain', begin); tap('phome', home); tap('pgo', () => game.mode === 'pause' ? resume() : begin()); tap('rescue', rescue); tap('cam', camera); tap('box', auto); tap('gup', () => shift(1)); tap('gdn', () => shift(-1)); tap('lock', lock); tap('psi', air); tap('crawl', crawl); tap('prev', () => pick(-1)); tap('next', () => pick(1));
  document.querySelectorAll('#range button').forEach(b => b.onclick = () => { range(b.dataset.m); b.blur(); }); document.querySelectorAll('#events button').forEach(b => b.onclick = () => event(b.dataset.c));
  $('paints').onclick = e => { const p = e.target.dataset.p; if (p) { save.paint[save.truck] = p; keep(); stage.setCar(car.sp, p); title(); } };
  $('mute').onclick = () => { const on = Sound.toggle(); $('waves').setAttribute('d', on ? 'M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12' : 'M17 9.5l5 5M22 9.5l-5 5'); document.activeElement?.blur(); };
  const setSeat = seat; seat = () => { setSeat(); dial(); };

  async function boot(saved) {
    try {
      title(); if (!window.BABYLON) throw new Error('babylon'); GPU.start($('view')); const solid = Solid.load(); tex = await Stage.load(p => { $('go').textContent = 'Loading ' + Math.round(p * 100) + '%'; }); await solid; $('go').textContent = 'Building the course…'; await new Promise(r => setTimeout(r, 40));
      if (saved && saved.course) { save.course = saved.course; save.truck = saved.truck; } raise(); title(); await stage.ready(car, 'title'); game.mode = 'title';
      if (saved && saved.t > 0) { Car.place(car, saved.s); Object.assign(car, { mode: saved.gear, low: saved.gear === '4L', psi: saved.psi || car.psi, health: saved.health }); Object.assign(game, { t: saved.t, splits: saved.splits, tows: saved.tows, done: saved.done }); $('title').hidden = true; $('hud').hidden = false; game.mode = 'race'; pause(); }
      $('go').disabled = false; $('go').textContent = 'Drive'; requestAnimationFrame(loop);
    } catch (e) { console.error(e); $('go').textContent = !window.BABYLON || !Solid.ready && !String(e.message).includes('webgl') || String(e.message).startsWith('img/') ? 'Couldn’t load the game files. Reload to retry.' : 'This device can’t show the 3D view'; }
  }
  const hot = window.claude?.hot;
  hot?.snapshot?.(() => car && (game.mode === 'race' || game.mode === 'pause') ? { course: save.course, truck: save.truck, t: game.t, s: car.s, splits: game.splits, gear: car.mode, psi: car.psi, health: car.health, tows: game.tows, done: game.done } : {});
  const go = d => setTimeout(() => (document.fonts?.load ? Promise.race([Promise.all([document.fonts.load('400 92px "Saira Stencil One"'), document.fonts.load('700 46px "Saira Condensed"')]), new Promise(r => setTimeout(r, 1500))]).catch(() => { }) : Promise.resolve()).then(() => boot(d)), 30);
  if (hot?.ready) hot.ready(go); else go(hot?.data ?? {});
  window.redclay = { game, tick, hud, begin, pick, event, get car() { return car; }, get w() { return w; }, get stage() { return stage; } }; // for the automated drive test
}
