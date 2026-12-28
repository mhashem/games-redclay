// The stage: road line, terrain heights, hazards and where every plant stands.
// No Three.js in here, so it also runs in Node for the tests.
(function (root) {
  const DS = 2, HALF = 4.6, CELL = 2, REACH = 84;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  const lerp = (a, b, t) => a + (b - a) * t;

  function rng(seed) {
    return () => {
      seed = seed + 0x6D2B79F5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function hash(x, y) {
    let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0;
    h = Math.imul(h ^ h >>> 13, 1274126177);
    return ((h ^ h >>> 16) >>> 0) / 4294967296;
  }
  function noise(x, y) {
    const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j);
    return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v) * 2 - 1;
  }
  const hills = (x, z) => 11 * noise(x / 150 + 7, z / 150) + 4.5 * noise(x / 58, z / 58 + 31);
  const rough = (x, z) => 1.5 * noise(x / 19, z / 19) + 0.5 * noise(x / 7, z / 7);

  // The obstacle trail, in driving order: kind, middle, half length, calm speed (m/s), gear it wants, name, what to do
  const TRAIL = [
    ['climb', 112, 34, 4.5, '4H', 'Loose climb', 'Four-wheel drive, steady gas'],
    ['ruts', 214, 15, 1.7, '4L', 'Cross-axle holes', 'Low range and locker, a wheel will hang in the air'],
    ['logs', 306, 9, 1.0, '4L', 'Fallen logs', 'One wheel at a time'],
    ['rocks', 396, 15, 1.3, '4L', 'Rock garden', 'Crawl, keep the wheels on top of the rocks'],
    ['bog', 498, 19, 6, '4H', 'Mud bog', 'Keep it moving, no hard gas'],
    ['steps', 598, 14, 0.9, '4L', 'Rock steps', 'Touch the step first, then add gas'],
    ['side', 700, 26, 2.6, '4H', 'Side slope', 'Slow and straight, no sudden steering'],
    ['ford', 800, 12, 2.2, '4L', 'Deep ford', 'Walking pace, make a small wave'],
    ['boulders', 902, 17, 0.9, '4L', 'Boulder field', 'Wheels on top of the low rocks, belly clear'],
    ['ditch', 1004, 9, 1.0, '4L', 'Slanted ditch', 'Cross it at an angle'],
    ['drop', 1106, 40, 1.8, '4L', 'The big drop', 'First gear, let the engine hold you']
  ];
  const UP = { ruts: 5.4, steps: 2.6, boulders: 4.2, ditch: 3.2 };
  function build(course = 'race', seed = 11) {
    const trail = course === 'trail', N = trail ? 640 : 1240; if (trail) seed = 23;
    const R = rng(seed);
    // Road line: the heading swings like a river's meander, so it winds without crossing itself.
    const X = new Float32Array(N), Z = new Float32Array(N), T = new Float32Array(N), K = new Float32Array(N), Y = new Float32Array(N);
    let ph = 0;
    for (let i = 0, x = 0, z = 0; i < N; i++) {
      const s = i * DS;
      const wave = trail ? 225 : 250 + 60 * noise(s / 260, 3.3), amp = trail ? 0.62 : 1.12 + 0.36 * noise(s / 210, 9.1);
      const ease = smooth(30, 130, s) * (1 - smooth(N * DS - 150, N * DS - 70, s));
      ph += DS * 2 * Math.PI / wave;
      T[i] = ease * amp * Math.sin(ph);
      X[i] = x; Z[i] = z;
      x -= Math.sin(T[i]) * DS; z -= Math.cos(T[i]) * DS;
    }
    for (let i = 1; i < N - 1; i++) K[i] = (T[i + 1] - T[i - 1]) / (2 * DS);
    const LEN = (N - 1) * DS, FINISH = LEN - 70, START = 24;

    // Put jumps, streams and mud on the straightest bit near where they are wanted.
    const straight = (s, r) => {
      let best = 0, bv = 9;
      for (let i = Math.round((s - r) / DS); i <= (s + r) / DS; i++) {
        let m = 0; for (let k = -12; k <= 12; k++) m = Math.max(m, Math.abs(K[clamp(i + k, 0, N - 1)]));
        if (m < bv) { bv = m; best = i; }
      }
      return best;
    };
    const obs = trail ? TRAIL.map(([kind, s, half, v, need, name, tip]) => ({ kind, s, half, v, need, low: need === '4L' ? 1 : 0, name, tip })) : [], of = k => obs.filter(o => o.kind === k);
    const jumps = (trail ? [] : [520, 1330, 2060]).map(s => straight(s, 80) * DS);
    // Slow technical bits. Each: middle, half length, speed a careful driver would carry (m/s), low range wanted
    const free = (s, list) => list.every(o => Math.abs(o - s) > 62);
    const spots = []; const taken = [...jumps, 340, 1010, 1540, 2220, 800, 1720];
    if (!trail) for (const [kind, want, half, v, low] of [['ruts', 640, 15, 6.5, 1], ['climb', 1170, 34, 13, 1], ['rocks', 905, 13, 3.6, 1], ['ruts', 1640, 15, 6.5, 1], ['rocks', 1900, 15, 3.6, 1]]) {
      let best = null, bv = 9; for (let q = want - 95; q <= want + 95; q += 4) if (free(q, taken)) { const i = q / DS | 0; let m = Math.abs(q - want) * 1e-4; for (let k = -10; k <= 10; k++) m = Math.max(m, Math.abs(K[i + k])); if (m < bv) { bv = m; best = q; } }
      if (best != null) { spots.push({ kind, s: best, half, v, low }); taken.push(best); }
    }
    const climbs = spots.filter(o => o.kind === 'climb'), rutsAt = spots.filter(o => o.kind === 'ruts'), rockAt = spots.filter(o => o.kind === 'rocks');
    if (trail) spots.push(...obs.filter(o => o.kind !== 'ford' && o.kind !== 'bog')); if (trail) { rutsAt.push(...of('ruts')); rockAt.push(...of('rocks')); }
    const mud = trail ? of('bog').map(o => ({ s: o.s, len: 21, deep: 1 })) : [340, 1010, 1540, 2220].map(s => ({ s, len: 15 }));
    for (let i = 0; i < N; i++) {
      let h = 0, w = 0;
      for (let k = -8; k <= 8; k++) { const j = clamp(i + k, 0, N - 1), g = 9 - Math.abs(k); h += g * hills(X[j], Z[j]); w += g; }
      Y[i] = h / w + 0;
      for (const j of jumps) {
        const d = i * DS - j;
        Y[i] += d < 0 ? 1.0 * smooth(-16, 0, d) : 1.0 * (1 - smooth(0, 10, d));
      }
      for (const c of climbs) { const d = i * DS - c.s; Y[i] += 7.5 * smooth(-38, -4, d) * (1 - smooth(4, 38, d)); }
      for (const c of of('climb')) { const d = i * DS - c.s; Y[i] += 8.4 * smooth(-32, 2, d) * (1 - smooth(14, 72, d)); }
      // Holes, steps, boulders and the ditch sit on a slope, where a truck cannot just roll through
      for (const o of obs) if (UP[o.kind]) { const d = i * DS - o.s; Y[i] += UP[o.kind] * smooth(-o.half - 6, o.half + 3, d) * (1 - smooth(o.half + 8, o.half + 42, d)); }
      for (const c of of('drop')) { const d = i * DS - c.s; Y[i] += 8.6 * smooth(-44, -6, d) * (1 - smooth(0, 34, d)); }
    }
    const fords = [];
    for (const want of trail ? [800] : [800, 1720]) {
      let pick = trail ? want / DS : null;
      for (let off = 0; off < 130 && !pick; off += 4) for (const sg of [1, -1]) {
        const i = Math.round((want + off * sg) / DS), rx = Math.cos(T[i]), rz = -Math.sin(T[i]);
        let ok = Math.abs(K[i]) < 0.02 && taken.every(j => Math.abs(j - i * DS) > 50 || j === want);
        for (let k = 0; ok && k < N; k++) if (Math.abs(k - i) > 18) {
          const dx = X[k] - X[i], dz = Z[k] - Z[i];
          if (Math.abs(dx * rx + dz * rz) < 80 && Math.abs(dx * rz - dz * rx) < 20) ok = false;
        }
        if (ok) { pick = i; break; }
      }
      if (pick) fords.push({ s: pick * DS, x: X[pick], z: Z[pick], t: T[pick], level: Y[pick] - (trail ? 0.35 : 0.55), depth: trail ? 0.62 : 0.42 });
    }

    // Height grid. The mesh is drawn from the same numbers the wheels stand on.
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < N; i++) { x0 = Math.min(x0, X[i]); x1 = Math.max(x1, X[i]); z0 = Math.min(z0, Z[i]); z1 = Math.max(z1, Z[i]); }
    x0 = Math.floor(x0 - 100); z0 = Math.floor(z0 - 100);
    const W = Math.ceil((x1 + 100 - x0) / CELL) + 1, D = Math.ceil((z1 + 100 - z0) / CELL) + 1;
    const near = new Float32Array(W * D).fill(1e9), who = new Int16Array(W * D).fill(-1);
    const r = Math.ceil(REACH / CELL);
    for (let i = 0; i < N; i++) {
      const ci = Math.round((X[i] - x0) / CELL), cj = Math.round((Z[i] - z0) / CELL);
      for (let b = Math.max(0, cj - r); b <= Math.min(D - 1, cj + r); b++) for (let a = Math.max(0, ci - r); a <= Math.min(W - 1, ci + r); a++) {
        const dx = x0 + a * CELL - X[i], dz = z0 + b * CELL - Z[i], d = dx * dx + dz * dz, q = b * W + a;
        if (d < near[q]) { near[q] = d; who[q] = i; }
      }
    }
    const H = new Float32Array(W * D), LAT = new Float32Array(W * D), S = new Float32Array(W * D), WET = new Float32Array(W * D);
    for (let b = 0; b < D; b++) for (let a = 0; a < W; a++) {
      const q = b * W + a, x = x0 + a * CELL, z = z0 + b * CELL, i = who[q];
      let h = hills(x, z), lat = 99, s = 0, wet = 0;
      if (i >= 0) {
        const c = Math.cos(T[i]), n = Math.sin(T[i]), dx = x - X[i], dz = z - Z[i];
        const along = clamp(-dx * n - dz * c, -DS, DS);
        lat = dx * c - dz * n; s = i * DS + along;
        const f = clamp(i + along / DS, 0, N - 1.001), k = Math.floor(f), y = lerp(Y[k], Y[k + 1], f - k), u = Math.abs(lat);
        const lean = trail ? of('side').reduce((t, o) => t + 0.40 * smooth(o.half, o.half - 9, Math.abs(s - o.s)), 0) : 0;
        const bank = smooth(6, 13, u) * (1.1 + 1.3 * noise(s / 45, lat > 0 ? 40 : 80));
        h = lerp(y + lean * clamp(lat, -9, 9) - 0.12 * smooth(3.6, 5.6, u) * (1 - smooth(5.6, 8, u)), h + bank + rough(x, z), smooth(5.5, 22, u));
        for (const m of mud) wet = Math.max(wet, (1 - smooth(m.len * 0.6, m.len, Math.abs(s - m.s))) * (1 - smooth(3.2, 5.2, u)));
      }
      for (const f of fords) {
        const dx = x - f.x, dz = z - f.z, u = dx * Math.cos(f.t) - dz * Math.sin(f.t), d = Math.abs(-dx * Math.sin(f.t) - dz * Math.cos(f.t));
        if (Math.abs(u) < 82) {
          const g = (1 - smooth(4, 13, d)) * (1 - smooth(66, 82, Math.abs(u)));
          h = lerp(h, f.level - f.depth - 0.35 * smooth(5, 10, Math.abs(u)), g); wet = Math.max(wet, g * 0.8);
        }
      }
      H[q] = h; LAT[q] = lat; S[q] = s; WET[q] = wet;
    }
    const cell = (arr, x, z) => {
      const u = clamp((x - x0) / CELL, 0, W - 1.001), v = clamp((z - z0) / CELL, 0, D - 1.001);
      const a = Math.floor(u), b = Math.floor(v), f = u - a, g = v - b, q = b * W + a;
      return f + g <= 1 ? arr[q] + (arr[q + 1] - arr[q]) * f + (arr[q + W] - arr[q]) * g
        : arr[q + W + 1] + (arr[q + W] - arr[q + W + 1]) * (1 - f) + (arr[q + 1] - arr[q + W + 1]) * (1 - g);
    };
    const height = (x, z) => cell(H, x, z);
    const wetAt = (x, z) => cell(WET, x, z);
    const clear = (x, z) => { const a = Math.round((x - x0) / CELL), b = Math.round((z - z0) / CELL); return a < 0 || b < 0 || a >= W || b >= D ? 99 : Math.abs(LAT[b * W + a]); };

    const at = s => {
      const f = clamp(s / DS, 0, N - 1.001), i = Math.floor(f), t = f - i;
      return { x: lerp(X[i], X[i + 1], t), z: lerp(Z[i], Z[i + 1], t), t: lerp(T[i], T[i + 1], t), k: lerp(K[i], K[i + 1], t) };
    };
    // Where (x,z) sits along the road, looking only near the last known spot, so no shortcuts count.
    const locate = (x, z, s) => {
      let best = 0, bd = 1e9; const c = Math.round(s / DS);
      for (let i = Math.max(0, c - 14); i <= Math.min(N - 1, c + 14); i++) { const d = (x - X[i]) ** 2 + (z - Z[i]) ** 2; if (d < bd) { bd = d; best = i; } }
      const c1 = Math.cos(T[best]), n = Math.sin(T[best]), dx = x - X[best], dz = z - Z[best];
      return { s: best * DS + clamp(-dx * n - dz * c1, -DS, DS), lat: dx * c1 - dz * n, dist: Math.sqrt(bd) };
    };

    // Road coordinates of a point, starting from a nearby guess
    const coord = (x, z, s) => {
      let lat = 0;
      for (let n = 0; n < 3; n++) { const p = at(s), c = Math.cos(p.t), q = Math.sin(p.t), dx = x - p.x, dz = z - p.z; lat = dx * c - dz * q; const e = (-dx * q - dz * c) / Math.max(0.35, 1 + p.k * lat); s = clamp(s + e, 0, LEN); if (Math.abs(e) < 0.002) break; }
      return [s, lat];
    };
    // Rocks bedded in the road. Shape comes from the scanned rocks' own height maps.
    const RK = root.ROCKS || (typeof require === 'function' ? require('./rocks.js').ROCKS : null), RN = RK ? RK.n : 0;
    const stones = [], walls = [], STEPS = [[-8, 0.32], [-1.5, 0.40], [5, 0.46]], logs = [];
    for (const o of of('logs')) for (const [q, r0] of [[-6, 0.13], [-1.2, 0.17], [4.2, 0.185]]) { const p = at(o.s + q); logs.push({ s: o.s + q, r: r0, x: p.x, z: p.z, t: p.t }); }
    for (const g of rockAt) {
      if (!RK) break;
      for (let q = -g.half; q < g.half; q += 1.15) for (let a = -3.4; a <= 3.4; a += 1.5) {
        if (R() < 0.2) continue; const s = g.s + q + (R() - 0.5) * 0.7, lat = a + (R() - 0.5) * 0.8, p = at(s), kind = R() * RK.maps.length | 0;
        const big = 0.62 + 0.55 * R() ** 1.5, x = p.x + Math.cos(p.t) * lat, z = p.z - Math.sin(p.t) * lat;
        stones.push({ s, lat, x, z, kind, r: big, h: Math.min(0.36, big * (0.3 + 0.12 * R())), turn: R() * 6.283, road: true });
      }
    }
    for (let i = 0; i < 260; i++) { const s = 60 + R() * (LEN - 160), lat = (R() < 0.5 ? -1 : 1) * (2.9 + 2.2 * R()), p = at(s); if (fords.some(f => Math.abs(f.s - s) < 4)) continue; const r0 = 0.1 + 0.2 * R() * R(); stones.push({ s, lat, x: p.x + Math.cos(p.t) * lat, z: p.z - Math.sin(p.t) * lat, kind: R() * (RK ? RK.maps.length : 1) | 0, r: r0, h: r0 * 0.5, turn: R() * 6.283, road: true }); }
    if (trail) {
      const rock = (s, lat, r, h, turn = R() * 6.283) => { const p = at(s); stones.push({ s, lat, x: p.x + Math.cos(p.t) * lat, z: p.z - Math.sin(p.t) * lat, kind: R() * RK.maps.length | 0, r, h, turn, road: true }); };
      for (const o of of('rocks')) for (let i = 0; i < 26; i++) rock(o.s + (R() * 2 - 1) * o.half, (R() * 2 - 1) * 3.6, 0.8 + 0.45 * R(), 0.28 + 0.13 * R());
      // Boulders: rows of big rocks with a gap that moves from side to side, and medium rocks in the gap
      for (const o of of('boulders')) for (let row = 0; row < 6; row++) { const s = o.s - o.half + 3 + row * 5.6, gap = row % 2 ? 0.5 : -0.5; for (const a of [-5.2, -3.6, 3.6, 5.2]) rock(s + (R() - 0.5), a + gap * 0.7 + (R() - 0.5) * 0.4, 1.25 + 0.4 * R(), 0.75 + 0.3 * R()); for (const a of [-0.95, 0.95]) rock(s + (a > 0 ? 1.5 : -0.4), gap + a, 0.72 + 0.14 * R(), 0.28 + 0.07 * R()); rock(s + 2.9, gap * 0.2 + (R() - 0.5), 0.8, 0.11); }
      for (const o of of('steps')) for (const [q] of STEPS) for (let a = -4.6; a < 4.8; a += 1.05) rock(o.s + q + 0.35 + (R() - 0.5) * 0.3, a + (R() - 0.5) * 0.4, 0.75 + 0.2 * R(), 0.05 + 0.06 * R());
      for (const f of fords) for (let i = 0; i < 22; i++) rock(f.s + (R() * 2 - 1) * 9, (R() * 2 - 1) * 4.4, 0.6 + 0.4 * R(), 0.16 + 0.12 * R());
      // Boulders on the shoulders keep you on the obstacle
      for (const o of obs) if (o.kind !== 'climb' && o.kind !== 'drop' && o.kind !== 'side') for (let q = -o.half; q <= o.half; q += 2.6) for (const e of [-1, 1]) if (R() < 0.85) { const p = at(o.s + q), lat = e * (6.7 + R() * 0.8); walls.push([p.x + Math.cos(p.t) * lat, p.z - Math.sin(p.t) * lat, 0.95 + 0.5 * R()]); }
    }
    const stoneCells = new Map(); for (const o of stones) { const k = Math.floor(o.x / 2) + ',' + Math.floor(o.z / 2); if (!stoneCells.has(k)) stoneCells.set(k, []); stoneCells.get(k).push(o); }
    const stoneAt = (x, z) => {
      let best = 0; const a = Math.floor(x / 2), b = Math.floor(z / 2);
      for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) { const l = stoneCells.get(i + ',' + j); if (l) for (const o of l) {
        const dx = x - o.x, dz = z - o.z; if (dx * dx + dz * dz > o.r * o.r) continue; const c = Math.cos(o.turn), n = Math.sin(o.turn), u = ((dx * c - dz * n) / o.r * 0.5 + 0.5) * (RN - 1), v = ((dx * n + dz * c) / o.r * 0.5 + 0.5) * (RN - 1), i0 = u | 0, j0 = v | 0, m = RK.maps[o.kind], f = u - i0, g = v - j0;
        const q = (y, x) => m[Math.min(RN - 1, y) * RN + Math.min(RN - 1, x)]; best = Math.max(best, lerp(lerp(q(j0, i0), q(j0, i0 + 1), f), lerp(q(j0 + 1, i0), q(j0 + 1, i0 + 1), f), g) * o.h);
      } }
      return best;
    };
    // Shape finer than the terrain grid: wheel ruts, washboard, lumps, cross-axle holes. Zero past the road's edge.
    // Prints: the road remembers how far each spot has been pushed down. Rows along the road, columns across it.
    const PA = 0.15, PB = 0.12, PW = 5.7, PC = Math.ceil(2 * PW / PB) + 1, PR = Math.ceil(LEN / PA) + 1, prints = new Float32Array(PC * PR); let touched = [1e9, -1e9], used = false;
    const print = (s, lat) => { if (!used) return 0; const u = (lat + PW) / PB, v = s / PA, a = u | 0, b = v | 0; if (u < 0 || v < 0 || a >= PC - 1 || b >= PR - 1) return 0; const f = u - a, g = v - b, q = b * PC + a; return (prints[q] * (1 - f) + prints[q + 1] * f) * (1 - g) + (prints[q + PC] * (1 - f) + prints[q + PC + 1] * f) * g; };
    // Push the ground under a tyre towards a depth. What is squeezed out stands up as a low wall on both sides.
    const press = (s, lat, half, depth, k) => { const b0 = Math.max(0, Math.round((s - 0.16) / PA)), b1 = Math.min(PR - 1, Math.round((s + 0.16) / PA)), a0 = Math.max(0, Math.ceil((lat - half - 0.2 + PW) / PB)), a1 = Math.min(PC - 1, Math.floor((lat + half + 0.2 + PW) / PB)); let any = false;
      for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { const q = b * PC + a, d = Math.abs(a * PB - PW - lat), old = prints[q]; if (d < half + 0.03) { if (depth > old) { prints[q] += (depth - old) * k; any = true; } } else if (depth > 0.03) { const lip = -0.22 * depth; if (lip < old && old <= 0) { prints[q] += (lip - old) * k * 0.6; any = true; } } }
      if (any) { used = true; touched[0] = Math.min(touched[0], b0 * PA); touched[1] = Math.max(touched[1], b1 * PA); } };
    const fresh = () => { const t = touched; touched = [1e9, -1e9]; return t[1] < t[0] ? null : t; };
    const heal = () => { if (used) { prints.fill(0); used = false; touched = [1e9, -1e9]; } };
    const wander = s => 0.55 * noise(s / 38, 71);
    const micro = (s, lat, bare) => {
      const u = Math.abs(lat); if (u > 5.7) return 0; const edge = 1 - smooth(trail ? 4.9 : 4.4, 5.7, u), l = lat - wander(s);
      let wet = 0, tech = 0; for (const m of mud) wet = Math.max(wet, 1 - smooth(m.len * 0.6, m.len, Math.abs(s - m.s)));
      const g = (c, w) => Math.exp(-(((l - c) / w) ** 2)); let deep = 0; for (const m of mud) if (m.deep) deep = wet;
      const rut = g(-0.82, 0.27) + g(0.82, 0.27);
      let h = -(0.055 + 0.03 * noise(s / 9, 3) + 0.17 * wet + 0.05 * deep) * rut + (0.02 + 0.09 * wet) * (g(-1.45, 0.25) + g(1.45, 0.25) + 0.7 * g(0, 0.35));
      h += 0.045 * noise(s / 1.7, lat / 1.5) + 0.022 * noise(s / 0.62, lat / 0.62 + 40) + 0.11 * noise(s / 6.5, lat / 5 + 9);
      h += 0.022 * Math.sin(s * 8.4 + 0.7 * noise(s / 3, 1)) * smooth(0.35, 0.7, noise(s / 40, 17)); // washboard
      if (trail) h = features(s, l, lat, h, bare); else for (const t of rutsAt) { const a = Math.abs(s - t.s); if (a < t.half) { tech = 1 - smooth(t.half - 4, t.half, a); const w = Math.sin((s - t.s) * 1.95), lft = Math.exp(-(((l + 0.95) / 0.75) ** 2)), rgt = Math.exp(-(((l - 0.95) / 0.75) ** 2)); h += tech * 0.34 * (w * lft - w * rgt) - 0.08 * tech; } }
      return h * edge * smooth(4, 30, s) - print(s, lat) * edge;
    };
    // Shapes of the trail's obstacles
    function features(s, l, lat, h, bare) {
      for (const o of obs) {
        const d = s - o.s, a = Math.abs(d); if (a > o.half + 12) continue; const inn = 1 - smooth(o.half - 4, o.half, a);
        if (o.kind === 'ruts') { const w = Math.sin(d * 0.94), L = Math.exp(-(((l + 0.9) / 0.72) ** 2)), Rr = Math.exp(-(((l - 0.9) / 0.72) ** 2)); h += inn * (0.45 * (w * L - w * Rr) - 0.16); }
        else if (o.kind === 'steps') { let up = 0; for (const [q, k] of STEPS) up += k * smooth(q - 0.16, q + 0.16, d + 0.25 * noise(lat / 1.3, q + 60)); h += up * (1 - smooth(8, 24, d)); }
        else if (o.kind === 'ditch') { const c = d + 0.62 * l; h -= 0.55 * Math.exp(-((c / 1.05) ** 2)) * inn; h += 0.05 * (Math.exp(-(((c - 2) / 0.9) ** 2)) + Math.exp(-(((c + 2) / 0.9) ** 2))) * inn; }
        else if (o.kind === 'climb' || o.kind === 'drop') h += inn * (0.05 * noise(s / 0.9, lat / 0.9 + 12) + 0.09 * noise(s / 2.6, lat / 1.9 + 5));
        else if (o.kind === 'bog') h -= 0.10 * inn;
      }
      if (!bare) for (const o of logs) { const d = Math.abs(s - o.s); if (d < o.r * 1.6) h = Math.max(h, d < o.r * 0.92 ? o.r * 0.75 + Math.sqrt(o.r * o.r - d * d) : h); }
      return h;
    }
    // The surface the tyres really touch
    const ground = (x, z, hint) => {
      const h = cell(H, x, z); if (hint == null) return h; const [s, lat] = coord(x, z, hint); if (Math.abs(lat) > 5.75) return h;
      return h + micro(s, lat) + stoneAt(x, z);
    };
    const rocky = s => { let k = 0; for (const o of obs) if (o.kind === 'steps') { for (const [q] of STEPS) k = Math.max(k, smooth(-1.1, -0.5, s - o.s - q) * (1 - smooth(1.6, 3.4, s - o.s - q))); } else if (o.kind === 'boulders' || o.kind === 'rocks') k = Math.max(k, 0.35 * (1 - smooth(o.half - 4, o.half, Math.abs(s - o.s)))); return k; };
    // How loose the ground is: 1 is packed clay
    const grip = s => { let g = 1; for (const o of obs) if (o.kind === 'climb' || o.kind === 'drop') g = Math.min(g, lerp(1, 0.76, 1 - smooth(o.half - 6, o.half, Math.abs(s - o.s)))); return g; };
    const zones = trail ? obs.map(o => ({ s0: o.s - o.half, s1: o.s + o.half + 2, v: o.v, low: o.low, kind: o.kind })) : spots.map(o => ({ s0: o.s - o.half - 3, s1: o.s + o.half + 2, v: o.v, low: o.low, kind: o.kind })).concat(mud.map(m => ({ s0: m.s - m.len, s1: m.s + m.len, v: 14, low: 0, kind: 'mud' })), fords.map(f => ({ s0: f.s - 8, s1: f.s + 6, v: 8.5, low: 0, kind: 'water' })), jumps.map(j => ({ s0: j - 18, s1: j + 2, v: 14.5, low: 0, kind: 'jump' })));

    // Co-driver notes
    const LABEL = { ruts: 'Cross-axle ruts', rocks: 'Rock garden', climb: 'Steep climb' };
    const notes = [];
    for (let i = 20, open = null; i < N - 30; i++) {
      const k = K[i], a = Math.abs(k), sg = Math.sign(k);
      if (a > 1 / 85) { if (!open || open.dir !== sg) { open = { s: i * DS, dir: sg, k: 0, kind: 'bend' }; notes.push(open); } open.k = Math.max(open.k, a); open.end = i * DS; if (open.k === a) open.apex = i * DS; }
      else open = null;
    }
    for (const n of notes) { const rad = 1 / n.k; n.grade = rad < 34 ? 'Hard' : rad < 52 ? 'Medium' : 'Easy'; n.text = n.grade + (n.dir > 0 ? ' left' : ' right'); }
    spots.forEach(o => notes.push({ s: o.s - o.half, end: o.s + o.half, kind: o.kind, low: o.low, text: o.name || LABEL[o.kind], tip: o.tip, need: o.need }));
    jumps.forEach(s => notes.push({ s: s - 14, end: s + 4, kind: 'jump', text: 'Jump' }));
    fords.forEach(f => notes.push({ s: f.s - 9, end: f.s + 9, kind: 'water', text: trail ? 'Deep ford' : 'Stream', ...(trail ? { tip: of('ford')[0].tip, need: '4L', low: 1 } : {}) }));
    mud.forEach(m => notes.push({ s: m.s - m.len, end: m.s + m.len, kind: 'mud', text: trail ? 'Mud bog' : 'Mud', ...(trail ? { tip: of('bog')[0].tip, need: '4H' } : {}) }));
    notes.sort((a, b) => a.s - b.s);
    const gates = trail ? [FINISH] : [1, 2, 3, 4].map(i => START + (FINISH - START) * i / 5).concat(FINISH);

    // Plants: [kind, x, z, scale, turn, tint]
    const plants = [], trunks = new Map();
    const inStream = (x, z, m) => fords.some(f => { const dx = x - f.x, dz = z - f.z; return Math.abs(-dx * Math.sin(f.t) - dz * Math.cos(f.t)) < m && Math.abs(dx * Math.cos(f.t) - dz * Math.sin(f.t)) < 80; });
    const sow = (kind, perM, min, max, pow, s0, s1, rad = 0) => {
      const n = Math.round(perM * LEN);
      for (let i = 0; i < n; i++) {
        const p = at(R() * LEN), lat = (R() < 0.5 ? -1 : 1) * (min + (max - min) * R() ** pow), x = p.x + Math.cos(p.t) * lat, z = p.z - Math.sin(p.t) * lat;
        const sc = s0 + (s1 - s0) * R(), turn = R() * 6.283, tint = R();
        if (clear(x, z) < min - 0.8 || inStream(x, z, kind === 'rock' ? 3 : 8)) continue;
        plants.push([kind, x, z, sc, turn, tint]);
        if (rad) { const key = Math.floor(x / 8) + ',' + Math.floor(z / 8); if (!trunks.has(key)) trunks.set(key, []); trunks.get(key).push([x, z, rad * sc]); }
      }
    };
    sow('giant', 0.24, 11.5, 62, 1.3, 0.8, 1.3, 0.85);
    sow('tree', 0.42, 9.5, 58, 1.2, 0.75, 1.3, 0.34);
    sow('broad', 0.42, 9, 58, 1.2, 0.7, 1.25, 0.3);
    sow('palm', 0.26, 8.4, 40, 1.5, 0.75, 1.3, 0.26);
    sow('banana', 0.4, 7.8, 30, 1.6, 0.8, 1.4);
    sow('bush', 1.7, 8.4, 60, 1.3, 0.8, 2);
    sow('sapling', 1.2, 7.6, 40, 1.5, 0.7, 1.7);
    sow('anth', 1.3, 6.5, 24, 1.7, 0.7, 1.5);
    sow('cala', 0.8, 6.3, 20, 1.7, 0.8, 1.5);
    sow('fern', 2.6, 6.0, 26, 1.7, 0.7, 1.6);
    sow('grass', 5, 5.1, 18, 1.9, 0.7, 1.5);
    sow('rock', 0.16, 6.6, 26, 1.7, 0.45, 1.4, 0.8);
    for (const [x, z, sc] of walls) { plants.push(['rock', x, z, sc, R() * 6.283, R()]); const key = Math.floor(x / 8) + ',' + Math.floor(z / 8); if (!trunks.has(key)) trunks.set(key, []); trunks.get(key).push([x, z, 0.8 * sc]); }
    // Both ends of the road close in with jungle, so nobody sees where the ground stops
    for (const [s0, dir] of [[2, 1], [LEN - 2, -1]]) { const p = at(s0); for (let i = 0; i < 90; i++) { const back = (3 + 30 * R()) * dir, lat = (R() * 2 - 1) * 36, x = p.x + Math.cos(p.t) * lat + Math.sin(p.t) * back, z = p.z - Math.sin(p.t) * lat + Math.cos(p.t) * back, kind = ['bush', 'bush', 'broad', 'tree', 'banana', 'sapling', 'bush', 'palm', 'giant'][i % 9], sc = kind === 'bush' ? 1.6 + R() : 0.9 + 0.4 * R(); if (clear(x, z) < 6 && Math.abs(back) < 6) continue; plants.push([kind, x, z, sc, R() * 6.283, R()]); } }
    const trunksNear = (x, z, fn) => { const a = Math.floor(x / 8), b = Math.floor(z / 8); for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) { const l = trunks.get(i + ',' + j); if (l) for (const t of l) fn(t); } };

    // The wheel tracks a good driver would take: in the boulder field the pairs of low rocks step left and right, and the truck goes over their tops
    const line = s => { const o = obs.find(o => o.kind === 'boulders'); if (!o || Math.abs(s - o.s) > o.half + 3) return 0; const r = (s - o.s + o.half - 3.3) / 5.6; return -0.5 * Math.cos(Math.PI * clamp(r, -0.5, 5.5)); };
    return { line, print, press, fresh, heal, stoneAt, course, obs, logs, grip, rocky, DS, N, HALF, CELL, W, D, x0, z0, X, Z, T, K, Y, H, LAT, S, WET, LEN, START, FINISH, jumps, mud, fords, notes, gates, plants, trunksNear, stones, spots, zones, coord, micro, ground, height, wetAt, at, locate, clear };
  }
  root.World = { build, rng, noise, clamp, smooth, lerp };
})(typeof module === 'object' ? module.exports : window);
