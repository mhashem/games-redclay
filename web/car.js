// The 4x4 as a machine. Plain numbers in SI units (metres, kilograms, seconds, newtons), no graphics.
//
//  Bodies    the truck's frame and its axles are bodies on joints in the Jolt physics engine (solid.js), which moves them
//  Axles     a live axle is one beam that moves up/down and tilts, so a wheel lifted by a rock pushes its partner down
//  Springs   coil springs with separate damping for squashing and stretching, and rubber bump stops
//  Tyres     contact patch modelled as bristles: they bend, then slide once the load times grip is used up
//  Drive     engine and turbo > torque converter > automatic or driver-shifted gearbox > transfer case (2H/4H/4L) > axle diffs
//  The numbers of each truck are in vehicles.js. A front axle marked "ifs" has independent wheels: same maths, but
//  with the weight of each wheel on its own side, so moving one leaves the other alone.
(function (root) {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
  const G5 = [], D5 = [], G = 9.81, SUB = 2, V = root.Vehicles || require('./vehicles.js').Vehicles, Solid = root.Solid || require('./solid.js').Solid;

  function create(w, s, sp = V.clay) { const c = { w, sp, events: [], mode: '4H', low: false, lock: false, swayOff: false, man: false, wear: false, psi: sp.tyre.road, lockN: 0, crawl: 0, health: [1, 1], broken: [false, false], work: [[0, 0], [0, 0]], bodyHits: 0 }; w.solid ||= Solid.create(w); place(c, s); return c; }
  function place(c, s) {
    const P = c.sp, p = c.w.at(s), h = p.t / 2; let y = -1e9; // stand it on the highest ground under its wheels
    for (const [x, z] of P.wheels) { const X = p.x + x * Math.cos(p.t) + z * Math.sin(p.t), Z = p.z - x * Math.sin(p.t) + z * Math.cos(p.t); y = Math.max(y, c.w.ground(X, Z, s - z)); } y += P.R - P.axleY + P.cg + 0.03;
    Object.assign(c, {
      x: p.x, y, z: p.z, vx: 0, vy: 0, vz: 0, q: [0, Math.sin(h), 0, Math.cos(h)], wx: 0, wy: 0, wz: 0,
      ax: [{ d: 0, v: 0, t: 0, w: 0 }, { d: 0, v: 0, t: 0, w: 0 }],
      wh: [0, 1, 2, 3].map(() => ({ om: 0, spin: 0, zl: 0, zs: 0, load: 0, slip: 0, side: 0, on: false, s })),
      s, lat: 0, dist: 0, steer: 0, gas: 0, stop: 0, throttle: 0, brake: 0, rpm: P.idle, eng: P.idle * Math.PI / 30, gear: 1, shift: 0, sinceShift: 9, xfer: 0, boost: 0, wantMode: null, ped: 0, atf: 85, dir: 1, stress: [0, 0], peak: [0, 0], load: [0, 0],
      vf: 0, vl: 0, yaw: p.t, pitch: 0, roll: 0, air: 0, surf: 'road', slip: 0, sink: 0, upright: 1, tipped: 0, wheelsDown: [1, 1, 1, 1], inFord: false, scrape: 0, esc: 0, kick: 0, hung: 0, cc: 0, hurt: 0
    });
    if (c.w.solid.rig?.c !== c) c.w.solid.truck(c); else c.w.solid.put(c);
  }
  // Grip and drag of the ground under one tyre. Letting air out makes a longer footprint: more grip, less sinking, more flex.
  function surface(c, w, x, z, lat, water, s) {
    const T = c.sp.tyre, soft = clamp(1 - c.psi / 35, -0.2, 0.85), off = clamp((Math.abs(lat) - 4.4) / 1.4, 0, 1), wet = water ? 0 : w.wetAt(x, z), rock = w.mu || Math.abs(lat) > 5.7 ? 0 : clamp(w.stoneAt(x, z) * 40, 0, 1);
    if (w.mu) return { mu: (w.mu.call ? w.mu(x, z) : w.mu) * T.asphalt, roll: 0.013 + 0.007 * Math.max(0, 35 / c.psi - 1), wet: 0, off: 0, grip: 1, rock: 0, loose: 0 };
    const g = w.grip(s), earth = lerp(lerp(0.80, 0.56, off), 0.45, wet);
    return { mu: (water ? 0.60 : lerp(earth, 0.88, rock)) * (1 + 0.18 * soft), roll: lerp(lerp(0.024, 0.075, off), 0.05, wet) + 0.008 * Math.max(0, 35 / c.psi - 1), wet, off, grip: rock ? 1 : g, rock, loose: 1 - g };
  }

  // One slice of time: read where Jolt has everything, work out every force, hand them over, let Jolt move it all
  function sub(c, inp, dt) {
    if (c.w.solid.rig?.c !== c) c.w.solid.truck(c);
    const P = c.sp, w = c.w, solid = w.solid, rig = solid.rig, B = rig.body, push = solid.push, { rx, ry, rz, ux, uy, uz, bx, by, bz } = B; // r right, u up, b backwards
    const vf = -(B.vx * bx + B.vy * by + B.vz * bz), vl = B.vx * rx + B.vy * ry + B.vz * rz, speed = Math.abs(vf), vx0 = B.vx, vy0 = B.vy, vz0 = B.vz;
    const four = c.mode !== '2H', which = c.lockN ? P.lockers[c.lockN - 1] : '', lockF = which.includes('F'), lockR = which.includes('R'), softK = clamp(c.psi / 35, 0.2, 1.1), tyreK = V.stiff(P.tyre, c.psi), bristle = P.bristle * (0.55 + 0.45 * softK);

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
    const spare = P.launch && !c.low && c.gear < 5 && !back ? lerp(P.launch, 1, clamp(speed / 22, 0, 1)) : 1; // strong engines are held back in the first gears of high range, to save the gearbox
    let Te = spare * hot * P.torque(rpm) * (1 - P.turbo * (1 - Math.min(1, c.boost / Math.max(0.05, gas)))) * gas * clamp((P.redline + 150 - rpm) / 150, 0, 1) - (12 + rpm * 0.011) * (1 - gas);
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
    // A full-time system has a centre differential: 40 front, 60 rear, and it leans on the end that grips. Locked, or in low range, both ends turn as one.
    const mid = four && P.centre && !c.lockC, ft = mid ? P.centre / 2 : 0.25, drive = four ? [out * ft, out * ft, out * (0.5 - ft), out * (0.5 - ft)] : [0, 0, out / 2, out / 2], couple = (a, b, k, max) => clamp((a.om - b.om) * k, -max, max);
    if (four) { const fr = clamp(((wh[0].om + wh[1].om) - (wh[2].om + wh[3].om)) / 2 * 65 * P.wheelI, -(mid ? 80 + 0.33 * Math.abs(out) : 2600 + P.mass * 0.4), mid ? 80 + 0.33 * Math.abs(out) : 2600 + P.mass * 0.4); drive[0] -= fr / 2; drive[1] -= fr / 2; drive[2] += fr / 2; drive[3] += fr / 2; }
    for (const a of [0, 2]) {
      const A = wh[a], B = wh[a + 1], solid = a ? lockR : lockF, d = Math.abs(A.om - B.om);
      // Locked: left and right turn as one. Open: each gets the same torque, so a wheel in the air wastes the other's.
      // Active traction control brakes the spinning wheel, which sends push to its partner, with some loss.
      const t = solid ? couple(A, B, 80 * P.wheelI, P.mass * 1.5 * P.R / 0.42) : couple(A, B, 14, 140), at = !solid && P.atrac && c.low && asked > 0 && d * P.R > 1.3 ? clamp((d * P.R - 1.3) * 900, 0, a ? 1500 : 1000) * Math.sign(A.om - B.om) : 0;
      drive[a] -= t + at; drive[a + 1] += t + at; if (at > 0) drive[a + 1] -= at * 0.2; else drive[a] += at * 0.2; if (at) c.atrac = 0.3;
    }
    c.atrac = Math.max(0, (c.atrac || 0) - dt);

    for (const a of [0, 1]) if (c.broken[a]) drive[a * 2] = drive[a * 2 + 1] = 0; // a snapped shaft sends nothing to its wheels

    // --- Axles, springs, tyres ---
    // Force on an axle. It may only move up and down (and tilt, if it is live), so every other twist goes straight to the frame it is jointed to
    const load = (o, live, fx, fy, fz, px, py, pz) => { const x = px - o.x, y = py - o.y, z = pz - o.z, tx = y * fz - z * fy, ty = z * fx - x * fz, tz = x * fy - y * fx, r = live ? tx * bx + ty * by + tz * bz : 0; o.F[0] += fx; o.F[1] += fy; o.F[2] += fz; o.T[0] += bx * r; o.T[1] += by * r; o.T[2] += bz * r; B.T[0] += tx - bx * r; B.T[1] += ty - by * r; B.T[2] += tz - bz * r; };
    c.sink = 0; let down = 0, slipMax = 0, kick = 0;
    for (let a = 0; a < 2; a++) {
      const A = c.ax[a], S = a ? P.rear : P.front, U = rig.units[a], lz = a ? P.Lr : -P.Lf, cy = P.axleY - P.cg, pull = drive[a * 2] + drive[a * 2 + 1];
      // How far each axle sits from its resting place, and how fast it is moving there
      const lift = U.map(o => { const x = o.x - B.x, y = o.y - B.y, z = o.z - B.z; return [x * ux + y * uy + z * uz - cy, (o.vx - B.vx - (B.wy * z - B.wz * y)) * ux + (o.vy - B.vy - (B.wz * x - B.wx * z)) * uy + (o.vz - B.vz - (B.wx * y - B.wy * x)) * uz]; });
      if (S.ifs) { A.d = (lift[0][0] + lift[1][0]) / 2; A.v = (lift[0][1] + lift[1][1]) / 2; A.t = (lift[1][0] - lift[0][0]) / (2 * P.track); A.w = (lift[1][1] - lift[0][1]) / (2 * P.track); }
      else { const o = U[0]; A.d = lift[0][0]; A.v = lift[0][1]; A.t = Math.asin(clamp(o.rx * ux + o.ry * uy + o.rz * uz, -1, 1)); A.w = (o.wx - B.wx) * bx + (o.wy - B.wy) * by + (o.wz - B.wz) * bz; }
      const sway = (!a && c.swayOff ? 0 : S.sway) * A.t / (2 * S.base);
      for (let k = 0; k < 2; k++) {
        const e = k ? 1 : -1, sx = e * S.base, x = A.d + A.t * sx, v = A.v + A.w * sx, o = U[k] || U[0];
        let f = Math.max(0, S.spring * (S.rest + x)) + (v > 0 ? S.bump * (x > S.up * 0.55 ? 1.8 : 1) : S.rebound) * v;
        if (x > S.up) f += S.stop * (x - S.up) + 5000 * Math.max(0, v); if (x < -S.down) f += S.stop * 0.6 * (x + S.down) + 3000 * v; // the spring only pushes; the damper and the droop stop can pull
        f = clamp(f, -9000, 70000) + e * sway; const px = o.x + (S.ifs ? 0 : o.rx * sx), py = o.y + (S.ifs ? 0 : o.ry * sx), pz = o.z + (S.ifs ? 0 : o.rz * sx);
        push(B, ux * f, uy * f, uz * f, px, py, pz); load(o, !S.ifs, -ux * f, -uy * f, -uz * f, px, py, pz);
      }
      let Fu = 0, Sr = 0;
      for (let k = 0; k < 2; k++) {
        const i = a * 2 + k, o = wh[i], H = U[k] || U[0], ox = S.ifs ? 0 : (k ? P.track : -P.track), X = H.x + H.rx * ox, Y = H.y + H.ry * ox, Z = H.z + H.rz * ox, Hrx = H.rx, Hry = H.ry, Hrz = H.rz; o.x = X; o.y = Y; o.z = Z;
        const st = a ? 0 : c.steer, cs = Math.cos(st), sn = Math.sin(st); // steer > 0 turns left
        const fx = -H.bx * cs - Hrx * sn, fy = -H.by * cs - Hry * sn, fz = -H.bz * cs - Hrz * sn;
        const [ws, wl] = w.coord(X, Z, o.s); o.s = ws; const srf = surface(c, w, X, Z, wl, c.inFord, ws);
        // Feel the ground along two strips of the tread, inner and outer, so the tyre rolls up over a rock instead of jumping
        // onto it, and a rock under one shoulder only squeezes that half
        let sum = 0, tilt = 0, rock = null, deep = 0; const level = [-1e9, -1e9], gap = [-1e9, -1e9]; const fl = Math.hypot(fx, fz) || 1, hw = P.tyre.foot / 2000 * 0.62, two = [0, 0], junk = solid.near(X, Z, P.R + 0.25), hr = Math.hypot(Hrx, Hrz) || 1, leanX = -Hrx * Hry / hr, leanZ = -Hrz * Hry / hr; // (leanX, hr, leanZ) is up in the plane of the wheel, which leans with the truck
        for (const side of [0, 1]) {
          const m = side ? hw : -hw, n = P.feel.length;
          for (let j = 0; j < n; j++) {
            const e = P.feel[j], rad = Math.sqrt(P.R * P.R - e * e), gx = X + fx / fl * e + Hrx * m - leanX * rad, gz = Z + fz / fl * e + Hrz * m - leanZ * rad; let g = w.ground(gx, gz, ws), hit = junk.length ? solid.top(gx, gz, junk) : null; if (hit && hit[0] > g) g = hit[0]; else hit = null;
            const d = g + hr * rad - Y - Hry * m; G5[j] = g; D5[j] = d; if (d > gap[side]) { gap[side] = d; level[side] = g; } if (d > two[side]) two[side] = d; if (hit && d > deep) { deep = d; rock = hit[1]; }
          }
          // Where along the tread the ground really touches: between the feelers, where its slope matches the curve of the tyre
          for (let j = 0; j < n; j++) if (D5[j] > 0) { const e = P.feel[j], lo = Math.max(0, j - 1), up = Math.min(n - 1, j + 1), t = (G5[up] - G5[lo]) / (P.feel[up] - P.feel[lo]); sum += D5[j]; tilt -= D5[j] * clamp(P.R * t / Math.sqrt(1 + t * t), (e + P.feel[lo]) / 2, (e + P.feel[up]) / 2); }
        }
        const pen = (two[0] + two[1]) / 2, hard = Math.max(two[0], two[1]), rise = level[1] - level[0]; o.on = pen > 0; c.wheelsDown[i] = o.on ? 1 : 0; o.flat = pen;
        // Speed of the wheel centre
        const mx = X - H.x, my = Y - H.y, mz = Z - H.z, vx = H.vx + H.wy * mz - H.wz * my, vy = H.vy + H.wz * mx - H.wx * mz, vz = H.vz + H.wx * my - H.wy * mx;
        let N = 0, Fl = 0, Fs = 0;
        if (o.on) {
          // Which way the ground faces under the tread, from where the contact sits along it and across it
          down++; tilt = clamp(tilt / sum / P.R, -0.84, 0.84); tilt /= Math.sqrt(1 - tilt * tilt);
          const across = 2 * hw * hr, cross = Math.min(gap[0], gap[1]) > -0.07 ? clamp(rise / across, -1.9, 1.9) : clamp(rise / across, -0.35, 0.35); // hanging over an edge, or lying on a slope
          let nx = fx / fl * tilt - Hrx / hr * cross, ny = 1, nz = fz / fl * tilt - Hrz / hr * cross; const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
          N = clamp(tyreK * pen * ny + (hard > P.wall * 0.8 ? 700000 * (hard - P.wall * 0.8) : 0) - P.tyreC * (vx * nx + vy * ny + vz * nz), 0, 20 * P.mass); // past the sidewall the rim itself lands
          const dn = fx * nx + fy * ny + fz * nz; let tx = fx - nx * dn, ty = fy - ny * dn, tz = fz - nz * dn; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
          const sx = ty * nz - tz * ny, sy = tz * nx - tx * nz, sz = tx * ny - ty * nx; // to the wheel's right
          const vt = vx * tx + vy * ty + vz * tz, vs = vx * sx + vy * sy + vz * sz, sl = o.om * P.R - vt; o.slip = sl; o.side = vs;
          // Bristles bend with slip and are renewed as the tread rolls through the patch
          const stiff = bristle * clamp(N / 5000, 0.15, 1.6), fade = Math.abs(o.om * P.R) / P.relax; o.zl += (sl - o.zl * fade) * dt; o.zs += (-vs - o.zs * fade) * dt;
          Fl = stiff * o.zl + P.bristleC * sl * clamp(N / 5000, 0, 1); Fs = stiff * o.zs - P.bristleC * vs * clamp(N / 5000, 0, 1);
          const slide = Math.hypot(sl, vs), mu = srf.mu * srf.grip * (0.84 + 0.16 * Math.exp(-((slide / 3.5) ** 2))) * (1.06 - 0.06 * N / 5000), lim = Math.max(srf.mu * 0.4, mu) * N, f = Math.hypot(Fl, Fs);
          if (f > lim) { const k = lim / f; Fl *= k; Fs *= k; o.zl = clamp(o.zl * k, -0.08, 0.08); o.zs = clamp(o.zs * k, -0.08, 0.08); }
          slipMax = Math.max(slipMax, slide); if (srf.wet > c.sink) c.sink = srf.wet;
          // Sinking: pressure under the tyre against the strength of the soil, and a spinning tyre digs its own hole
          let drag = 0; if (!w.mu && !srf.rock && !rock && !c.inFord && Math.abs(wl) < 5.4) {
            const q = Math.min((c.psi + 4) * 6895, N / (P.tyre.foot / 1000 * 0.22)), give = lerp(1 / 4.5e7, 1 / 1.35e6, srf.wet) + srf.loose * 6e-8, dig = Math.min(Math.abs(sl), 5) * (0.0012 + 0.10 * srf.loose + 0.045 * srf.wet) * 0.6, want = Math.min(q * give + dig, 0.012 + 0.28 * srf.loose + 0.27 * srf.wet), have = w.print(ws, wl);
            if (want > have + 0.0015) w.press(ws, wl, P.tyre.foot / 2000, want, Math.min(1, dt * 11)); drag = Math.max(0, want - have * 0.7) * 0.95; o.sunk = have;
          }
          // Soft ground and water drag at the tyre
          const rr = (srf.roll + drag) * N * clamp(vt * 2, -1, 1), Ft = Fl - rr, Fx = nx * N + tx * Ft + sx * Fs, Fy = ny * N + ty * Ft + sy * Fs, Fz = nz * N + tz * Ft + sz * Fs;
          const reach = P.R - pen, shift = hw * (two[1] - two[0]) / (two[0] + two[1]), px = X - nx * reach + Hrx * shift, py = Y - ny * reach + Hry * shift, pz = Z - nz * reach + Hrz * shift;
          load(H, !S.ifs, Fx, Fy, Fz, px, py, pz); B.T[0] -= Hrx * Ft * reach; B.T[1] -= Hry * Ft * reach; B.T[2] -= Hrz * Ft * reach; // a rolling wheel does not twist its axle; the shafts below do
          if (rock) push(rock, -Fx * 0.6, -Fy * 0.6, -Fz * 0.6, px, py, pz); // what the tyre gets from a loose rock, the rock gets back
          Fu += Fx * ux + Fy * uy + Fz * uz; Sr += Fx * rx + Fy * ry + Fz * rz; if (!a) kick += Fs * 0.03 + Fl * (k ? -0.05 : 0.05);
        } else { o.zl = o.zs = 0; o.slip = 0; o.side = 0; }
        o.load = N; o.srf = srf;
        // Wheel spin
        o.om += (drive[i] - Fl * P.R - (o.on ? 0 : o.om * 0.4)) / P.wheelI * dt;
        let br = pedal * P.brakes[a]; if (speed > 3 && o.on) br *= clamp(1 - (1 - Math.abs(o.om * P.R) / speed - 0.07) / 0.09, 0.1, 1); // anti-lock brakes ease off as the wheel starts to lag
        if (inp.hand && a) br = Math.max(br, 3400); if (!inp.throttle && !inp.brake && speed < 0.4) br = Math.max(br, 700);
        const lose = br / P.wheelI * dt, was = o.om; o.om = Math.abs(o.om) <= lose ? 0 : o.om - Math.sign(o.om) * lose; o.spin += o.om * dt;
        // Turning effort and braking push back on the frame, through the links
        const grab = (was - o.om) / dt * P.wheelI, td = drive[i] - grab; B.T[0] += Hrx * td; B.T[1] += Hry * td; B.T[2] += Hrz * td;
      }
      // The prop shaft twists a live axle one way and the frame the other, which lifts one rear wheel under hard gas in low gear
      if (!S.ifs) { const t = clamp(pull / (P.final) * 0.8, -4000, 4000), H = U[0]; H.T[0] += bx * t; H.T[1] += by * t; H.T[2] += bz * t; B.T[0] -= bx * t; B.T[1] -= by * t; B.T[2] -= bz * t; }
      // How hard this axle is working: twist in its shafts, and the blow coming up through the wheels, each against what it can take
      const bent = S.ifs ? 1 - 0.35 * Math.abs(c.steer) / P.steer : 1, twist = Math.max(Math.abs(drive[a * 2]), Math.abs(drive[a * 2 + 1])) / (S.shaft * bent), blow = Math.max(Fu / S.blow, Math.abs(Sr) / (S.blow * 0.75), Math.max(wh[a * 2].load, wh[a * 2 + 1].load) / (S.blow * 0.66));
      const f = Math.min(1, dt * 30), T = c.work[a]; T[0] += (twist - T[0]) * Math.min(1, dt * 12); T[1] += (blow - T[1]) * f; const now = Math.max(T[0], T[1]);
      c.stress[a] = Math.max(now, c.stress[a] - dt * 1.6); c.peak[a] = Math.max(c.peak[a], now);
      if (c.wear && now > 1 && !c.broken[a]) { c.health[a] -= ((now - 1) * (T[1] > T[0] ? 7 : 1.1) + 0.05) * dt; if (c.health[a] <= 0) { c.health[a] = 0; c.broken[a] = true; c.events.push({ type: 'break', axle: a, why: T[1] > T[0] ? 'blow' : 'twist' }); } }
      for (const o of U) o.was = [o.vx, o.vy, o.vz];
    }
    c.kick += (kick / 900 - c.kick) * Math.min(1, dt * 25); // what the road says to the steering wheel

    // --- Air, water ---
    const vv = Math.hypot(B.vx, B.vy, B.vz), air = 0.62 * P.cda * vv + (c.inFord ? 260 * Math.min(vv, 9) : 0); B.F[0] -= B.vx * air; B.F[1] -= B.vy * 0.6 * vv; B.F[2] -= B.vz * air;

    // --- Jolt moves the truck ---
    solid.step(dt); c.x = B.x; c.y = B.y; c.z = B.z; c.q = B.q; c.vx = B.vx; c.vy = B.vy; c.vz = B.vz; c.wx = B.wx; c.wy = B.wy; c.wz = B.wz;
    const ax = (B.vx - vx0) / dt, ay = (B.vy - vy0) / dt, az = (B.vz - vz0) / dt; c.gf = -(ax * bx + ay * by + az * bz) / G; c.gs = (ax * rx + ay * ry + az * rz) / G; c.scrape *= 1 - dt * 6; c.hurt = Math.max(0, c.hurt - dt); c.hung = Math.max(0, c.hung - dt * 2);
    for (const [v, up, slide, fresh, small] of solid.hits) { if (small) { if (fresh && v > 0.8) c.scrape = Math.max(c.scrape, 0.3); continue; } if (fresh && v > 1.3 && up < 0.75 && !c.hurt) { c.events.push({ type: 'hit', v }); c.hurt = 0.5; } if (up > 0.5) c.hung = Math.min(1, c.hung + dt * 4); c.scrape = Math.max(c.scrape, clamp(slide / 3, 0, 1)); } solid.hits.length = 0; // knocks, scraping, and sitting on the belly
    c.vf = vf; c.vl = vl; c.slip = slipMax; c.down = down; c.upright = B.uy; c.yaw = Math.atan2(B.bx, B.bz); c.pitch = Math.asin(clamp(-B.by, -1, 1)); c.roll = Math.atan2(B.ry, B.uy);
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
    // Lockers go in steps: rear first, then rear and front. A number asks for a step, true for all of them.
    const top = P.lockLow && !c.low || !P.lockLow && (c.mode === '2H' || Math.abs(c.vf) > 9) ? 0 : P.lockers.length; c.lockN = inp.lock === false ? 0 : typeof inp.lock === 'number' ? Math.min(inp.lock, top) : Math.min(top, P.lockers.length); c.lock = c.lockN > 0; c.lockC = !!P.centre && (c.low || inp.lock !== false && inp.lock !== 0);
    c.swayOff = !!P.swayOff && inp.swayOff !== false && c.low && Math.abs(c.vf) < 8.5;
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
    w.solid.around(c.s);
  }
  // Tyre pressure, changed standing still
  function setPsi(c, psi) { if (Math.abs(c.vf) > 0.6) return 'slow'; c.psi = clamp(psi, c.sp.tyre.floor, c.sp.tyre.road); return ''; }
  // Crawl control: holds a set walking pace with gas and brakes, uphill and down, while the driver only steers. Low range only.
  const CRAWL = [0.45, 0.8, 1.3];
  function crawl(c, inp, n, dt) {
    if (!n || !c.low) { c.cc = 0; return inp; } const want = CRAWL[n - 1], e = want - c.vf, strain = Math.max(c.stress[0], c.stress[1]), ease = clamp((1.05 - strain) * 4, 0.1, 1);
    // Aim at a gentle change of speed, not at the speed itself, or it surges on hills
    const now = (c.vf - (c.cv ?? c.vf)) / dt; c.cv = c.vf; c.ca = (c.ca || 0) + (now - (c.ca || 0)) * Math.min(1, dt * 5);
    const push = clamp(e * 0.9, -0.7, 0.45) - c.ca * 0.9; c.cc = clamp(c.cc + push * dt * (e > 0 ? 0.7 : 1), 0, 0.9) * (ease < 1 ? 1 - dt * 1.8 : 1);
    return { ...inp, throttle: clamp(c.cc + e * 0.16 - c.ca * 0.12, 0, 0.9) * ease, brake: clamp((-e - 0.15) * 1.1, 0, 0.7) };
  }
  // A careful driver, for the tests. skill scales how hard it corners.
  function autopilot(c, skill = 1, how = {}) {
    const w = c.w, v = Math.max(0, c.vf), p = w.at(c.s + 4.5 + v * 0.5), tries = w.obs.length && c.apTry && Math.abs(c.s - c.apAt) < 6 ? c.apTry : 0, side = w.obs.length ? w.line(c.s + 3) + [0, 0.35, -0.35][tries % 3] : 0, dx = p.x + Math.cos(p.t) * side - c.x, dz = p.z - Math.sin(p.t) * side - c.z, sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), f = -dx * sn - dz * cs, r = dx * cs - dz * sn;
    const steer = clamp(Math.atan2(-r, f) * 2.6, -1, 1), P = c.sp, quick = P.lowBelow > 8;
    if (c.apBack > 0) { c.apBack--; c.apI = 0; const calm = w.obs.length && !how.blind; return { throttle: 0, brake: calm ? clamp(0.32 + (c.vf + 0.7) * 0.8, 0, 0.6) * clamp((0.95 - Math.max(...c.stress)) * 3, 0.1, 1) : 1, steer: calm ? 0 : -steer, hand: false, mode: c.mode, lock: how.lock ?? P.lockers.length }; }
    c.apStuck = Math.abs(c.vf) < 0.35 ? (c.apStuck || 0) + 1 : 0; if (c.apStuck > 260) { c.apStuck = 0; c.apBack = 200; c.apTry = tries + 1; c.apAt = c.s; } // back up, then try another line with a little more pace
    let lim = w.obs.length ? 7 : 40, low = false; const back = '4H';
    for (let d = 0; d < 80; d += 4) { const k = Math.abs(w.at(c.s + d).k), vc = Math.sqrt(0.62 * G * skill / Math.max(k, 0.003)); lim = Math.min(lim, Math.sqrt(vc * vc + 2 * 4.2 * d)); }
    for (const z of w.zones) { if (c.s < z.s1 + (w.obs.length ? P.Lr + 1 : 0) && c.s > z.s0 - 70) { const d = Math.max(0, z.s0 - c.s - (w.obs.length ? P.Lf + 1 : 0)), q = z.v * (z.low || w.obs.length ? (quick || w.obs.length ? (w.obs.length ? skill : 1) : 0.75) : Math.sqrt(skill)); lim = Math.min(lim, Math.sqrt(q * q + 2 * 3.6 * d));
      if (z.low && z.kind !== 'climb' && (quick || z.kind === 'rocks' || w.obs.length)) { if (c.s > z.s0 - 11) low = true; if (!quick && !c.low && !how.mode) lim = Math.min(lim, Math.sqrt(P.lowBelow ** 2 * 0.6 + 2 * 3.2 * Math.max(0, z.s0 - 9 - c.s))); } } }
    if (tries) lim *= 1.2; if (c.low && !low && !quick) lim = Math.min(lim, P.lowBelow * 0.8); // ease off to change back up
    const e = lim - v; c.apI = clamp((c.apI || 0) + e * 0.0035, 0, w.obs.length ? 0.75 : 0); if (e < -0.8) c.apI *= 0.97;
    const strain = Math.max(c.stress[0], c.stress[1]), ease = w.obs.length && !how.blind ? clamp((1.02 - strain) * 3, 0.15, 1) : 1; if (ease < 1) c.apI *= 0.985; // a careful driver watches the axle gauge
    const spin = w.obs.length && !how.blind ? clamp(1.25 - c.slip / 4, 0.3, 1) : 1; if (spin < 1) c.apI *= 0.99; // and does not let the tyres spin away
    return { throttle: ease * spin * clamp(e * (w.obs.length ? 0.22 : 0.7) + c.apI, 0, how.gas || 1), brake: clamp((-e - (c.low ? 0.25 : 0.6)) * 0.5, 0, 1), steer, hand: false, mode: how.mode || (low ? '4L' : c.low && Math.abs(c.vf) > P.lowBelow ? '4L' : back), lock: how.lock ?? (tries ? P.lockers.length : w.obs.length || low || !P.centre ? 1 : 0) }; // on a fast road the centre stays open, or the front pushes wide
  }
  root.Car = { create, place, step, setMode, setPsi, crawl, CRAWL, autopilot };
})(typeof module === 'object' ? module.exports : window);
