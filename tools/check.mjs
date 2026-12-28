// Quick checks: every script parses, every file the page asks for exists, the page loads the same library versions as the
// tests, no car maker's name slips in, and the download stays small.
import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
const web = new URL('../web/', import.meta.url), read = f => fs.readFileSync(new URL(f, web), 'utf8'), bad = [];
for (const f of fs.readdirSync(web).filter(f => f.endsWith('.js'))) try { execFileSync(process.execPath, ['--check', new URL(f, web).pathname], { stdio: 'pipe' }); } catch (e) { bad.push(`${f} does not parse: ${e.stderr}`); }
const wants = [...read('index.html').matchAll(/<script src="([^":]+)"/g)].map(m => m[1]).concat([...read('gpu.js').match(/const FILES = \[([^\]]+)\]/)[1].matchAll(/'(\w+)'/g)].map(m => `img/${m[1]}.webp`));
for (const f of wants) if (!fs.existsSync(new URL(f, web))) bad.push(`missing web/${f}`);
for (const f of fs.readdirSync(web).filter(f => /\.(js|html)$/.test(f))) { const m = read(f).match(/\b(toyota|lexus|land ?cruiser|4runner|tacoma|jeep|ford motor)\b/i); if (m) bad.push(`web/${f} names a car maker: ${m[0]}. The trucks carry our own names.`); }
for (const [f, lib] of [['index.html', 'babylonjs'], ['solid.js', 'jolt-physics']]) { const v = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url))).devDependencies[lib]; if (!read(f).includes(`${lib}@${v}/`)) bad.push(`web/${f} must load ${lib} ${v}, the version the tests use`); }
const mb = fs.readdirSync(web, { recursive: true, withFileTypes: true }).filter(d => d.isFile()).reduce((n, d) => n + fs.statSync(`${d.parentPath}/${d.name}`).size, 0) / 1e6;
if (mb > 8) bad.push(`web/ is ${mb.toFixed(1)} MB, the limit is 8`);
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
console.log(`ok: ${wants.length} files present, ${mb.toFixed(1)} MB`);
