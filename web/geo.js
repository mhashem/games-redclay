// A small geometry kit: points, turns and solid shapes as plain numbers. No graphics library, so it also runs in Node.
// Shapes are built once, joined together, and handed to the graphics card by gpu.js.
(function (root) {
  const TAU = Math.PI * 2, HP = Math.PI / 2;
  class Vector3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    copy(v) { return this.set(v.x, v.y, v.z); }
    clone() { return new Vector3(this.x, this.y, this.z); }
    add(v) { return this.addScaledVector(v, 1); }
    sub(v) { return this.addScaledVector(v, -1); }
    addScaledVector(v, k) { this.x += v.x * k; this.y += v.y * k; this.z += v.z * k; return this; }
    multiplyScalar(k) { this.x *= k; this.y *= k; this.z *= k; return this; }
    negate() { return this.multiplyScalar(-1); }
    dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; }
    crossVectors(a, b) { return this.set(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
    cross(v) { return this.crossVectors(this.clone(), v); }
    length() { return Math.hypot(this.x, this.y, this.z); }
    distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); }
    normalize() { return this.multiplyScalar(1 / (this.length() || 1)); }
    lerp(v, t) { this.x += (v.x - this.x) * t; this.y += (v.y - this.y) * t; this.z += (v.z - this.z) * t; return this; }
    applyQuaternion(q) { const { x, y, z } = this, a = 2 * (q.y * z - q.z * y), b = 2 * (q.z * x - q.x * z), c = 2 * (q.x * y - q.y * x); return this.set(x + q.w * a + q.y * c - q.z * b, y + q.w * b + q.z * a - q.x * c, z + q.w * c + q.x * b - q.y * a); }
    toArray(a = [], i = 0) { a[i] = this.x; a[i + 1] = this.y; a[i + 2] = this.z; return a; }
  }
  const V = (x, y, z) => new Vector3(x, y, z);

  class Quaternion {
    constructor(x = 0, y = 0, z = 0, w = 1) { this.x = x; this.y = y; this.z = z; this.w = w; }
    set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; }
    clone() { return new Quaternion(this.x, this.y, this.z, this.w); }
    // Turn about x, then y, then z, in the turned frame
    setFromEuler(e) { const a = Math.cos(e.x / 2), b = Math.cos(e.y / 2), c = Math.cos(e.z / 2), d = Math.sin(e.x / 2), f = Math.sin(e.y / 2), g = Math.sin(e.z / 2); return this.set(d * b * c + a * f * g, a * f * c - d * b * g, a * b * g + d * f * c, a * b * c - d * f * g); }
    setFromUnitVectors(a, b) { let w = a.dot(b) + 1; if (w < 1e-6) return Math.abs(a.x) > Math.abs(a.z) ? this.set(-a.y, a.x, 0, 0) : this.set(0, -a.z, a.y, 0); const c = V().crossVectors(a, b), l = 1 / Math.hypot(c.x, c.y, c.z, w); return this.set(c.x * l, c.y * l, c.z * l, w * l); }
    multiplyQuaternions(a, b) { return this.set(a.x * b.w + a.w * b.x + a.y * b.z - a.z * b.y, a.y * b.w + a.w * b.y + a.z * b.x - a.x * b.z, a.z * b.w + a.w * b.z + a.x * b.y - a.y * b.x, a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z); }
  }
  // Sixteen numbers, columns first: place, turn and size of a thing
  class Matrix4 {
    constructor() { this.e = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; }
    compose(p, q, s) { const { x, y, z, w } = q, e = this.e; e[0] = (1 - 2 * (y * y + z * z)) * s.x; e[1] = 2 * (x * y + z * w) * s.x; e[2] = 2 * (x * z - y * w) * s.x; e[3] = 0; e[4] = 2 * (x * y - z * w) * s.y; e[5] = (1 - 2 * (x * x + z * z)) * s.y; e[6] = 2 * (y * z + x * w) * s.y; e[7] = 0; e[8] = 2 * (x * z + y * w) * s.z; e[9] = 2 * (y * z - x * w) * s.z; e[10] = (1 - 2 * (x * x + y * y)) * s.z; e[11] = 0; e[12] = p.x; e[13] = p.y; e[14] = p.z; e[15] = 1; return this; }
    toArray(a, i) { for (let k = 0; k < 16; k++) a[i + k] = this.e[k]; return a; }
  }
  // Colours are kept as amounts of light, not as screen values
  const lin = v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  class Color {
    constructor(r = 1, g, b) { if (typeof r === 'string') this.set(r); else { this.r = r; this.g = g ?? r; this.b = b ?? r; } }
    set(h) { const n = parseInt(h.slice(1), 16); this.r = lin((n >> 16) / 255); this.g = lin((n >> 8 & 255) / 255); this.b = lin((n & 255) / 255); return this; }
    clone() { return new Color(this.r, this.g, this.b); }
    multiplyScalar(k) { this.r *= k; this.g *= k; this.b *= k; return this; }
  }

  // Triangles with, for each corner, a place p, a direction n, a spot on the picture u, and a colour c
  class Mesh3 {
    constructor(p = [], n = [], i = null, u = []) { this.p = p; this.n = n; this.i = i; this.u = u; this.c = []; }
    get count() { return this.p.length / 3; }
    tint(c) { this.c = c; return this; }
    clone() { const g = new Mesh3(this.p.slice(), this.n.slice(), this.i && this.i.slice(), this.u.slice()); g.c = this.c.slice(); return g; }
    flat() { if (!this.i) return this; const g = new Mesh3(); const pull = (a, k) => { const o = []; if (a.length) for (const j of this.i) for (let q = 0; q < k; q++) o.push(a[j * k + q]); return o; }; g.p = pull(this.p, 3); g.n = pull(this.n, 3); g.u = pull(this.u, 2); g.c = pull(this.c, 3); return g; }
    each(f) { const { p } = this; for (let i = 0; i < p.length; i += 3) { const q = f(p[i], p[i + 1], p[i + 2], i / 3); p[i] = q[0]; p[i + 1] = q[1]; p[i + 2] = q[2]; } return this; }
    translate(x, y, z) { return this.each((a, b, c) => [a + x, b + y, c + z]); }
    turn(q) { const v = V(); for (const a of [this.p, this.n]) for (let i = 0; i < a.length; i += 3) v.set(a[i], a[i + 1], a[i + 2]).applyQuaternion(q).toArray(a, i); return this; }
    rotateX(a) { return this.turn(new Quaternion(Math.sin(a / 2), 0, 0, Math.cos(a / 2))); }
    rotateY(a) { return this.turn(new Quaternion(0, Math.sin(a / 2), 0, Math.cos(a / 2))); }
    rotateZ(a) { return this.turn(new Quaternion(0, 0, Math.sin(a / 2), Math.cos(a / 2))); }
    scale(x, y, z) { this.each((a, b, c) => [a * x, b * y, c * z]); const { n } = this; for (let i = 0; i < n.length; i += 3) { const a = n[i] / x, b = n[i + 1] / y, c = n[i + 2] / z, l = Math.hypot(a, b, c) || 1; n[i] = a / l; n[i + 1] = b / l; n[i + 2] = c / l; } if (x * y * z < 0) this.flip(); return this; }
    flip() { if (this.i) for (let k = 0; k < this.i.length; k += 3) { const t = this.i[k]; this.i[k] = this.i[k + 1]; this.i[k + 1] = t; } else for (const [a, k] of [[this.p, 3], [this.n, 3], [this.u, 2], [this.c, 3]]) for (let j = 0; j + 3 * k <= a.length; j += 3 * k) for (let q = 0; q < k; q++) { const t = a[j + q]; a[j + q] = a[j + k + q]; a[j + k + q] = t; } return this; }
    // Directions from the triangles themselves: shared corners come out smooth
    normals() { const { p } = this, n = new Array(p.length).fill(0), I = this.i || p.map((_, k) => k).slice(0, p.length / 3); for (let k = 0; k < I.length; k += 3) { const [a, b, c] = [I[k] * 3, I[k + 1] * 3, I[k + 2] * 3], ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const e of [a, b, c]) { n[e] += x; n[e + 1] += y; n[e + 2] += z; } } for (let k = 0; k < n.length; k += 3) { const l = Math.hypot(n[k], n[k + 1], n[k + 2]) || 1; n[k] /= l; n[k + 1] /= l; n[k + 2] /= l; } this.n = n; return this; }
    // Smooth across gentle angles, sharp across steep ones
    soft(deg) {
      const g = this.flat(), { p } = g, N = p.length / 3, F = [], map = new Map(), lim = Math.cos(deg / 57.2958), at = i => Math.round(p[i * 3] * 2000) + ',' + Math.round(p[i * 3 + 1] * 2000) + ',' + Math.round(p[i * 3 + 2] * 2000);
      for (let i = 0; i < N; i += 3) { const a = V(...p.slice(i * 3, i * 3 + 3)), b = V(...p.slice(i * 3 + 3, i * 3 + 6)).sub(a), c = V(...p.slice(i * 3 + 6, i * 3 + 9)).sub(a); F.push(b.cross(c)); for (let k = 0; k < 3; k++) { const q = at(i + k); if (!map.has(q)) map.set(q, []); map.get(q).push(i / 3); } }
      const U = F.map(f => f.clone().normalize()); g.n = []; for (let i = 0; i < N; i++) { const t = i / 3 | 0, s = V(); for (const k of map.get(at(i))) if (U[k].dot(U[t]) > lim) s.add(F[k]); s.normalize().toArray(g.n, i * 3); } return g;
    }
  }

  // A sheet from a formula: f(u, v) gives a point, u and v run from 0 to 1
  function sheet(f, nu, nv, flip) { const g = new Mesh3([], [], []); for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { g.p.push(...f(i / nu, j / nv)); g.u.push(i / nu, j / nv); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * (nu + 1) + i, q = [k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1]; g.i.push(...(flip ? q.reverse() : q)); } return g.normals(); }
  // A line of points turned round the y axis. pts: [radius, height]
  function lathe(pts, seg = 24, from = 0, arc = TAU) {
    const g = new Mesh3([], [], []), m = pts.length, N = pts.map((q, k) => { const a = pts[Math.max(0, k - 1)], b = pts[Math.min(m - 1, k + 1)], x = b[1] - a[1], y = -(b[0] - a[0]), l = Math.hypot(x, y) || 1; return [x / l, y / l]; });
    for (let j = 0; j <= seg; j++) { const a = from + arc * j / seg, s = Math.sin(a), c = Math.cos(a); pts.forEach((q, k) => { g.p.push(q[0] * s, q[1], q[0] * c); g.n.push(N[k][0] * s, N[k][1], N[k][0] * c); g.u.push(j / seg, k / (m - 1)); }); }
    for (let j = 0; j < seg; j++) for (let k = 0; k < m - 1; k++) { const a = j * m + k, b = a + m; g.i.push(a, b, a + 1, b, b + 1, a + 1); } return g;
  }
  const disc = (r, y, up, seg, from = 0, arc = TAU) => { const g = new Mesh3([0, y, 0], [0, up, 0], [], [.5, .5]); for (let j = 0; j <= seg; j++) { const a = from + arc * j / seg; g.p.push(r * Math.sin(a), y, r * Math.cos(a)); g.n.push(0, up, 0); g.u.push(.5 + Math.sin(a) / 2, .5 + Math.cos(a) / 2); if (j) up > 0 ? g.i.push(0, j, j + 1) : g.i.push(0, j + 1, j); } return g; };
  function join(list) { const g = new Mesh3(); for (const q of list) { const f = q.flat(); for (const k of ['p', 'n', 'u', 'c']) for (const v of f[k]) g[k].push(v); } return g; }
  function cylinder(r1, r2, h, seg = 18, open, from, arc) { const side = lathe([[r2, -h / 2], [r1, h / 2]], seg, from, arc); if (open) return side; const L = [side]; if (r1) L.push(disc(r1, h / 2, 1, seg, from, arc)); if (r2) L.push(disc(r2, -h / 2, -1, seg, from, arc)); return join(L); }
  function torus(R, r, nr = 8, seg = 24, arc = TAU) { const g = new Mesh3([], [], []); for (let j = 0; j <= nr; j++) for (let i = 0; i <= seg; i++) { const a = i / seg * arc, b = j / nr * TAU, x = Math.cos(a), y = Math.sin(a); g.p.push((R + r * Math.cos(b)) * x, (R + r * Math.cos(b)) * y, r * Math.sin(b)); g.n.push(Math.cos(b) * x, Math.cos(b) * y, Math.sin(b)); g.u.push(i / seg, j / nr); if (i && j) { const w = seg + 1, a = j * w + i - 1, c = (j - 1) * w + i - 1; g.i.push(a, c, a + 1, c, c + 1, a + 1); } } return g; }
  function sphere(r, seg = 16, rows = 12) { const pts = []; for (let k = 0; k <= rows; k++) { const a = -HP + Math.PI * k / rows; pts.push([r * Math.cos(a), r * Math.sin(a)]); } const g = lathe(pts, seg); for (let i = 0; i < g.p.length; i++) g.n[i] = g.p[i] / r; return g; }
  function plane(w, h, nx = 1, ny = 1) { const g = sheet((u, v) => [(u - .5) * w, (v - .5) * h, 0], nx, ny); return g; }
  // A box with rounded edges, so they catch the light like pressed steel
  function box(w, h, d, r = 0) {
    r = Math.min(r, w / 2.01, h / 2.01, d / 2.01); const n = r > .004 ? 5 : 1, g = new Mesh3([], [], []), f = [w / 2, h / 2, d / 2], H = f.map(v => v - r);
    for (const [ax, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) {
      const a = (ax + 1) % 3, b = (ax + 2) % 3, at = g.p.length / 3; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
        const c = [0, 0, 0]; c[ax] = s * f[ax]; const go = (t, k) => t === 0 ? -f[k] : t === n ? f[k] : t === 1 ? -H[k] - r * .3 : t === n - 1 ? H[k] + r * .3 : -f[k] + 2 * f[k] * t / n; c[a] = go(i, a); c[b] = go(j, b);
        if (n > 1) { const q = c.map((v, k) => Math.max(-H[k], Math.min(H[k], v))), o = c.map((v, k) => v - q[k]), l = Math.hypot(...o) || 1; g.p.push(...q.map((v, k) => v + o[k] / l * r)); g.n.push(...o.map(v => v / l)); } else { g.p.push(...c); g.n.push(...[0, 1, 2].map(k => k === ax ? s : 0)); } g.u.push(i / n, j / n);
      }
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = at + j * (n + 1) + i, q = [k, k + 1, k + n + 2, k, k + n + 2, k + n + 1]; g.i.push(...(s > 0 ? q : q.reverse())); }
    } return g;
  }
  // A smooth line through points
  function curve(pts) {
    const P = pts.map(p => V(...p)), n = P.length - 1, get = k => k < 0 ? P[0].clone().multiplyScalar(2).sub(P[1]) : k > n ? P[n].clone().multiplyScalar(2).sub(P[n - 1]) : P[k];
    return t => { const x = Math.min(t * n, n - 1e-9), k = Math.floor(x), u = x - k, a = get(k - 1), b = get(k), c = get(k + 1), d = get(k + 2), K = [a, b, c, d], T = [0]; for (let i = 1; i < 4; i++) T.push(T[i - 1] + Math.max(1e-4, Math.sqrt(K[i].distanceTo(K[i - 1])))); const s = T[1] + u * (T[2] - T[1]), mix = (p, q, t0, t1) => p.clone().multiplyScalar((t1 - s) / (t1 - t0)).addScaledVector(q, (s - t0) / (t1 - t0)), A = mix(a, b, T[0], T[1]), B = mix(b, c, T[1], T[2]), C = mix(c, d, T[2], T[3]); return mix(mix(A, B, T[0], T[2]), mix(B, C, T[1], T[3]), T[1], T[2]); };
  }
  function tube(at, n, r, seg = 8, caps) {
    const g = new Mesh3([], [], []); let side = null; const e = 1e-3, pts = []; for (let k = 0; k <= n; k++) { const t = k / n, p = at(t), d = at(Math.min(1, t + e)).sub(at(Math.max(0, t - e))).normalize(); if (!side) side = V(Math.abs(d.y) < .9 ? 0 : 1, Math.abs(d.y) < .9 ? 1 : 0, 0); side = side.clone().addScaledVector(d, -side.dot(d)).normalize(); const up = V().crossVectors(d, side); pts.push(p); for (let j = 0; j <= seg; j++) { const a = j / seg * TAU, nn = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a)), rr = typeof r === 'function' ? r(t) : r; g.p.push(p.x + nn.x * rr, p.y + nn.y * rr, p.z + nn.z * rr); g.n.push(nn.x, nn.y, nn.z); g.u.push(j / seg, t); if (k && j) { const w = seg + 1, a = k * w + j - 1, b = (k - 1) * w + j - 1; g.i.push(b, b + 1, a + 1, b, a + 1, a); } } }
    if (caps) for (const [k, s] of [[0, 1], [n, -1]]) { const c = g.p.length / 3, d = pts[k].clone().sub(pts[k ? n - 1 : 1]).normalize(), w = seg + 1; g.p.push(...pts[k].toArray()); g.n.push(...d.toArray()); g.u.push(0, 0); for (let j = 0; j <= seg; j++) { const q = (k * w + j) * 3; g.p.push(g.p[q], g.p[q + 1], g.p[q + 2]); g.n.push(...d.toArray()); g.u.push(0, 0); if (j) s > 0 ? g.i.push(c, c + j + 1, c + j) : g.i.push(c, c + j, c + j + 1); } } return g;
  }
  // Cut a closed outline into triangles, one ear at a time
  function ears(P) {
    const area = P.reduce((s, a, k) => { const b = P[(k + 1) % P.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0), L = P.map((_, k) => k); if (area < 0) L.reverse(); const T = [], X = (a, b, c) => (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0]);
    while (L.length > 3) { let cut = -1, best = -1; for (let k = 0; k < L.length; k++) { const a = L[(k + L.length - 1) % L.length], b = L[k], c = L[(k + 1) % L.length], x = X(a, b, c); if (x <= 1e-10) { if (x > -1e-10) { cut = k; break; } continue; } if (L.some(d => d !== a && d !== b && d !== c && X(a, b, d) >= 0 && X(b, c, d) >= 0 && X(c, a, d) >= 0)) continue; const q = x / (1e-9 + Math.hypot(P[c][0] - P[a][0], P[c][1] - P[a][1]) ** 2); if (q > best) { best = q; cut = k; } } if (cut < 0) break; T.push([L[(cut + L.length - 1) % L.length], L[cut], L[(cut + 1) % L.length]]); L.splice(cut, 1); }
    if (L.length === 3) T.push(L); return T;
  }
  // An outline [[a, b]...] pushed out sideways, with rounded rims. Lies in the plane of a and b, thickness along the third axis
  function slab(P, w, bevel = 0, steps = 4) {
    const area = P.reduce((s, a, k) => { const b = P[(k + 1) % P.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0); if (area < 0) P = P.slice().reverse(); const n = P.length, out = P.map((q, k) => { const a = P[(k + n - 1) % n], b = P[(k + 1) % n], u = V(q[0] - a[0], q[1] - a[1], 0).normalize(), v = V(b[0] - q[0], b[1] - q[1], 0).normalize(), d = V(-(u.y + v.y), u.x + v.x, 0).normalize(), k2 = Math.max(.45, d.x * -u.y + d.y * u.x); return [d.x / k2, d.y / k2]; });
    const rings = []; for (let k = 0; k <= steps; k++) { const a = HP * k / steps; rings.push([bevel * (1 - Math.sin(a)), -w / 2 + bevel * (1 - Math.cos(a))]); } const all = bevel ? [...rings, ...rings.slice().reverse().map(([i, z]) => [i, -z])] : [[0, -w / 2], [0, w / 2]], g = new Mesh3([], [], []);
    for (const [ins, z] of all) P.forEach((q, k) => { g.p.push(q[0] + out[k][0] * ins, q[1] + out[k][1] * ins, z); }); for (let r = 0; r < all.length - 1; r++) for (let k = 0; k < n; k++) { const a = r * n + k, b = r * n + (k + 1) % n; g.i.push(a, b, b + n, a, b + n, a + n); } for (const [a, b, c] of ears(P)) { const t = (all.length - 1) * n; g.i.push(c, b, a, t + a, t + b, t + c); } g.u = new Array(g.p.length / 3 * 2).fill(0); return g.normals();
  }
  root.GEO = { Vector3, Quaternion, Matrix4, Color, Mesh3, V, lin, sheet, lathe, cylinder, torus, sphere, plane, box, curve, tube, slab, ears, join, HP, TAU };
})(typeof module === 'object' ? module.exports : window);
