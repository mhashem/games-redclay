// The solid world, run by the Jolt physics engine.
//
//  The truck is several rigid bodies held together by joints: the body on its frame, and the axles. A live axle is one beam
//  that may only rise, fall and tilt; an independent wheel may only rise and fall. Loose rocks and branches are bodies too.
//  car.js works out the forces (tyres, springs, engine). Jolt moves everything and keeps it from passing through the
//  ground, rocks, trunks and each other. No graphics in here, so it also runs in Node for the tests.
(function (root) {
  const CDN = 'https://cdn.jsdelivr.net/npm/jolt-physics@1.1.2/dist/'; let J = null, v1, v2, r1, q1;
  // WebAssembly if the page may run it, otherwise the plain JavaScript build of the same engine
  async function load() {
    if (J) return J; let last;
    for (const f of ['jolt-physics.wasm-compat.js', 'jolt-physics.js']) try { const m = await import(typeof module === 'object' ? 'jolt-physics/dist/' + f : (root.JOLT_AT || CDN) + f).catch(e => typeof module === 'object' ? import(require('path').join(__dirname, '../node_modules/jolt-physics/dist/' + f)) : Promise.reject(e)); J = await m.default(); break; } catch (e) { last = e; }
    if (!J) throw last; v1 = new J.Vec3(); v2 = new J.Vec3(); r1 = new J.RVec3(); q1 = new J.Quat(0, 0, 0, 1); return J;
  }
  const STATIC = 0, TRUCK = 1, LOOSE = 2, spare = [];
  function machine() { // one Jolt world. They are reused, because building one is slow
    if (spare.length) return spare.pop(); const pair = new J.ObjectLayerPairFilterTable(3); for (const [a, b] of [[STATIC, TRUCK], [STATIC, LOOSE], [TRUCK, LOOSE], [LOOSE, LOOSE]]) pair.EnableCollision(a, b);
    const fixed = new J.BroadPhaseLayer(0), moving = new J.BroadPhaseLayer(1), map = new J.BroadPhaseLayerInterfaceTable(3, 2); map.MapObjectToBroadPhaseLayer(STATIC, fixed); map.MapObjectToBroadPhaseLayer(TRUCK, moving); map.MapObjectToBroadPhaseLayer(LOOSE, moving);
    const s = new J.JoltSettings(); s.mMaxBodies = 512; s.mMaxBodyPairs = 2048; s.mMaxContactConstraints = 2048; s.mMaxWorkerThreads = 0; s.mObjectLayerPairFilter = pair; s.mBroadPhaseLayerInterface = map; s.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(map, 2, pair, 3);
    const jolt = new J.JoltInterface(s); J.destroy(s); const sys = jolt.GetPhysicsSystem(), set = sys.GetPhysicsSettings(); set.mNumVelocitySteps = 8; set.mNumPositionSteps = 2; set.mPenetrationSlop = 0.005; set.mTimeBeforeSleep = 0.4; sys.SetPhysicsSettings(set); v1.Set(0, -9.81, 0); sys.SetGravity(v1); const M = { jolt, sys, bi: sys.GetBodyInterface(), hits: [] };
    // Bodywork against something solid: how fast they met, and in which direction. sys keeps the listener for good.
    const L = new J.ContactListenerJS(), met = (a, b, m, fresh) => { const A = J.wrapPointer(a, J.Body), B = J.wrapPointer(b, J.Body), t = A.GetObjectLayer() === TRUCK ? A : B.GetObjectLayer() === TRUCK ? B : null; if (!t || t.GetBroadPhaseLayer && !t.IsDynamic()) return; const n = J.wrapPointer(m, J.ContactManifold).mWorldSpaceNormal, nx = n.GetX(), ny = n.GetY(), nz = n.GetZ(), u = A.GetLinearVelocity(), ux = u.GetX(), uy = u.GetY(), uz = u.GetZ(), v = B.GetLinearVelocity(), x = ux - v.GetX(), y = uy - v.GetY(), z = uz - v.GetZ(); M.hits.push([Math.abs(x * nx + y * ny + z * nz), Math.abs(ny), Math.hypot(x, y, z), fresh, (t === A ? B : A).GetObjectLayer() === LOOSE]); };
    L.OnContactValidate = () => J.ValidateResult_AcceptAllContactsForThisBodyPair; L.OnContactAdded = (a, b, m) => met(a, b, m, true); L.OnContactPersisted = (a, b, m) => met(a, b, m, false); L.OnContactRemoved = () => { }; sys.SetContactListener(L); M.listener = L; return M;
  }
  const made = o => { const r = o.Create(); if (r.HasError()) throw new Error('Jolt: ' + r.GetError().c_str()); const s = r.Get(); s.AddRef(); J.destroy(o); return s; };
  const hull = pts => { const h = new J.ConvexHullShapeSettings(); h.mMaxConvexRadius = 0.02; for (const p of pts) { v1.Set(...p); h.mPoints.push_back(v1); } return made(h); };
  // Shapes joined into one, balanced on its own origin
  function joined(list) {
    const c = new J.StaticCompoundShapeSettings(); for (const [s, p = [0, 0, 0], q = [0, 0, 0, 1]] of list) { v1.Set(...p); q1.Set(...q); c.AddShapeShape(v1, q1, s, 0); } if (list.length === 1) { v1.Set(0, 0, 0); q1.Set(0, 0, 0, 1); c.AddShapeShape(v1, q1, list[0][0], 0); }
    const s = made(c), m = s.GetCenterOfMass(); v1.Set(-m.GetX(), -m.GetY(), -m.GetZ()); const o = new J.OffsetCenterOfMassShape(s, v1); o.AddRef(); return o;
  }
  const ANG = Math.SQRT1_2;

  function create(w, seed = 5) {
    const M = machine(), { jolt, sys, bi } = M, R = root.World.rng(seed), PATCH = 14, SIZE = 16, NS = 64, patches = new Map(); let rig = null, tick = 0;
    const body = (shape, kind, layer, mass, I, p, q, friction) => {
      r1.Set(...p); q1.Set(...q); const s = new J.BodyCreationSettings(shape, r1, q1, kind, layer); s.mFriction = friction; s.mRestitution = 0; s.mLinearDamping = 0; s.mAngularDamping = 0;
      if (mass) { s.mOverrideMassProperties = J.EOverrideMassProperties_MassAndInertiaProvided; const m = s.mMassPropertiesOverride; m.mMass = mass; v1.Set(...I); m.mInertia = J.Mat44.prototype.sScaleVec3(v1); s.mMassPropertiesOverride = m; s.mApplyGyroscopicForce = true; }
      const b = bi.CreateBody(s); J.destroy(s); bi.AddBody(b.GetID(), J.EActivation_Activate); return b;
    };
    const kill = b => { bi.RemoveBody(b.GetID()); bi.DestroyBody(b.GetID()); };
    // Position, turn and speeds of a body, as plain numbers
    const read = o => { const p = o.b.GetPosition(), q = o.b.GetRotation(); o.x = p.GetX(); o.y = p.GetY(); o.z = p.GetZ(); const x = q.GetX(), y = q.GetY(), z = q.GetZ(), k = q.GetW(); o.q[0] = x; o.q[1] = y; o.q[2] = z; o.q[3] = k; const l = o.b.GetLinearVelocity(); o.vx = l.GetX(); o.vy = l.GetY(); o.vz = l.GetZ(); const a = o.b.GetAngularVelocity(); o.wx = a.GetX(); o.wy = a.GetY(); o.wz = a.GetZ(); axes(o); };
    const axes = o => { const [x, y, z, k] = o.q; o.rx = 1 - 2 * (y * y + z * z); o.ry = 2 * (x * y + z * k); o.rz = 2 * (x * z - y * k); o.ux = 2 * (x * y - z * k); o.uy = 1 - 2 * (x * x + z * z); o.uz = 2 * (y * z + x * k); o.bx = 2 * (x * z + y * k); o.by = 2 * (y * z - x * k); o.bz = 1 - 2 * (x * x + y * y); };
    const part = b => ({ b, id: b.GetID(), x: 0, y: 0, z: 0, q: [0, 0, 0, 1], F: [0, 0, 0], T: [0, 0, 0] });

    // ---------- Loose rocks and branches lying on the trail ----------
    const loose = []; {
      const put = (kind, s, lat, r, len = 0) => { const p = w.at(s); loose.push({ kind, r, len, s, mass: kind === 'rock' ? 4.19 * r ** 3 * 0.7 * 2600 : 3.14 * r * r * len * 650, home: [p.x + Math.cos(p.t) * lat, p.z - Math.sin(p.t) * lat, R() * 6.283], x: 0, y: null, z: 0, q: [0, 0, 0, 1], F: [0, 0, 0], T: [0, 0, 0], b: null, shape: R() * 4 | 0, squash: [0.85 + 0.3 * R(), 0.68 + 0.2 * R(), 0.85 + 0.3 * R()] }); };
      if (!w.flat) {
        for (const o of w.obs) { const n = { climb: 10, rocks: 9, boulders: 9, steps: 5, drop: 10, side: 5, ruts: 3 }[o.kind] || 0; for (let i = 0; i < n; i++) put('rock', o.s + (R() * 2 - 1) * (o.half - 2), (R() * 2 - 1) * 2.9, 0.09 + 0.11 * R()); if (o.kind === 'logs' || o.kind === 'ruts' || o.kind === 'side') for (let i = 0; i < 3; i++) put('branch', o.s - o.half - 3 + R() * 6, (R() * 2 - 1) * 1.6, 0.035 + 0.03 * R(), 1.1 + R()); }
        if (!w.obs.length) for (const z of w.zones) if (z.kind === 'rocks' || z.kind === 'climb') for (let i = 0; i < 8; i++) put('rock', z.s0 + R() * (z.s1 - z.s0), (R() < 0.5 ? -1 : 1) * (1.4 + 2 * R()), 0.07 + 0.08 * R());
      }
    }
    // The points of a rock's surface, shared with the drawing
    const points = o => { const pts = [], k = root.World.rng(o.shape * 31 + 7); for (let i = 0; i < 18; i++) { const y = 1 - (i + 0.5) / 9, a = i * 2.4, c = Math.sqrt(1 - y * y), n = 0.86 + 0.24 * k(); pts.push([Math.cos(a) * c * n * o.r * o.squash[0], y * n * o.r * o.squash[1], Math.sin(a) * c * n * o.r * o.squash[2]]); } return pts; };
    function wake(o) {
      if (o.y === null) { const [x, z, t] = o.home; o.x = x; o.z = z; o.y = w.ground(x, z, o.s) + (o.kind === 'rock' ? o.r * o.squash[1] : o.r) + 0.02; o.q = o.kind === 'rock' ? [0, Math.sin(t / 2), 0, Math.cos(t / 2)] : [Math.sin(t / 2) * ANG, Math.sin(t / 2) * ANG, Math.cos(t / 2) * ANG, Math.cos(t / 2) * ANG]; }
      let s; if (o.kind === 'rock') s = joined([[hull(points(o))]]); else { s = new J.CapsuleShape(o.len / 2, o.r); s.AddRef(); } // a branch lies along its own y
      const i = o.kind === 'rock' ? Array(3).fill(0.4 * o.mass * o.r * o.r) : [o.mass * o.len ** 2 / 12, 0.5 * o.mass * o.r * o.r + 0.004, o.mass * o.len ** 2 / 12]; o.b = body(s, J.EMotionType_Dynamic, LOOSE, o.mass, i, [o.x, o.y, o.z], o.q, 0.8); s.Release(); o.b.GetMotionProperties().SetAngularDamping(1.2); o.b.GetMotionProperties().SetLinearDamping(0.2); o.id = o.b.GetID(); read(o);
    }

    // ---------- Ground with its rocks, and trunks, laid out in square patches as the truck gets near ----------
    function lay(k) {
      const mid = k * PATCH + PATCH / 2, p = w.at(mid), cs = Math.cos(p.t), sn = Math.sin(p.t), n = NS, d = SIZE / (n - 1), h = new J.HeightFieldShapeSettings(); let lo = 1e9; h.mSampleCount = n; h.mBlockSize = 4; h.mHeightSamples.resize(n * n); const at = J.getPointer(h.mHeightSamples.data()) >> 2;
      const y = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = -SIZE / 2 + i * d, b = -SIZE / 2 + j * d, x = p.x + cs * a + sn * b, z = p.z - sn * a + cs * b; y[j * n + i] = w.ground(x, z, mid - b) - 0.15 * w.wetAt(x, z); lo = Math.min(lo, y[j * n + i]); } // soft mud only holds a body up lower down
      for (let i = 0; i < n * n; i++) J.HEAPF32[at + i] = y[i] - lo; v1.Set(-SIZE / 2, 0, -SIZE / 2); h.mOffset = v1; v1.Set(d, 1, d); h.mScale = v1; const s = made(h), list = [body(s, J.EMotionType_Static, STATIC, 0, null, [p.x, lo, p.z], [0, Math.sin(p.t / 2), 0, Math.cos(p.t / 2)], 0.75)]; s.Release();
      patches.set(k, list); for (const o of loose) if (!o.b && Math.floor(o.s / PATCH) === k) wake(o);
    }
    const lift = k => { patches.get(k).forEach(kill); patches.delete(k); for (const o of loose) if (o.b && Math.floor(o.s / PATCH) === k) { kill(o.b); o.b = null; } };
    // Trunks and big rocks stand up as solid posts wherever the truck is, on the road or lost in the trees
    const posts = new Map(); let here = null;
    function stand(x, z) {
      if (here && Math.hypot(x - here[0], z - here[1]) < 3) return; here = [x, z];
      for (const [o, b] of posts) if (Math.hypot(o[0] - x, o[1] - z) > 16) { kill(b); posts.delete(o); }
      for (const dx of [-8, 8]) for (const dz of [-8, 8]) w.trunksNear(x + dx, z + dz, o => { if (posts.has(o) || Math.hypot(o[0] - x, o[1] - z) > 13) return; const c = new J.CylinderShape(2.2, o[2], 0.05); c.AddRef(); posts.set(o, body(c, J.EMotionType_Static, STATIC, 0, null, [o[0], w.height(o[0], o[1]) + 1.2, o[1]], [0, 0, 0, 1], 0.5)); c.Release(); });
    }
    const fell = () => { for (const b of posts.values()) kill(b); posts.clear(); here = null; };
    function around(s) { if (w.flat) return; if (rig) stand(rig.c.x, rig.c.z); const k = Math.floor(s / PATCH), f = s / PATCH - k; for (const e of [0, f > 0.35 ? 1 : 9, f < 0.65 ? -1 : 9]) if (e < 9 && k + e >= 0 && (k + e) * PATCH < w.LEN - PATCH && !patches.has(k + e)) lay(k + e); for (const p of [...patches.keys()]) if (Math.abs(p - k) > 2) lift(p); }

    // ---------- The truck: body, axles, joints ----------
    function truck(c) {
      scrap(); const P = c.sp, low = P.hullCG.filter(p => p[1] + P.cg < 1), high = P.hullCG.filter(p => p[1] + P.cg >= 1), belt = high.map(p => [p[0] * 1.2, 0.75 - P.cg, p[2] + (p[2] < P.mid ? -0.6 : 0.05)]), list = [[hull(low)]]; if (high.length) list.push([hull(high.concat(belt))]);
      rig = { c, parts: [], joints: [], units: [[], []] }; const add = (shape, mass, I, p, f) => { const o = part(body(shape, J.EMotionType_Dynamic, TRUCK, mass, I, p, [0, 0, 0, 1], f)); o.home = p; o.b.SetAllowSleeping(false); rig.parts.push(o); return o; };
      const D = rig.body = add(joined(list), P.sprung, P.Is, [0, 0, 0], 0.13);
      for (const a of [0, 1]) {
        const S = a ? P.rear : P.front, z = a ? P.Lr : -P.Lf, y = P.axleY - P.cg, joint = (o, x, tilt) => {
          const j = new J.SixDOFConstraintSettings(); j.mSpace = J.EConstraintSpace_LocalToBodyCOM; const rc = S.ifs ? 0 : S.rc; r1.Set(x, y + rc, z); j.mPosition1 = r1; r1.Set(0, rc, 0); j.mPosition2 = r1; v1.Set(0, 0, 1); j.mAxisX1 = v1; j.mAxisX2 = v1; v1.Set(0, 1, 0); j.mAxisY1 = v1; j.mAxisY2 = v1; // the joint's own X runs along the truck
          for (const e of ['TranslationX', 'TranslationZ', 'RotationY', 'RotationZ']) j.MakeFixedAxis(J['SixDOFConstraintSettings_EAxis_' + e]); j.SetLimitedAxis(J.SixDOFConstraintSettings_EAxis_TranslationY, -S.down - 0.07, S.up + 0.07); if (tilt) j.SetLimitedAxis(J.SixDOFConstraintSettings_EAxis_RotationX, -P.tilt, P.tilt); else j.MakeFixedAxis(J.SixDOFConstraintSettings_EAxis_RotationX);
          const k = j.Create(D.b, o.b); J.destroy(j); k.SetNumVelocityStepsOverride(14); k.SetNumPositionStepsOverride(4); sys.AddConstraint(k); rig.joints.push(k); };
        if (S.ifs) for (const e of [-1, 1]) { const s = new J.SphereShape(0.09); s.AddRef(); const o = add(joined([[s]]), S.m / 2, [S.m * 0.03, S.m * 0.03, S.m * 0.03], [e * P.track, y, z], 0.13); joint(o, e * P.track, false); rig.units[a].push(o); }
        else { const s = new J.SphereShape(S.diff.r), t = new J.CapsuleShape(P.track - 0.32, 0.05), up = S.diff.up || 0; s.AddRef(); t.AddRef(); const shape = joined([[s, [S.diff.x, up, 0]], [t, [0, up, 0], [0, 0, ANG, ANG]]]), m = shape.GetCenterOfMass(); void m; const o = add(shape, S.m, [S.m * 0.05, S.I, S.I], [0, y, z], 0.13); joint(o, 0, true); rig.units[a].push(o); }
      }
      put(c); around(c.s); return rig;
    }
    function scrap() { if (!rig) return; for (const k of rig.joints) sys.RemoveConstraint(k); for (const o of rig.parts) kill(o.b); rig = null; M.hits.length = 0; }
    // Stand the whole truck where c says it is, at rest
    function put(c) { const D = rig.body; D.q = c.q.slice(); axes(D); for (const o of rig.parts) { const [x, y, z] = o.home; r1.Set(c.x + D.rx * x + D.ux * y + D.bx * z, c.y + D.ry * x + D.uy * y + D.by * z, c.z + D.rz * x + D.uz * y + D.bz * z); q1.Set(...c.q); v1.Set(0, 0, 0); v2.Set(0, 0, 0); bi.SetPositionRotationAndVelocity(o.id, r1, q1, v1, v2); read(o); } around(c.s); }
    function step(dt) {
      const all = tick++ % 2 === 0; for (const o of rig.parts) { v1.Set(...o.F); v2.Set(...o.T); o.b.AddForce(v1); o.b.AddTorque(v2); o.F.fill(0); o.T.fill(0); }
      for (const o of loose) if (o.b && (o.F[0] || o.F[1] || o.F[2])) { v1.Set(...o.F); v2.Set(...o.T); bi.AddForceAndTorque(o.id, v1, v2, J.EActivation_Activate); o.F.fill(0); o.T.fill(0); }
      jolt.Step(dt, 1); for (const o of rig.parts) read(o); if (all) for (const o of loose) if (o.b && o.b.IsActive()) read(o);
    }
    // Highest point of anything loose under (x, z), for the tyres
    const near = (x, z, r) => loose.filter(o => o.b && Math.hypot(o.x - x, o.z - z) < r + o.len / 2);
    function top(x, z, list) {
      let best = null, h = -1e9; for (const o of list) { let cx = o.x, cy = o.y, cz = o.z, r = o.r * 0.9; if (o.len) { const l2 = o.ux * o.ux + o.uz * o.uz || 1, t = Math.max(-o.len / 2, Math.min(o.len / 2, ((x - o.x) * o.ux + (z - o.z) * o.uz) / l2)); cx += o.ux * t; cy += o.uy * t; cz += o.uz * t; r = o.r; } const d2 = (x - cx) ** 2 + (z - cz) ** 2; if (d2 >= r * r) continue; const y = cy + Math.sqrt(r * r - d2); if (y > h) { h = y; best = o; } }
      return best ? [h, best] : null;
    }
    // Force f on a body at a point in the world
    const push = (o, fx, fy, fz, px, py, pz) => { const x = px - o.x, y = py - o.y, z = pz - o.z; o.F[0] += fx; o.F[1] += fy; o.F[2] += fz; o.T[0] += y * fz - z * fy; o.T[1] += z * fx - x * fz; o.T[2] += x * fy - y * fx; };
    function reset() { fell(); for (const k of [...patches.keys()]) lift(k); for (const o of loose) o.y = null; if (rig) around(rig.c.s); }
    function dispose() { scrap(); fell(); for (const k of [...patches.keys()]) lift(k); spare.push(M); }
    return { truck, put, step, around, near, top, push, loose, points, reset, dispose, hits: M.hits, get rig() { return rig; }, count: () => sys.GetNumBodies() };
  }
  if (typeof module === 'object') root.World = require('./world.js').World;
  root.Solid = { load, create, get ready() { return !!J; } };
})(typeof module === 'object' ? module.exports : window);
