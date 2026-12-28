// Plays the real page in a real browser: loads it, draws a frame, drives by touch or keyboard, pauses, restarts,
// then lets the auto-driver finish the race and reads the result card. `node tests/ui.mjs phone|desktop`
import fs from 'node:fs'; import assert from 'node:assert/strict'; import { chromium } from 'playwright'; import { serve } from '../tools/serve.mjs';
const phone = (process.argv[2] ?? 'phone') === 'phone', OUT = 'test-results'; fs.mkdirSync(OUT, { recursive: true });
const three = fs.readFileSync(new URL('../node_modules/three/build/three.min.js', import.meta.url)), site = await serve();
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: phone ? { width: 844, height: 390 } : { width: 1280, height: 720 }, hasTouch: phone, isMobile: phone })).newPage(), errors = [];
page.setDefaultTimeout(180000); page.on('pageerror', e => errors.push(e.stack)); page.on('console', m => { if (m.type() === 'error' && !/fonts\.g|net::/.test(m.text())) errors.push(m.text()); });
await page.route('**/three.min.js', r => r.fulfill({ body: three, contentType: 'text/javascript' })); await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
const car = () => page.evaluate(() => { const c = redclay.car, g = redclay.game; return { mode: g.mode, v: c.vf, steer: c.steer, s: c.s, low: c.low, t: g.t, splits: g.splits.length }; });
const step = (name, info = '') => console.log('ok', name, info);
try {
  await page.goto(site.url); await page.waitForFunction(() => window.redclay && redclay.game.mode === 'title'); assert.equal(await page.innerText('#go'), 'Start race'); step('loads to the title');
  await page.evaluate(() => { redclay.game.hold = true; redclay.stage.resize(innerWidth, innerHeight, 1); redclay.stage.draw(redclay.car, .016, 'title', 3); }); await page.screenshot({ path: `${OUT}/title.png` });
  assert.deepEqual(errors, [], 'shaders or scripts failed'); step('draws a frame without shader errors');
  // CI has no graphics card, so from here only the game runs and the picture is left out
  await page.evaluate(() => { redclay.stage.renderer.render = () => { }; redclay.game.hold = false; });
  await (phone ? page.tap('#go') : page.click('#go')); await page.waitForFunction(() => redclay.game.mode === 'race'); step('countdown starts the race');
  if (phone) {
    const cd = await page.context().newCDPSession(page), at = id => page.evaluate(id => { const r = document.getElementById(id).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, id), gas = { ...await at('tg'), id: 1 }, left = { ...await at('tl'), id: 2 }, touch = (type, touchPoints) => cd.send('Input.dispatchTouchEvent', { type, touchPoints });
    await touch('touchStart', [gas]); await page.waitForFunction(() => redclay.car.vf > 4); await touch('touchStart', [gas, left]); await page.waitForFunction(() => redclay.car.steer > .1); step('gas and steering held together'); await touch('touchEnd', []); await page.waitForFunction(() => Math.abs(redclay.car.steer) < .08); await page.tap('#range');
  } else {
    await page.keyboard.down('ArrowUp'); await page.waitForFunction(() => redclay.car.vf > 4); await page.keyboard.down('ArrowLeft'); await page.waitForFunction(() => redclay.car.steer > .1); step('gas and steering held together'); await page.keyboard.up('ArrowLeft'); await page.keyboard.up('ArrowUp'); await page.keyboard.press('l');
  }
  await page.waitForFunction(() => redclay.car.low); assert.equal(await page.innerText('#range'), '4L locked'); step('switches to low range');
  await page.click('#pause'); const a = (await car()).t; await page.waitForTimeout(500); assert.equal((await car()).t, a); step('pause stops the clock'); await page.click('#pgo'); assert.equal((await car()).mode, 'race');
  await page.click('#pause'); await page.click('#pagain'); const r = await car(); assert.equal(r.mode, 'count'); assert.equal(r.t, 0); assert.equal(await page.innerText('#range'), '4H'); step('restart begins again in high range');
  await page.evaluate(() => { redclay.game.auto = true; for (let n = 0; redclay.game.mode !== 'done' && n < 60000; n++) redclay.tick(1 / 120); });
  const e = await car(); assert.equal(e.mode, 'done'); assert.equal(e.splits, 5); await page.waitForSelector('#panel:not([hidden])'); assert.match(await page.innerText('#phead'), /Gold|Silver|Bronze/); step('auto-driver finishes and gets a medal', e.t.toFixed(1) + ' s');
  assert.deepEqual(errors, []);
} catch (e) { await page.screenshot({ path: `${OUT}/failed.png` }).catch(() => { }); console.error(errors.join('\n')); throw e; } finally { await browser.close(); site.close(); }
