// The 4x4 as a machine. Plain numbers in SI units (metres, kilograms, seconds, newtons), no graphics.
//
//  Body      one rigid body, free to pitch, roll, yaw and fall
//  Axles     two solid axles: a beam that moves up/down and tilts, so a wheel lifted by a rock pushes its partner down
//  Springs   coil springs with separate damping for squashing and stretching, and rubber bump stops
//  Tyres     contact patch modelled as bristles: they bend, then slide once the load times grip is used up
//  Drive     engine and turbo > torque converter > automatic or driver-shifted gearbox > transfer case (2H/4H/4L) > axle diffs
//  The numbers of each truck are in vehicles.js. A front axle marked "ifs" has independent wheels: same maths, but
//  with the weight of each wheel on its own side, so moving one leaves the other alone.
(function (root) {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
  const G = 9.81, SUB = 2, V = root.Vehicles || require('./vehicles.js').Vehicles;

  function create(w, s, sp = V.clay) { const c = { w, sp, events: [], mode: '4H', low: false, lock: false, swayOff: false, man: false, wear: false, health: [1, 1], broken: [false, false], work: [[0, 0], [0, 0]], bodyHits: 0 }; place(c, s); return c; }
  function place(c, s) {
    const P = c.sp, p = c.w.at(s), y = c.w.ground(p.x, p.z, s) + P.R + 0.12 + P.cg + 0.05, h = p.t / 2;
    Object.assign(c, {
      x: p.x, y, z: p.z, vx: 0, vy: 0, vz: 0, q: [0, Math.sin(h), 0, Math.cos(h)], wx: 0, wy: 0, wz: 0,
      ax: [{ d: 0, v: 0, t: 0, w: 0 }, { d: 0, v: 0, t: 0, w: 0 }],
      wh: [0, 1, 2, 3].map(() => ({ om: 0, spin: 0, zl: 0, zs: 0, load: 0, slip: 0, side: 0, on: false, s })),
      s, lat: 0, dist: 0, steer: 0, gas: 0, stop: 0, throttle: 0, brake: 0, rpm: P.idle, eng: P.idle * Math.PI / 30, gear: 1, shift: 0, sinceShift: 9, xfer: 0, boost: 0, wantMode: null, ped: 0, atf: 85, dir: 1, stress: [0, 0], peak: [0, 0], load: [0, 0],
      vf: 0, vl: 0, yaw: p.t, pitch: 0, roll: 0, air: 0, surf: 'road', slip: 0, sink: 0, upright: 1, tipped: 0, wheelsDown: [1, 1, 1, 1], inFord: false, scrape: 0, esc: 0, felt: null
    });
  }
  // Grip and drag of the ground under one tyre
  function surface(w, x, z, lat, water, s) {
    const off = clamp((Math.abs(lat) - 4.4) / 1.4, 0, 1), wet = w.wetAt(x, z);
    return { mu: w.mu ? w.mu : water ? 0.62 : lerp(lerp(0.9, 0.6, off), 0.47, wet), roll: lerp(lerp(0.022, 0.075, off), 0.15, water ? 0 : wet), wet: water ? 0 : wet, off, grip: w.grip ? w.grip(s) : 1 };
  }

  function sub(c, inp, dt) {
    const P = c.sp, w = c.w, q = c.q, [qx, qy, qz, qw] = q;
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
    const four = c.mode !== '2H', lockF = c.lock && P.locker === 'both', lockR = c.lock;

    // --- Engine, converter, gearbox ---
    const wh = c.wh, tr = c.low ? P.low : 1, back = c.dir < 0, top = P.gears.length, ratio = (back ? -P.reverse : P.gears[c.gear - 1]) * tr * P.final;
    const shaft = (four ? (wh[0].om + wh[1].om + wh[2].om + wh[3].om) / 4 : (wh[2].om + wh[3].om) / 2) * ratio; // converter output speed
    let gas = back ? c.stop : c.gas; const pedal = back ? c.gas : c.stop, asked = gas; c.sinceShift += dt; c.ped += (asked - c.ped) * Math.min(1, dt * (asked > c.ped ? 5 : c.gear > 3 ? 0.9 : 1.6));
    if (c.shift > 0) { c.shift -= dt; gas = c.blip ? Math.max(gas, 0.35) : gas * (P.shiftCut ?? 0.2); }
    // Traction control: eases the engine off when tyres spin far faster than the ground passes. Off in low range.
    const over = Math.max(...wh.map(o => o.on ? Math.abs(o.slip) : 0)); c.tc = !c.low && gas > 0 && over > 1.8 ? clamp(1 - (over - 1.8) / 3.5, 0.22, 1) : 1; gas *= c.tc;
    const rpm = c.eng * 30 / Math.PI, sr = clamp(shaft / Math.max(20, c.eng), -1, 1.6);
    // Turbo: boost needs exhaust flow, so it builds with revs and lags behind the pedal
    const spool = P.turbo ? gas * clamp((rpm - 900) / 900, 0, 1) : 0; c.boost += (spool - c.boost) * Math.min(1, dt * (spool > c.boost ? 3.2 + rpm / 700 : 7));
    // Converter: a fluid coupling that multiplies torque while it slips. On a steady run a clutch locks it solid.
    const lockup = P.lockup && !c.low && !back && c.gear > 1 && c.shift <= 0 && sr > 0.86 && shaft > 125 && !(asked > 0.92 && rpm < 2400); c.lockup = lockup;
    const pump = lockup ? clamp((c.eng - shaft) * 9, -260, 560) : sr < 1 ? P.stall * c.eng * c.eng * (1 - Math.pow(Math.max(0, sr), 5)) : -0.05 * c.eng * (sr - 1) * 30;
    const turbine = lockup ? pump : sr < 1 ? pump * Math.max(1, 1.95 - 1.12 * Math.max(0, sr)) : Math.max(-140, pump);
    // The slip inside the converter turns into heat. Crawling in high range cooks the oil; low range keeps it cool.
    c.atf += (Math.max(0, pump * (c.eng - shaft)) / 9000 - (c.atf - 85) * (0.010 + Math.abs(vf) * 0.0012)) * dt; c.atf = Math.min(c.atf, 150); const hot = 1 - 0.6 * clamp((c.atf - 130) / 12, 0, 1);
    let Te = hot * P.torque(rpm) * (1 - P.turbo * (1 - Math.min(1, c.boost / Math.max(0.05, gas)))) * gas * clamp((P.redline + 150 - rpm) / 150, 0, 1) - (12 + rpm * 0.011) * (1 - gas);
    if (rpm < P.idle) Te += (P.idle - rpm) * 1.2;
    c.eng = clamp(c.eng + (Te - pump) / P.engineI * dt, 60, (P.redline + 500) * Math.PI / 30); c.rpm = rpm; c.load = gas;
    const cut = c.xfer > 0 ? 0 : 1, out = turbine * ratio * 0.9 * cut;
    if (!back && c.shift <= 0 && c.xfer <= 0) {
      const sh = shaft * 30 / Math.PI, now = P.gears[c.gear - 1], lower = c.gear > 1 ? sh * P.gears[c.gear - 2] / now : 1e9;
      const span = P.redline - 2100, up = 1650 + span * Math.pow(Math.max(asked * 0.7, c.ped), 1.25) + (pedal > 0.1 ? 900 : 0) + (P.gradeHold && c.low && asked < 0.05 && c.pitch < -0.06 ? 2300 : 0); // downhill in low range it holds the gear, so the engine does the braking
      if (c.man) { // the driver decides; the box only refuses what would hurt it, and drops to first when nearly stopped
        if (c.ask > 0 && c.gear < top) shiftTo(c, c.gear + 1); else if (c.ask < 0 && c.gear > 1) { if (lower < P.redline - 150) shiftTo(c, c.gear - 1); else c.events.push({ type: 'refuse' }); } else if (c.gear > 1 && sh < 620) shiftTo(c, c.gear - 1);
        c.ask = 0;
      } else if (c.gear < top && sh > up && over < 3 && c.sinceShift > 0.35 && c.down > 1) shiftTo(c, c.gear + 1);
      else if (c.gear > 1 && lower < up * 0.78 && c.sinceShift > 0.35) shiftTo(c, c.gear - 1);
    } else if (back) c.ask = 0;
    // Sharing torque. Two-wheel drive feeds the rear only; four-wheel drive turns both prop shafts together
    const drive = four ? [out / 4, out / 4, out / 4, out / 4] : [0, 0, out / 2, out / 2], couple = (a, b, k, max) => clamp((a.om - b.om) * k, -max, max);
    if (four) { const fr = clamp(((wh[0].om + wh[1].om) - (wh[2].om + wh[3].om)) / 2 * 65 * P.wheelI, -2600, 2600); drive[0] -= fr / 2; drive[1] -= fr / 2; drive[2] += fr / 2; drive[3] += fr / 2; }
    for (const a of [0, 2]) {
      const A = wh[a], B = wh[a + 1], solid = a ? lockR : lockF, d = Math.abs(A.om - B.om);
      // Locked: left and right turn as one. Open: each gets the same torque, so a wheel in the air wastes the other's.
      // Active traction control brakes the spinning wheel, which sends push to its partner, with some loss.
      const t = solid ? couple(A, B, 80 * P.wheelI, 3200) : couple(A, B, 14, 140), at = !solid && P.atrac && c.low && asked > 0 && d * P.R > 1.3 ? clamp((d * P.R - 1.3) * 900, 0, a ? 1500 : 1000) * Math.sign(A.om - B.om) : 0;
      drive[a] -= t + at; drive[a + 1] += t + at; if (at > 0) drive[a + 1] -= at * 0.2; else drive[a] += at * 0.2; if (at) c.atrac = 0.3;
    }
    c.atrac = Math.max(0, (c.atrac || 0) - dt);

    for (const a of [0, 1]) if (c.broken[a]) drive[a * 2] = drive[a * 2 + 1] = 0; // a snapped shaft sends nothing to its wheels

    // --- Axles, springs, tyres ---
    c.sink = 0; let down = 0, slipMax = 0; const dir = Math.atan2(vl, Math.max(2, speed));
    const load0 = c.gl || [1, 1]; const gl = [0, 0];
    for (let a = 0; a < 2; a++) {
      const A = c.ax[a], S = a ? P.rear : P.front, lz = a ? P.Lr : -P.Lf, sF = [0, 0]; let Fu = 0, Mt = 0, Sr = 0, Sf = 0;
      // Springs push the body up and the axle down
      for (let k = 0; k < 2; k++) {
        const sx = k ? S.base : -S.base, x = A.d + A.t * sx, v = A.v + A.w * sx;
        let f = S.spring * (S.rest + x) + (v > 0 ? S.bump * (x > S.up * 0.55 ? 1.8 : 1) : S.rebound) * v;
        if (x > S.up) f += S.stop * (x - S.up) + 5000 * Math.max(0, v); if (x < -S.down) f = Math.min(f, 0) + S.stop * 0.6 * (x + S.down) + 3000 * Math.min(0, v); else f = Math.max(0, f);
        sF[k] = clamp(f, -9000, 60000);
      }
      const sway = (!a && c.swayOff ? 0 : S.sway) * A.t; sF[0] -= sway / (2 * S.base); sF[1] += sway / (2 * S.base);
      const cy = P.axleY - P.cg + A.d;
      for (let k = 0; k < 2; k++) {
        const i = a * 2 + k, o = wh[i], ox = k ? P.track : -P.track, ly = cy + A.t * ox;
        const px = rx * ox + ux * ly + bx * lz, py = ry * ox + uy * ly + by * lz, pz = rz * ox + uz * ly + bz * lz, X = c.x + px, Y = c.y + py, Z = c.z + pz;
        const st = a ? 0 : c.steer, cs = Math.cos(st), sn = Math.sin(st); // steer > 0 turns left
        const fx = -bx * cs - rx * sn, fy = -by * cs - ry * sn, fz = -bz * cs - rz * sn;
        const [ws, wl] = w.coord(X, Z, o.s); o.s = ws; const srf = surface(w, X, Z, wl, c.inFord, ws), sink = 0.05 * srf.wet;
        // Feel the ground along the tread, so the tyre rolls up over a rock instead of jumping onto it
        let pen = 0, sum = 0, tilt = 0; const fl = Math.hypot(fx, fz) || 1;
        for (const e of P.feel) { const g = w.ground(X + fx / fl * e, Z + fz / fl * e, ws) - sink, d = g + Math.sqrt(P.R * P.R - e * e) - Y; if (d > 0) { sum += d; tilt += d * -e; pen = Math.max(pen, d); } }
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
          const slide = Math.hypot(sl, vs), mu = srf.mu * srf.grip * (0.84 + 0.16 * Math.exp(-((slide / 3.5) ** 2))) * (1.06 - 0.06 * N / 5000), lim = mu * N, f = Math.hypot(Fl, Fs);
          if (f > lim) { const k = lim / f; Fl *= k; Fs *= k; o.zl = clamp(o.zl * k, -0.08, 0.08); o.zs = clamp(o.zs * k, -0.08, 0.08); }
          slipMax = Math.max(slipMax, slide); if (srf.wet > c.sink) c.sink = srf.wet;
          Ffx = nx * N + tx * Fl + sx * Fs; Ffy = ny * N + ty * Fl + sy * Fs; Ffz = nz * N + tz * Fl + sz * Fs;
          // Soft ground and water drag at the tyre
          const rr = srf.roll * N * clamp(vt * 2, -1, 1); Ffx -= tx * rr; Ffy -= ty * rr; Ffz -= tz * rr;
        } else { o.zl = o.zs = 0; o.slip = 0; o.side = 0; }
        o.load = N; o.srf = srf;
        // Wheel spin
        o.om += (drive[i] - Fl * P.R - (o.on ? 0 : o.om * 0.4)) / P.wheelI * dt;
        let br = pedal * P.brakes[a]; if (speed > 3 && o.on && Math.abs(o.om * P.R) < speed * 0.88) br *= 0.25; // anti-lock brakes
        if (inp.hand && a) br = Math.max(br, 3400); if (!inp.throttle && !inp.brake && speed < 0.4) br = Math.max(br, 700);
        const lose = br / P.wheelI * dt; o.om = Math.abs(o.om) <= lose ? 0 : o.om - Math.sign(o.om) * lose; o.spin += o.om * dt;
        // Split the tyre force into what lifts the axle and what shoves the car along
        const up = Ffx * ux + Ffy * uy + Ffz * uz; Fu += up; Mt += up * ox; Sr += Ffx * rx + Ffy * ry + Ffz * rz; Sf += Ffx * bx + Ffy * by + Ffz * bz;
      }
      // How hard this axle is working: twist in its shafts, and the blow coming up through the wheels, each against what it can take
      const bent = S.ifs ? 1 - 0.35 * Math.abs(c.steer) / P.steer : 1, twist = Math.max(Math.abs(drive[a * 2]), Math.abs(drive[a * 2 + 1])) / (S.shaft * bent), blow = Math.max(Fu / S.blow, Math.abs(Sr) / (S.blow * 0.75), Math.max(wh[a * 2].load, wh[a * 2 + 1].load) / (S.blow * 0.66));
      const f = Math.min(1, dt * 30), T = c.work[a]; T[0] += (twist - T[0]) * Math.min(1, dt * 12); T[1] += (blow - T[1]) * f; const now = Math.max(T[0], T[1]);
      c.stress[a] = Math.max(now, c.stress[a] - dt * 1.6); c.peak[a] = Math.max(c.peak[a], now);
      if (c.wear && now > 1 && !c.broken[a]) { c.health[a] -= ((now - 1) * (T[1] > T[0] ? 7 : 1.1) + 0.05) * dt; if (c.health[a] <= 0) { c.health[a] = 0; c.broken[a] = true; c.events.push({ type: 'break', axle: a, why: T[1] > T[0] ? 'blow' : 'twist' }); } }
      const sp = sF[0] + sF[1]; gl[a] = sp;
      for (let k = 0; k < 2; k++) push(ux * sF[k], uy * sF[k], uz * sF[k], k ? S.base : -S.base, cy, lz);
      push(rx * Sr, ry * Sr, rz * Sr, 0, cy + S.rc, lz); push(bx * Sf, by * Sf, bz * Sf, 0, cy + S.pull, lz);
      const felt = (c.felt ? c.felt[a] : G * uy); // what the axle's mount feels, so the axle is carried along with the body
      A.v += ((Fu - sp) / S.m - felt) * dt; A.w += (Mt - (sF[1] - sF[0]) * S.base + Sr * S.arm - 60 * A.w) / S.I * dt;
      A.d = clamp(A.d + A.v * dt, -0.34, 0.24); A.t = clamp(A.t + A.w * dt, -0.36, 0.36);
      if (Math.abs(A.t) >= 0.36) A.w = 0; if (A.d <= -0.34 || A.d >= 0.24) A.v = 0;
    }

    // --- Bodywork touching the ground ---
    let scrape = 0;
    for (const [lx, ly, lz] of P.hullCG) {
      const px = rx * lx + ux * ly + bx * lz, py = ry * lx + uy * ly + by * lz, pz = rz * lx + uz * ly + bz * lz, X = c.x + px, Z = c.z + pz, pen = w.ground(X, Z, c.s) - (c.y + py);
      if (pen > 0) { const vx = c.vx + c.wy * pz - c.wz * py, vy = c.vy + c.wz * px - c.wx * pz, vz = c.vz + c.wx * py - c.wy * px, N = clamp(90000 * Math.min(pen, 0.4) - 5200 * vy, 0, 70000), v = Math.hypot(vx, vz), f = 0.5 * N / Math.max(0.3, v); push(-vx * f, N, -vz * f, lx, ly, lz); scrape = Math.max(scrape, N * v); }
    }
    if (c.wear && scrape > 30000) c.bodyHits += dt; // heavy scraping on the skid plates
    c.scrape = Math.max(c.scrape * 0.98, clamp(scrape / 60000, 0, 1));
    // Air and water drag
    const vv = Math.hypot(c.vx, c.vy, c.vz), air = 0.62 * P.cda * vv + (c.inFord ? 260 * Math.min(vv, 9) : 0); Fx -= c.vx * air; Fz -= c.vz * air; Fy -= c.vy * 0.6 * vv;

    // --- Move the body. Along "up" only the sprung part resists; sideways the axles come along too ---
    const along = Fx * ux + Fy * uy + Fz * uz, k = along * (1 / P.sprung - 1 / P.mass);
    const axx = Fx / P.mass + ux * k, ayy = Fy / P.mass + uy * k, azz = Fz / P.mass + uz * k;
    c.vx += axx * dt; c.vy += (ayy - G) * dt; c.vz += azz * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
    const tr_ = Tx * rx + Ty * ry + Tz * rz, tu = Tx * ux + Ty * uy + Tz * uz, tb = Tx * bx + Ty * by + Tz * bz;
    let wr = c.wx * rx + c.wy * ry + c.wz * rz, wu = c.wx * ux + c.wy * uy + c.wz * uz, wb = roll;
    const ar = (tr_ - (P.I[2] - P.I[1]) * wu * wb) / P.I[0], au = (tu - (P.I[0] - P.I[2]) * wb * wr) / P.I[1], ab = (tb - (P.I[1] - P.I[0]) * wr * wu) / P.I[2];
    wr += ar * dt; wu += au * dt; wb += ab * dt; const dmp = 1 - 0.12 * dt; wr *= dmp; wu *= dmp; wb *= dmp;
    c.wx = rx * wr + ux * wu + bx * wb; c.wy = ry * wr + uy * wu + by * wb; c.wz = rz * wr + uz * wu + bz * wb;
    const acc = axx * ux + ayy * uy + azz * uz; c.felt = [acc + ar * P.Lf, acc - ar * P.Lr];
    const h = dt / 2; q[0] += h * (c.wx * qw + c.wy * qz - c.wz * qy); q[1] += h * (c.wy * qw + c.wz * qx - c.wx * qz); q[2] += h * (c.wz * qw + c.wx * qy - c.wy * qx); q[3] -= h * (c.wx * qx + c.wy * qy + c.wz * qz);
    const n = 1 / Math.hypot(...q); q[0] *= n; q[1] *= n; q[2] *= n; q[3] *= n;
    c.gf = -(axx * bx + ayy * by + azz * bz) / G; c.gs = (axx * rx + ayy * ry + azz * rz) / G;
    c.vf = vf; c.vl = vl; c.slip = slipMax; c.down = down; c.upright = uy; c.yaw = Math.atan2(bx, bz); c.pitch = Math.asin(clamp(-by, -1, 1)); c.roll = Math.atan2(ry, uy);
  }

  function shiftTo(c, g) { const down = g < c.gear; c.gear = g; c.shift = c.sp.shiftTime; c.sinceShift = 0; c.blip = down && c.man; c.events.push({ type: down ? 'down' : 'up' }); }
  // 2H, 4H and 4L. Low range needs the truck slow, and takes a moment to mesh. Returns why not, if not.
  function setMode(c, m) {
    const P = c.sp; if (m === c.mode || !P.modes.includes(m)) return ''; if (c.xfer > 0) return 'wait';
    const low = m === '4L' || c.mode === '4L'; if (low && Math.abs(c.vf) > P.lowBelow) return 'slow'; if (!low && Math.abs(c.vf) > 27) return 'slow';
    c.wantMode = m; c.xfer = low ? P.lowTime : 0.15; return '';
  }
  // input: throttle 0..1, brake 0..1, steer -1..1 (left positive), hand, mode, lock, swayOff, man (manual gearbox), shift (+1 / -1 once)
  function step(c, inp, dt) {
    const P = c.sp, w = c.w; if (inp.mode && inp.mode !== c.mode && inp.mode !== c.wantMode) setMode(c, inp.mode);
    if (c.xfer > 0 && (c.xfer -= dt) <= 0) { const was = c.low; c.mode = c.wantMode || c.mode; c.wantMode = null; c.low = c.mode === '4L'; if (was !== c.low) { c.gear = clamp(c.gear + (c.low ? 1 : -1), 1, P.gears.length); c.sinceShift = 0; } c.events.push({ type: 'shift' }); }
    c.lock = c.low && inp.lock !== false; c.swayOff = !!P.swayOff && inp.swayOff !== false && c.low && Math.abs(c.vf) < 8.5;
    c.man = !!inp.man; if (inp.shift) c.ask = inp.shift;
    c.throttle = inp.throttle; c.brake = inp.brake;
    c.gas += clamp(inp.throttle - c.gas, -6 * dt, 3.4 * dt); c.stop += clamp(inp.brake - c.stop, -9 * dt, 5 * dt);
    if (inp.brake > 0 && inp.throttle < 0.1 && c.vf < 0.5) c.dir = -1; else if (inp.throttle > 0 && c.vf > -0.6 || inp.brake < 0.1 && c.vf > 0.5) c.dir = 1;
    // Key or thumb steering: the front wheels go as far as the tyres can use at this speed, plus a natural counter-steer in a slide
    const v = Math.max(3, Math.abs(c.vf)), most = Math.min(P.steer, Math.atan(P.wheelbase * 0.76 * G / (v * v)) + 0.06), slide = c.vf > 5 ? clamp(Math.atan2(c.vl, c.vf), -0.5, 0.5) : 0;
    // Stability control (high range only): if one side goes light in a corner, it straightens the wheels a little and trims the power
    const lt = c.wh[0].load + c.wh[2].load, rt = c.wh[1].load + c.wh[3].load, tip = !c.low && Math.abs(c.vf) > 8 ? clamp((Math.abs(lt - rt) / Math.max(4000, lt + rt) - 0.72) * 3, 0, 0.75) : 0; c.esc += (tip - c.esc) * Math.min(1, 9 * dt); c.gas = Math.min(c.gas, 1 - c.esc);
    const want = clamp(clamp(inp.steer, -1, 1) * most * (1 - c.esc) - slide * 0.75, -P.steer, P.steer), rate = (Math.abs(want) < Math.abs(c.steer) ? 3.2 : 1.9) * dt; c.steer += clamp(want - c.steer, -rate, rate);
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
    const P = c.sp, [hw, hf, hb] = P.half, cs = Math.cos(c.yaw), sn = Math.sin(c.yaw);
    for (const e of [-hf + .75, (hb - hf) / 2, hb - .75]) c.w.trunksNear(c.x + e * sn, c.z + e * cs, t => {
      const dx = t[0] - c.x, dz = t[1] - c.z, lx = dx * cs - dz * sn, lz = dx * sn + dz * cs, px = clamp(lx, -hw, hw), pz = clamp(lz, -hf, hb); let ex = px - lx, ez = pz - lz, d = Math.hypot(ex, ez);
      if (d >= t[2] || d < 1e-4) return; ex /= d; ez /= d; const pen = t[2] - d, nx = ex * cs + ez * sn, nz = -ex * sn + ez * cs, ax = px * cs + pz * sn, az = -px * sn + pz * cs;
      c.x += nx * pen; c.z += nz * pen; const vx = c.vx + c.wy * az, vz = c.vz - c.wy * ax, vn = vx * nx + vz * nz; if (vn >= 0) return;
      const arm = az * nx - ax * nz, j = -1.18 * vn / (1 / P.mass + arm * arm / P.I[1]), tx = -nz, tz = nx, vt = vx * tx + vz * tz, arm2 = az * tx - ax * tz, jt = clamp(-vt / (1 / P.mass + arm2 * arm2 / P.I[1]), -0.35 * j, 0.35 * j);
      c.vx += (nx * j + tx * jt) / P.mass; c.vz += (nz * j + tz * jt) / P.mass; c.wy += (arm * j + arm2 * jt) / P.I[1]; c.wx += nz * j * 0.35 / P.I[0]; c.wz -= nx * j * 0.35 / P.I[0];
      if (vn < -1.2) c.events.push({ type: 'hit', v: -vn });
    });
  }
  // A careful driver, for the tests. skill scales how hard it corners.
  function autopilot(c, skill = 1, how = {}) {
    const w = c.w, v = Math.max(0, c.vf), p = w.at(c.s + 4.5 + v * 0.5), tries = w.obs.length && c.apTry && Math.abs(c.s - c.apAt) < 6 ? c.apTry : 0, side = w.obs.length ? w.line(c.s + 3) + [0, 0.35, -0.35][tries % 3] : 0, dx = p.x + Math.cos(p.t) * side - c.x, dz = p.z - Math.sin(p.t) * side - c.z, sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), f = -dx * sn - dz * cs, r = dx * cs - dz * sn;
    const steer = clamp(Math.atan2(-r, f) * 2.6, -1, 1), P = c.sp, quick = P.lowBelow > 8;
    if (c.apBack > 0) { c.apBack--; c.apI = 0; const calm = w.obs.length && !how.blind; return { throttle: 0, brake: calm ? clamp(0.32 + (c.vf + 0.7) * 0.8, 0, 0.6) * clamp((0.95 - Math.max(...c.stress)) * 3, 0.1, 1) : 1, steer: calm ? 0 : -steer, hand: false, mode: c.mode, lock: how.lock }; }
    c.apStuck = Math.abs(c.vf) < 0.35 ? (c.apStuck || 0) + 1 : 0; if (c.apStuck > 260) { c.apStuck = 0; c.apBack = 200; c.apTry = tries + 1; c.apAt = c.s; } // back up, then try another line with a little more pace
    let lim = w.obs.length ? 7 : 40, low = false; const back = '4H';
    for (let d = 0; d < 80; d += 4) { const k = Math.abs(w.at(c.s + d).k), vc = Math.sqrt(0.62 * G * skill / Math.max(k, 0.003)); lim = Math.min(lim, Math.sqrt(vc * vc + 2 * 4.2 * d)); }
    for (const z of w.zones) { if (c.s < z.s1 + (w.obs.length ? P.Lr + 1 : 0) && c.s > z.s0 - 70) { const d = Math.max(0, z.s0 - c.s - (w.obs.length ? P.Lf + 1 : 0)), q = z.v * (z.low || w.obs.length ? (quick || w.obs.length ? (w.obs.length ? skill : 1) : 0.75) : Math.sqrt(skill)); lim = Math.min(lim, Math.sqrt(q * q + 2 * 3.6 * d));
      if (z.low && z.kind !== 'climb' && (quick || z.kind === 'rocks' || w.obs.length)) { if (c.s > z.s0 - 11) low = true; if (!quick && !c.low && !how.mode) lim = Math.min(lim, Math.sqrt(P.lowBelow ** 2 * 0.6 + 2 * 3.2 * Math.max(0, z.s0 - 9 - c.s))); } } }
    if (tries) lim *= 1.2; if (c.low && !low && !quick) lim = Math.min(lim, P.lowBelow * 0.8); // ease off to change back up
    const e = lim - v; c.apI = clamp((c.apI || 0) + e * 0.0035, 0, w.obs.length ? 0.75 : 0); if (e < -0.8) c.apI *= 0.97;
    const strain = Math.max(c.stress[0], c.stress[1]), ease = w.obs.length && !how.blind ? clamp((1.02 - strain) * 3, 0.15, 1) : 1; if (ease < 1) c.apI *= 0.985; // a careful driver watches the axle gauge
    return { throttle: ease * clamp(e * (w.obs.length ? 0.22 : 0.7) + c.apI, 0, how.gas || 1), brake: clamp((-e - (c.low ? 0.25 : 0.6)) * 0.5, 0, 1), steer, hand: false, mode: how.mode || (low ? '4L' : c.low && Math.abs(c.vf) > P.lowBelow ? '4L' : back), lock: how.lock };
  }
  root.Car = { create, place, step, setMode, autopilot };
})(typeof module === 'object' ? module.exports : window);
