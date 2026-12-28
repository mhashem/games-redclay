// The 4x4 as a machine. Plain numbers in SI units (metres, kilograms, seconds, newtons), no graphics.
//
//  Body      one rigid body, free to pitch, roll, yaw and fall
//  Axles     two solid axles: a beam that moves up/down and tilts, so a wheel lifted by a rock pushes its partner down
//  Springs   coil springs with separate damping for squashing and stretching, and rubber bump stops
//  Tyres     contact patch modelled as bristles: they bend, then slide once the load times grip is used up
//  Drive     engine torque curve > torque converter > 5-speed automatic > transfer case (high/low) > axle diffs (open/locked)
(function (root) {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
  const G = 9.81, SUB = 2;
  const P = {
    mass: 2150, sprung: 1790, Ipitch: 3300, Iyaw: 3700, Iroll: 980,
    L: 1.4, track: 0.86, R: 0.46, cg: 0.10, // half wheelbase, half track, tyre radius, height of the balance point above the model's origin
    axleY: -0.12, axleM: 180, axleI: 74, base: 0.56, // resting axle height, axle weight, its resistance to tilting, half distance between springs
    spring: 28500, bump: 1900, rebound: 3500, up: 0.13, down: 0.19, stop: 150000, sway: [6000, 500],
    tyreK: 200000, tyreC: 1700, wheelI: 5.2, bristle: 125000, bristleC: 2600, relax: 0.42,
    idle: 750, redline: 5000, gears: [3.52, 2.04, 1.4, 1.0, 0.72], reverse: 3.3, final: 3.9, low: 2.57
  };
  const REST = P.sprung * G / 4 / P.spring; // how far a spring is squashed at standstill
  const WHEELS = [[-P.track, -P.L], [P.track, -P.L], [-P.track, P.L], [P.track, P.L]];
  const HULL = [[-.88, -.28, -2.2], [.88, -.28, -2.2], [-.88, -.24, 2.2], [.88, -.24, 2.2], [-.92, -.2, 0], [.92, -.2, 0], [0, -.2, .3], [-.72, 1.42, -.1], [.72, 1.42, -.1], [-.72, 1.42, 1.95], [.72, 1.42, 1.95], [-.85, .6, -2], [.85, .6, -2], [-.86, .6, 2], [.86, .6, 2]].map(p => [p[0], p[1] + .1 - P.cg, p[2]]);
  const torque = rpm => { const x = rpm / 1000; return x < 0.6 ? 120 : x < 1.8 ? lerp(170, 350, (x - 0.6) / 1.2) : x < 3.4 ? 350 + 18 * Math.sin((x - 1.8) / 1.6 * Math.PI) : Math.max(0, 350 - 62 * (x - 3.4) - 14 * (x - 3.4) ** 2); };

  function create(w, s) { const c = { w, events: [], low: false }; place(c, s); return c; }
  function place(c, s) {
    const p = c.w.at(s), y = c.w.ground(p.x, p.z, s) + P.R + 0.12 + P.cg + 0.05, h = p.t / 2;
    Object.assign(c, {
      x: p.x, y, z: p.z, vx: 0, vy: 0, vz: 0, q: [0, Math.sin(h), 0, Math.cos(h)], wx: 0, wy: 0, wz: 0,
      ax: [{ d: 0, v: 0, t: 0, w: 0 }, { d: 0, v: 0, t: 0, w: 0 }],
      wh: [0, 1, 2, 3].map(() => ({ om: 0, spin: 0, zl: 0, zs: 0, load: 0, slip: 0, side: 0, on: false, s })),
      s, lat: 0, dist: 0, steer: 0, gas: 0, stop: 0, throttle: 0, brake: 0, rpm: P.idle, eng: P.idle * Math.PI / 30, gear: 1, shift: 0, dir: 1,
      vf: 0, vl: 0, yaw: p.t, pitch: 0, roll: 0, air: 0, surf: 'road', slip: 0, sink: 0, upright: 1, tipped: 0, wheelsDown: [1, 1, 1, 1], inFord: false, scrape: 0, esc: 0, felt: null
    });
  }
  // Grip and drag of the ground under one tyre
  function surface(w, x, z, lat, water) {
    const off = clamp((Math.abs(lat) - 4.4) / 1.4, 0, 1), wet = w.wetAt(x, z);
    return { mu: water ? 0.62 : lerp(lerp(0.9, 0.6, off), 0.47, wet), roll: lerp(lerp(0.022, 0.075, off), 0.15, water ? 0 : wet), wet: water ? 0 : wet, off };
  }

  function sub(c, inp, dt) {
    const w = c.w, q = c.q, [qx, qy, qz, qw] = q;
    // Body directions in world space: r right, u up, b backwards
    const rx = 1 - 2 * (qy * qy + qz * qz), ry = 2 * (qx * qy + qz * qw), rz = 2 * (qx * qz - qy * qw);
    const ux = 2 * (qx * qy - qz * qw), uy = 1 - 2 * (qx * qx + qz * qz), uz = 2 * (qy * qz + qx * qw);
    const bx = 2 * (qx * qz + qy * qw), by = 2 * (qy * qz - qx * qw), bz = 1 - 2 * (qx * qx + qy * qy);
    let Fx = 0, Fy = 0, Fz = 0, Tx = 0, Ty = 0, Tz = 0; // forces on the body, turning effects about its balance point
    const push = (fx, fy, fz, lx, ly, lz) => { // at a point given in body coordinates
      const px = rx * lx + ux * ly + bx * lz, py = ry * lx + uy * ly + by * lz, pz = rz * lx + uz * ly + bz * lz;
      Fx += fx; Fy += fy; Fz += fz; Tx += py * fz - pz * fy; Ty += pz * fx - px * fz; Tz += px * fy - py * fx;
    };
    const vf = -(c.vx * bx + c.vy * by + c.vz * bz), vl = c.vx * rx + c.vy * ry + c.vz * rz, speed = Math.abs(vf);
    const roll = c.wx * bx + c.wy * by + c.wz * bz;
    const locked = c.low;

    // --- Engine, converter, gearbox ---
    const wh = c.wh, tr = c.low ? P.low : 1, back = c.dir < 0, ratio = (back ? -P.reverse : P.gears[c.gear - 1]) * tr * P.final;
    const shaft = (wh[0].om + wh[1].om + wh[2].om + wh[3].om) / 4 * ratio; // converter output speed
    let gas = back ? c.stop : c.gas; const pedal = back ? c.gas : c.stop;
    if (c.shift > 0) { c.shift -= dt; gas *= 0.25; }
    // Traction control: eases the engine off when tyres spin far faster than the ground passes. Off in low range.
    const over = Math.max(...wh.map(o => o.on ? Math.abs(o.slip) : 0)); c.tc = !c.low && gas > 0 && over > 2.6 ? clamp(1 - (over - 2.6) / 5, 0.3, 1) : 1; gas *= c.tc;
    const rpm = c.eng * 30 / Math.PI, sr = clamp(shaft / Math.max(20, c.eng), -1, 1.6);
    const pump = sr < 1 ? 0.0068 * c.eng * c.eng * (1 - Math.pow(Math.max(0, sr), 5)) : -0.05 * c.eng * (sr - 1) * 30;
    const turbine = sr < 1 ? pump * Math.max(1, 1.95 - 1.12 * Math.max(0, sr)) : Math.max(-140, pump);
    let Te = torque(rpm) * gas * clamp((P.redline + 150 - rpm) / 150, 0, 1) - (12 + rpm * 0.011) * (1 - gas);
    if (rpm < P.idle) Te += (P.idle - rpm) * 1.2;
    c.eng = clamp(c.eng + (Te - pump) / 0.32 * dt, 60, 560); c.rpm = rpm;
    const out = turbine * ratio * 0.9;
    if (!back && c.shift <= 0) {
      const sh = shaft * 30 / Math.PI, up = 2000 + 2500 * gas, dn = c.gear > 1 ? (1150 + 1500 * gas) : 0;
      if (c.gear < 5 && sh > up && over < 3) { c.gear++; c.shift = 0.28; } else if (c.gear > 1 && sh < dn * 0.62 && sh * P.gears[c.gear - 2] / P.gears[c.gear - 1] < up * 0.92) { c.gear--; c.shift = 0.2; }
    }
    // Sharing torque: axles are coupled to each other; left and right only when the diffs are locked
    const drive = [out / 4, out / 4, out / 4, out / 4], couple = (a, b, k, max) => { const t = clamp((a.om - b.om) * k, -max, max); return t; };
    const fr = clamp(((wh[0].om + wh[1].om) - (wh[2].om + wh[3].om)) / 2 * 340, -2600, 2600); drive[0] -= fr / 2; drive[1] -= fr / 2; drive[2] += fr / 2; drive[3] += fr / 2;
    for (const a of [0, 2]) { const t = locked ? couple(wh[a], wh[a + 1], 420, 3200) : couple(wh[a], wh[a + 1], 14, 140); drive[a] -= t; drive[a + 1] += t; }

    // --- Axles, springs, tyres ---
    c.sink = 0; let down = 0, slipMax = 0; const dir = Math.atan2(vl, Math.max(2, speed));
    const load0 = c.gl || [1, 1]; const gl = [0, 0];
    for (let a = 0; a < 2; a++) {
      const A = c.ax[a], lz = a ? P.L : -P.L, sF = [0, 0]; let Fu = 0, Mt = 0, Sr = 0, Sf = 0;
      // Springs push the body up and the axle down
      for (let k = 0; k < 2; k++) {
        const sx = k ? P.base : -P.base, x = A.d + A.t * sx, v = A.v + A.w * sx;
        let f = P.spring * (REST + x) + (v > 0 ? P.bump : P.rebound) * v;
        if (x > P.up) f += P.stop * (x - P.up) + 5000 * Math.max(0, v); if (x < -P.down) f = Math.min(f, 0) + P.stop * 0.6 * (x + P.down) + 3000 * Math.min(0, v); else f = Math.max(0, f);
        sF[k] = clamp(f, -9000, 60000);
      }
      const sway = P.sway[a] * A.t; sF[0] -= sway / (2 * P.base); sF[1] += sway / (2 * P.base);
      const cy = P.axleY - P.cg + A.d;
      for (let k = 0; k < 2; k++) {
        const i = a * 2 + k, o = wh[i], ox = k ? P.track : -P.track, ly = cy + A.t * ox;
        const px = rx * ox + ux * ly + bx * lz, py = ry * ox + uy * ly + by * lz, pz = rz * ox + uz * ly + bz * lz, X = c.x + px, Y = c.y + py, Z = c.z + pz;
        const st = a ? 0 : c.steer, cs = Math.cos(st), sn = Math.sin(st); // steer > 0 turns left
        const fx = -bx * cs - rx * sn, fy = -by * cs - ry * sn, fz = -bz * cs - rz * sn;
        const [ws, wl] = w.coord(X, Z, o.s); o.s = ws; const srf = surface(w, X, Z, wl, c.inFord), sink = 0.05 * srf.wet;
        // Feel the ground along the tread, so the tyre rolls up over a rock instead of jumping onto it
        let pen = 0, sum = 0, tilt = 0; const fl = Math.hypot(fx, fz) || 1;
        for (const e of [-0.34, -0.2, 0, 0.2, 0.34]) { const g = w.ground(X + fx / fl * e, Z + fz / fl * e, ws) - sink, d = g + Math.sqrt(P.R * P.R - e * e) - Y; if (d > 0) { sum += d; tilt += d * -e; pen = Math.max(pen, d); } }
        o.on = pen > 0; c.wheelsDown[i] = o.on ? 1 : 0; let N = 0;
        // Speed of the wheel centre
        const vx = c.vx + c.wy * pz - c.wz * py + ux * (A.v + A.w * ox), vy = c.vy + c.wz * px - c.wx * pz + uy * (A.v + A.w * ox), vz = c.vz + c.wx * py - c.wy * px + uz * (A.v + A.w * ox);
        let Fl = 0, Fs = 0, Ffx = 0, Ffy = 0, Ffz = 0;
        if (o.on) {
          down++; tilt = clamp(tilt / sum / P.R, -0.72, 0.72);
          const side = (w.ground(X + rx * 0.14, Z + rz * 0.14, ws) - w.ground(X - rx * 0.14, Z - rz * 0.14, ws)) / 0.28;
          let nx = fx / fl * tilt - rx * clamp(side, -0.7, 0.7) * 0.8, ny = 1, nz = fz / fl * tilt - rz * clamp(side, -0.7, 0.7) * 0.8; const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
          N = clamp(P.tyreK * pen - P.tyreC * (vx * nx + vy * ny + vz * nz), 0, 45000);
          const dn = fx * nx + fy * ny + fz * nz; let tx = fx - nx * dn, ty = fy - ny * dn, tz = fz - nz * dn; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
          const sx = ty * nz - tz * ny, sy = tz * nx - tx * nz, sz = tx * ny - ty * nx; // to the wheel's right
          const vt = vx * tx + vy * ty + vz * tz, vs = vx * sx + vy * sy + vz * sz, sl = o.om * P.R - vt; o.slip = sl; o.side = vs;
          // Bristles bend with slip and are renewed as the tread rolls through the patch
          const stiff = P.bristle * clamp(N / 5000, 0.15, 1.6), fade = Math.abs(o.om * P.R) / P.relax; o.zl += (sl - o.zl * fade) * dt; o.zs += (-vs - o.zs * fade) * dt;
          Fl = stiff * o.zl + P.bristleC * sl * clamp(N / 5000, 0, 1); Fs = stiff * o.zs - P.bristleC * vs * clamp(N / 5000, 0, 1);
          const slide = Math.hypot(sl, vs), mu = srf.mu * (0.84 + 0.16 * Math.exp(-((slide / 3.5) ** 2))) * (1.06 - 0.06 * N / 5000), lim = mu * N, f = Math.hypot(Fl, Fs);
          if (f > lim) { const k = lim / f; Fl *= k; Fs *= k; o.zl = clamp(o.zl * k, -0.08, 0.08); o.zs = clamp(o.zs * k, -0.08, 0.08); }
          slipMax = Math.max(slipMax, slide); if (srf.wet > c.sink) c.sink = srf.wet;
          Ffx = nx * N + tx * Fl + sx * Fs; Ffy = ny * N + ty * Fl + sy * Fs; Ffz = nz * N + tz * Fl + sz * Fs;
          // Soft ground and water drag at the tyre
          const rr = srf.roll * N * clamp(vt * 2, -1, 1); Ffx -= tx * rr; Ffy -= ty * rr; Ffz -= tz * rr;
        } else { o.zl = o.zs = 0; o.slip = 0; o.side = 0; }
        o.load = N; o.srf = srf;
        // Wheel spin
        o.om += (drive[i] - Fl * P.R - (o.on ? 0 : o.om * 0.4)) / P.wheelI * dt;
        let br = pedal * (a ? 1500 : 2500); if (speed > 3 && o.on && Math.abs(o.om * P.R) < speed * 0.72) br *= 0.12; // anti-lock brakes
        if (inp.hand && a) br = Math.max(br, 3400); if (!inp.throttle && !inp.brake && speed < 0.4) br = Math.max(br, 700);
        const lose = br / P.wheelI * dt; o.om = Math.abs(o.om) <= lose ? 0 : o.om - Math.sign(o.om) * lose; o.spin += o.om * dt;
        // Split the tyre force into what lifts the axle and what shoves the car along
        const up = Ffx * ux + Ffy * uy + Ffz * uz; Fu += up; Mt += up * ox; Sr += Ffx * rx + Ffy * ry + Ffz * rz; Sf += Ffx * bx + Ffy * by + Ffz * bz;
      }
      const sp = sF[0] + sF[1]; gl[a] = sp;
      for (let k = 0; k < 2; k++) push(ux * sF[k], uy * sF[k], uz * sF[k], k ? P.base : -P.base, cy, lz);
      push(rx * Sr, ry * Sr, rz * Sr, 0, cy + 0.1, lz); push(bx * Sf, by * Sf, bz * Sf, 0, cy - 0.24, lz);
      const felt = (c.felt ? c.felt[a] : G * uy); // what the axle's mount feels, so the axle is carried along with the body
      A.v += ((Fu - sp) / P.axleM - felt) * dt; A.w += (Mt - (sF[1] - sF[0]) * P.base + Sr * 0.44 - 60 * A.w) / P.axleI * dt;
      A.d = clamp(A.d + A.v * dt, -0.34, 0.24); A.t = clamp(A.t + A.w * dt, -0.36, 0.36);
      if (Math.abs(A.t) >= 0.36) A.w = 0; if (A.d <= -0.34 || A.d >= 0.24) A.v = 0;
    }

    // --- Bodywork touching the ground ---
    let scrape = 0;
    for (const [lx, ly, lz] of HULL) {
      const px = rx * lx + ux * ly + bx * lz, py = ry * lx + uy * ly + by * lz, pz = rz * lx + uz * ly + bz * lz, X = c.x + px, Z = c.z + pz, pen = w.ground(X, Z, c.s) - (c.y + py);
      if (pen > 0) { const vx = c.vx + c.wy * pz - c.wz * py, vy = c.vy + c.wz * px - c.wx * pz, vz = c.vz + c.wx * py - c.wy * px, N = clamp(90000 * Math.min(pen, 0.4) - 5200 * vy, 0, 70000), v = Math.hypot(vx, vz), f = 0.5 * N / Math.max(0.3, v); push(-vx * f, N, -vz * f, lx, ly, lz); scrape = Math.max(scrape, N * v); }
    }
    c.scrape = Math.max(c.scrape * 0.98, clamp(scrape / 60000, 0, 1));
    // Air and water drag
    const vv = Math.hypot(c.vx, c.vy, c.vz), air = 0.62 * vv + (c.inFord ? 260 * Math.min(vv, 9) : 0); Fx -= c.vx * air; Fz -= c.vz * air; Fy -= c.vy * 0.6 * vv;

    // --- Move the body. Along "up" only the sprung part resists; sideways the axles come along too ---
    const along = Fx * ux + Fy * uy + Fz * uz, k = along * (1 / P.sprung - 1 / P.mass);
    const axx = Fx / P.mass + ux * k, ayy = Fy / P.mass + uy * k, azz = Fz / P.mass + uz * k;
    c.vx += axx * dt; c.vy += (ayy - G) * dt; c.vz += azz * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
    const tr_ = Tx * rx + Ty * ry + Tz * rz, tu = Tx * ux + Ty * uy + Tz * uz, tb = Tx * bx + Ty * by + Tz * bz;
    let wr = c.wx * rx + c.wy * ry + c.wz * rz, wu = c.wx * ux + c.wy * uy + c.wz * uz, wb = roll;
    const ar = (tr_ - (P.Iroll - P.Iyaw) * wu * wb) / P.Ipitch, au = (tu - (P.Ipitch - P.Iroll) * wb * wr) / P.Iyaw, ab = (tb - (P.Iyaw - P.Ipitch) * wr * wu) / P.Iroll;
    wr += ar * dt; wu += au * dt; wb += ab * dt; const dmp = 1 - 0.12 * dt; wr *= dmp; wu *= dmp; wb *= dmp;
    c.wx = rx * wr + ux * wu + bx * wb; c.wy = ry * wr + uy * wu + by * wb; c.wz = rz * wr + uz * wu + bz * wb;
    const acc = axx * ux + ayy * uy + azz * uz; c.felt = [acc + ar * P.L, acc - ar * P.L];
    const h = dt / 2; q[0] += h * (c.wx * qw + c.wy * qz - c.wz * qy); q[1] += h * (c.wy * qw + c.wz * qx - c.wx * qz); q[2] += h * (c.wz * qw + c.wx * qy - c.wy * qx); q[3] -= h * (c.wx * qx + c.wy * qy + c.wz * qz);
    const n = 1 / Math.hypot(...q); q[0] *= n; q[1] *= n; q[2] *= n; q[3] *= n;
    c.gf = -(axx * bx + ayy * by + azz * bz) / G; c.gs = (axx * rx + ayy * ry + azz * rz) / G;
    c.vf = vf; c.vl = vl; c.slip = slipMax; c.down = down; c.upright = uy; c.yaw = Math.atan2(bx, bz); c.pitch = Math.asin(clamp(-by, -1, 1)); c.roll = Math.atan2(ry, uy);
  }

  // input: throttle 0..1, brake 0..1, steer -1..1 (left positive), hand, low (low range + locked diffs)
  function step(c, inp, dt) {
    const w = c.w; if (inp.low != null && inp.low !== c.low && Math.abs(c.vf) < 14) { c.low = inp.low; c.gear = c.low ? Math.min(5, c.gear + 1) : Math.max(1, c.gear - 1); c.events.push({ type: 'shift' }); }
    c.throttle = inp.throttle; c.brake = inp.brake;
    c.gas += clamp(inp.throttle - c.gas, -6 * dt, 3.4 * dt); c.stop += clamp(inp.brake - c.stop, -9 * dt, 5 * dt);
    if (inp.brake > 0 && inp.throttle < 0.1 && c.vf < 0.5) c.dir = -1; else if (inp.throttle > 0 && c.vf > -0.6 || inp.brake < 0.1 && c.vf > 0.5) c.dir = 1;
    // Key or thumb steering: the front wheels go as far as the tyres can use at this speed, plus a natural counter-steer in a slide
    const v = Math.max(3, Math.abs(c.vf)), most = Math.min(0.6, Math.atan(2 * P.L * 0.76 * G / (v * v)) + 0.06), slide = c.vf > 5 ? clamp(Math.atan2(c.vl, c.vf), -0.5, 0.5) : 0;
    // Stability control (high range only): if one side goes light in a corner, it straightens the wheels a little and trims the power
    const lt = c.wh[0].load + c.wh[2].load, rt = c.wh[1].load + c.wh[3].load, tip = !c.low && Math.abs(c.vf) > 8 ? clamp((Math.abs(lt - rt) / Math.max(4000, lt + rt) - 0.72) * 3, 0, 0.75) : 0; c.esc += (tip - c.esc) * Math.min(1, 9 * dt); c.gas = Math.min(c.gas, 1 - c.esc);
    const want = clamp(clamp(inp.steer, -1, 1) * most * (1 - c.esc) - slide * 0.75, -0.6, 0.6), rate = (Math.abs(want) < Math.abs(c.steer) ? 3.2 : 1.9) * dt; c.steer += clamp(want - c.steer, -rate, rate);
    for (let i = 0; i < SUB; i++) sub(c, inp, dt / SUB);
    const loc = w.locate(c.x, c.z, c.s); c.s = loc.s; c.lat = loc.lat; c.dist = loc.dist;
    const ford = w.fords.some(f => Math.abs(c.s - f.s) < 7.5 && Math.abs(c.lat) < 30); if (ford && !c.inFord && Math.abs(c.vf) > 3) c.events.push({ type: 'splash', v: Math.abs(c.vf) }); c.inFord = ford;
    const off = Math.abs(c.lat) > 5; c.surf = ford ? 'water' : c.sink > 0.4 ? 'mud' : off ? 'rough' : 'road';
    if (!c.down) c.air += dt; else { if (c.air > 0.22) c.events.push({ type: 'land', v: c.air }); c.air = 0; }
    c.tipped = c.upright < 0.35 ? c.tipped + dt : 0;
    trees(c);
  }
  // Trunks and boulders beside the road against the car's outline
  function trees(c) {
    const cs = Math.cos(c.yaw), sn = Math.sin(c.yaw);
    for (const e of [-1.5, 0, 1.5]) c.w.trunksNear(c.x + e * sn, c.z + e * cs, t => {
      const dx = t[0] - c.x, dz = t[1] - c.z, lx = dx * cs - dz * sn, lz = dx * sn + dz * cs, px = clamp(lx, -0.95, 0.95), pz = clamp(lz, -2.25, 2.25); let ex = px - lx, ez = pz - lz, d = Math.hypot(ex, ez);
      if (d >= t[2] || d < 1e-4) return; ex /= d; ez /= d; const pen = t[2] - d, nx = ex * cs + ez * sn, nz = -ex * sn + ez * cs, ax = px * cs + pz * sn, az = -px * sn + pz * cs;
      c.x += nx * pen; c.z += nz * pen; const vx = c.vx + c.wy * az, vz = c.vz - c.wy * ax, vn = vx * nx + vz * nz; if (vn >= 0) return;
      const arm = az * nx - ax * nz, j = -1.18 * vn / (1 / P.mass + arm * arm / P.Iyaw), tx = -nz, tz = nx, vt = vx * tx + vz * tz, arm2 = az * tx - ax * tz, jt = clamp(-vt / (1 / P.mass + arm2 * arm2 / P.Iyaw), -0.35 * j, 0.35 * j);
      c.vx += (nx * j + tx * jt) / P.mass; c.vz += (nz * j + tz * jt) / P.mass; c.wy += (arm * j + arm2 * jt) / P.Iyaw; c.wx += nz * j * 0.35 / P.Ipitch; c.wz -= nx * j * 0.35 / P.Ipitch;
      if (vn < -1.2) c.events.push({ type: 'hit', v: -vn });
    });
  }
  // A careful driver, for the tests. skill scales how hard it corners.
  function autopilot(c, skill = 1) {
    const w = c.w, v = Math.max(0, c.vf), p = w.at(c.s + 4.5 + v * 0.5), dx = p.x - c.x, dz = p.z - c.z, sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), f = -dx * sn - dz * cs, r = dx * cs - dz * sn;
    const steer = clamp(Math.atan2(-r, f) * 2.6, -1, 1);
    if (c.apBack > 0) { c.apBack--; return { throttle: 0, brake: 1, steer: -steer, hand: false, low: c.low }; }
    c.apStuck = Math.abs(c.vf) < 0.35 ? (c.apStuck || 0) + 1 : 0; if (c.apStuck > 260) { c.apStuck = 0; c.apBack = 200; }
    let lim = 40, low = false;
    for (let d = 0; d < 80; d += 4) { const k = Math.abs(w.at(c.s + d).k), vc = Math.sqrt(0.62 * G * skill / Math.max(k, 0.003)); lim = Math.min(lim, Math.sqrt(vc * vc + 2 * 4.2 * d)); }
    for (const z of w.zones) { if (c.s < z.s1 && c.s > z.s0 - 70) { const d = Math.max(0, z.s0 - c.s), q = z.v * (z.low ? 1 : Math.sqrt(skill)); lim = Math.min(lim, Math.sqrt(q * q + 2 * 3.6 * d)); if (z.low && c.s > z.s0 - 9 && z.kind !== 'climb') low = true; } }
    return { throttle: clamp((lim - v) * 0.7, 0, 1), brake: clamp((v - lim - 0.6) * 0.5, 0, 1), steer, hand: false, low };
  }
  root.Car = { create, place, step, autopilot, WHEELS, P, R: P.R, REST };
})(typeof module === 'object' ? module.exports : window);
