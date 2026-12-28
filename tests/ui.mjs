// Plays the real page in a real browser: loads it, draws a frame, drives by touch or keyboard, pauses, restarts,
// then lets the auto-driver finish the trail and reads the result card. `node tests/ui.mjs phone|desktop`
import fs from 'node:fs'; import assert from 'node:assert/strict'; import { chromium } from 'playwright'; import { serve } from '../tools/serve.mjs';
const phone = (process.argv[2] ?? 'phone') === 'phone', OUT = 'test-results'; fs.mkdirSync(OUT, { recursive: true });
const three = fs.readFileSync(new URL('../node_modules/three/build/three.min.js', import.meta.url)), site = await serve();
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: phone ? { width: 844, height: 390 } : { width: 1280, height: 720 }, hasTouch: phone, isMobile: phone })).newPage(), errors = [];
page.setDefaultTimeout(180000); page.on('pageerror', e => errors.push(e.stack)); page.on('console', m => { if (m.type() === 'error' && !/fonts\.g|net::/.test(m.text())) errors.push(m.text()); });
await page.route('**/three.min.js', r => r.fulfill({ body: three, contentType: 'text/javascript' })); await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
const car = () => page.evaluate(() => { const c = redclay.car, g = redclay.game; return { id: c.sp.id, mode: g.mode, v: c.vf, steer: c.steer, throttle: c.throttle, gear: c.gear, range: c.mode, lock: c.lock, s: c.s, t: g.t, splits: g.splits.length, done: g.done, tows: g.tows }; });
const step = (name, info = '') => console.log('ok', name, info), press = s => phone ? page.tap(s) : page.click(s), shown = id => page.evaluate(id => document.querySelector(id).getAttribute('aria-pressed'), id);
// Controls must stay on the screen, apart from each other, and in proportion to it
const layout = () => page.evaluate(() => {
  redclay.hud(.1); const box = id => { const e = document.getElementById(id); if (!e || e.hidden) return null; const r = e.getBoundingClientRect(); return r.width ? { id, x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height } : null; }, all = ['clock', 'tools', 'dash', 'range', 'lock', 'shifters', 'wheel', 'tg', 'tb'].map(box).filter(Boolean), bad = [];
  for (const a of all) { if (a.x < -1 || a.y < -1 || a.r > innerWidth + 1 || a.b > innerHeight + 1) bad.push(a.id + ' is off the screen'); for (const b of all) if (a.id < b.id && a.x < b.r - 1 && b.x < a.r - 1 && a.y < b.b - 1 && b.y < a.b - 1) bad.push(a.id + ' covers ' + b.id); }
  const short = Math.min(innerWidth, innerHeight), W = box('wheel'); if (W && (W.w / short > .4 || W.w < 96)) bad.push('wheel size ' + W.w); return bad;
});
try {
  await page.goto(site.url); await page.waitForFunction(() => window.redclay && redclay.game.mode === 'title'); assert.equal(await page.innerText('#go'), 'Drive'); step('loads to the title');
  await page.evaluate(() => { redclay.game.hold = true; redclay.stage.resize(innerWidth, innerHeight, 1); for (let i = 0; i < 2; i++) redclay.stage.draw(redclay.car, .016, 'title', 3); }); await page.screenshot({ path: `${OUT}/title.png` });
  assert.deepEqual(errors, [], 'shaders or scripts failed'); step('draws a frame without shader errors');
  // CI has no graphics card, so from here only the game runs and the picture is left out
  const quiet = () => page.evaluate(() => { redclay.stage.renderer.render = () => { }; redclay.game.hold = false; });
  await quiet(); await press('#next'); assert.equal((await car()).id, 'clay'); assert.match(await page.innerText('#tname'), /Clay/); await press('#prev'); assert.equal((await car()).id, 'ridge'); step('chooses a truck');
  await press('#events [data-c=race]'); await page.waitForFunction(() => redclay.game.mode === 'title' && redclay.w.course === 'race'); await press('#events [data-c=trail]'); await page.waitForFunction(() => redclay.game.mode === 'title' && redclay.w.course === 'trail'); await quiet(); assert.deepEqual(errors, []); step('switches between trail and race');
  await press('#go'); await page.waitForFunction(() => redclay.game.mode === 'race'); step('drives off'); assert.deepEqual(await layout(), []);
  await press('#range [data-m="4H"]'); await page.waitForFunction(() => redclay.car.mode === '4H');
  if (phone) {
    const cd = await page.context().newCDPSession(page), rect = id => page.evaluate(id => { const r = document.getElementById(id).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, id), touch = (type, touchPoints) => cd.send('Input.dispatchTouchEvent', { type, touchPoints });
    const G = await rect('tg'), W = await rect('wheel'), gas = k => ({ x: G.x + G.w / 2, y: G.y + G.h * (1 - k), id: 1 }), grip = a => ({ x: W.x + W.w / 2 + Math.cos(a) * W.w * .4, y: W.y + W.h / 2 + Math.sin(a) * W.w * .4, id: 2 });
    await touch('touchStart', [gas(.3)]); await page.waitForFunction(() => redclay.car.throttle > .15); const soft = (await car()).throttle; await touch('touchMove', [gas(.95)]); await page.waitForFunction(() => redclay.car.throttle > .8); assert.ok(soft < .6, 'low on the pedal must be gentle, got ' + soft); step('gas pedal is gradual', soft.toFixed(2) + ' to ' + (await car()).throttle.toFixed(2));
    await touch('touchStart', [gas(.95), grip(-1.57)]); for (let a = -1.6; a > -2.7; a -= .15) await touch('touchMove', [gas(.95), grip(a)]); await page.waitForFunction(() => redclay.car.steer > .1); step('steering wheel turned left while on the gas');
    await touch('touchEnd', []); await page.waitForFunction(() => Math.abs(redclay.car.steer) < .06); step('wheel comes back to the middle');
  } else {
    await page.keyboard.down('ArrowUp'); await page.waitForFunction(() => redclay.car.vf > 3); await page.keyboard.down('ArrowLeft'); await page.waitForFunction(() => redclay.car.steer > .1); step('gas and steering held together'); await page.keyboard.up('ArrowLeft'); await page.keyboard.up('ArrowUp');
  }
  await page.evaluate(() => { const c = redclay.car; for (let i = 0; i < 1200 && c.vf > .3; i++) Car.step(c, { throttle: 0, brake: .6, steer: 0 }, 1 / 120); }); await press('#range [data-m="4L"]'); await page.waitForFunction(() => redclay.car.low); await page.evaluate(() => redclay.hud(.1)); assert.equal(await shown('#range [data-m="4L"]'), 'true'); assert.equal((await car()).lock, true); await press('#lock'); await page.waitForFunction(() => !redclay.car.lock); step('goes to low range, locks and unlocks the axle');
  await press('#gup'); await page.waitForFunction(() => redclay.car.man); await page.waitForFunction(() => document.getElementById('gmode').textContent === 'manual'); await press('#box'); await page.waitForFunction(() => !redclay.car.man); step('manual gears and back to automatic');
  await press('#pause'); const a = (await car()).t; await page.waitForTimeout(500); assert.equal((await car()).t, a); step('pause stops the clock'); await press('#pgo'); assert.equal((await car()).mode, 'race');
  await press('#pause'); await press('#pagain'); const r = await car(); assert.equal(r.mode, 'race'); assert.ok(r.t < .5); assert.equal(r.range, '2H'); step('restart begins again in two-wheel drive');
  if (phone) { for (const [width, height] of [[390, 844], [360, 640], [667, 375], [932, 430], [1024, 768], [844, 390]]) { await page.setViewportSize({ width, height }); assert.deepEqual(await layout(), [], width + '×' + height); } step('controls fit six screen sizes'); }
  await page.evaluate(() => { redclay.game.auto = true; for (let n = 0; redclay.game.mode !== 'done' && n < 90000; n++) redclay.tick(1 / 120); });
  const e = await car(); assert.equal(e.mode, 'done'); assert.equal(e.done, 11); await page.waitForSelector('#panel:not([hidden])'); assert.match(await page.innerText('#ptime'), /★/); assert.equal(e.tows, 0); step('auto-driver crosses all eleven obstacles', e.t.toFixed(0) + ' s, ' + await page.innerText('#ptime'));
  assert.deepEqual(errors, []);
} catch (e) { await page.screenshot({ path: `${OUT}/failed.png` }).catch(() => { }); console.error(errors.join('\n')); throw e; } finally { await browser.close(); site.close(); }
