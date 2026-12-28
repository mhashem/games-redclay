// The 4x4's looks: bodywork, cabin, and the running gear that moves with the simulation (axles, coils, dampers, links).
(function () {
  const { clamp, smooth } = World, V = (x, y, z) => new THREE.Vector3(x, y, z);
  function build(env, noiseT, tex) {
    const root = new THREE.Group(), body = new THREE.Group(), bins = {}, dirt = { value: 0.22 }, wet = { value: 0 };
    root.add(body);
    // Clay builds up from the sills, in corners and by chance, and dulls the paint. Streams wash some of it off.
    const muddy = (m, amount) => {
      m.envMap = env; m.onBeforeCompile = s => {
        s.uniforms.dirt = dirt; s.uniforms.wetC = wet; s.uniforms.nz = { value: noiseT };
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;varying vec3 vNo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position;vNo=normal;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;varying vec3 vNo;uniform float dirt,wetC;uniform sampler2D nz;float gD;')
          .replace('#include <color_fragment>', `#include <color_fragment>
            {float n=texture2D(nz,vP.zy*.55+vP.x*.2).g*.6+texture2D(nz,vP.zy*2.3+vP.x).a*.4;float fine=texture2D(nz,vP.zy*4.1+vP.x*2.7).a*.55+texture2D(nz,vP.zy*1.3+vP.x*.9).b*.45;
            float h=smoothstep(1.25,-.25,vP.y+(n-.5)*.7);float back=smoothstep(1.7,2.2,vP.z)*.35;
            gD=clamp((h*1.5+back+dirt*.55-.35)*(.35+dirt*1.25)*(.55+n*.9),0.,1.)*${amount.toFixed(2)};gD=smoothstep(.2,.85,gD+(fine-.5)*.26*smoothstep(.05,.4,gD));
            gD=max(gD,dirt*.35*smoothstep(.5,1.,vNo.y)*n*${amount.toFixed(2)});
            diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.25,.12,.06),vec3(.34,.18,.095),fine)*(1.-.45*wetC),gD*.93);}`)
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(roughness,mix(.95,.4,wetC),gD);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metalness*(1.-gD);');
        if (m.isMeshPhysicalMaterial) s.fragmentShader = s.fragmentShader.replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>').replace('material.clearcoat = clearcoat;', 'material.clearcoat = clearcoat*(1.-gD);');
      }; return m;
    };
    const std = (color, roughness, metalness = 0, more = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...more });
    const mats = {
      paint: muddy(new THREE.MeshPhysicalMaterial({ color: '#d08a10', roughness: .5, metalness: .05, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.25 }), 1),
      roof: muddy(new THREE.MeshPhysicalMaterial({ color: '#d9d2bd', roughness: .5, clearcoat: .8, clearcoatRoughness: .12, envMapIntensity: .8 }), .55),
      trim: muddy(std('#161715', .78), .9), rubber: muddy(std('#121211', .93), .95), frame: muddy(std('#1b1a18', .7, .2), 1.05),
      steel: muddy(std('#8d8f8c', .42, .85), .8), rim: muddy(std('#a9aaa5', .38, .8), .9), coil: muddy(std('#a3271a', .5, .1), .5), damper: muddy(std('#c9a42a', .4, .2), .5),
      chrome: std('#d0d2d0', .12, 1, { envMap: env }), red: std('#7c0d08', .22, 0, { envMap: env, emissive: '#ff1c08', emissiveIntensity: .12 }), amber: std('#c4570d', .22, 0, { envMap: env }), lamp: std('#e9ecec', .1, .2, { envMap: env }),
      seam: std('#070706', 1), seat: std('#3a332a', .95), skin: std('#8a5a3f', .8), shirt: std('#5d6b52', .95), green: muddy(std('#3d4a2b', .75), .5), canvasM: muddy(std('#7d6d4a', .98), .4),
      glass: new THREE.MeshPhysicalMaterial({ color: '#0c1512', roughness: .05, metalness: 0, transparent: true, opacity: .74, envMap: env, envMapIntensity: 1.9, clearcoat: 1, clearcoatRoughness: .03, depthWrite: false })
    };
    const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
    const add = (g, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { g = g.index ? g.toNonIndexed() : g; g.applyMatrix4(M4.compose(V(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), V(1, 1, 1))); (bins[mat] ||= []).push(g); };
    // Box with softened edges, so they catch the light like pressed steel
    const box = (w, h, d, mat, x, y, z, rx, ry, rz, r) => {
      r = Math.min(r ?? .018, w / 2.01, h / 2.01, d / 2.01); const n = r > .004 ? 5 : 1, g = new THREE.BoxGeometry(w, h, d, n, n, n);
      if (n > 1) { const p = g.attributes.position, nn = g.attributes.normal, H = [w / 2 - r, h / 2 - r, d / 2 - r], f = [w / 2, h / 2, d / 2]; for (let i = 0; i < p.count; i++) { const a = [p.getX(i), p.getY(i), p.getZ(i)], c = a.map((v, k) => { const t = Math.round((v / f[k] + 1) / 2 * n); return t === 0 ? -f[k] : t === n ? f[k] : t === 1 ? -H[k] - r * .3 : t === n - 1 ? H[k] + r * .3 : v; }), q = c.map((v, k) => clamp(v, -H[k], H[k])), o = c.map((v, k) => v - q[k]), l = Math.hypot(...o) || 1; p.setXYZ(i, q[0] + o[0] / l * r, q[1] + o[1] / l * r, q[2] + o[2] / l * r); nn.setXYZ(i, o[0] / l, o[1] / l, o[2] / l); } }
      add(g, mat, x, y, z, rx, ry, rz);
    };
    const cyl = (r1, r2, h, mat, x, y, z, rx, ry, rz, n = 18) => add(new THREE.CylinderGeometry(r1, r2, h, n), mat, x, y, z, rx, ry, rz);
    const rod = (a, b, r, mat, n = 8) => { const d = V(...b).sub(V(...a)), l = d.length(), g = new THREE.CylinderGeometry(r, r, l, n); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); add(g, mat, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); };
    const tube = (pts, r, mat, n = 24) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p))), n, r, 8), mat);
    const HP = Math.PI / 2;
    const slab = (pts, w, mat, bevel, bend) => {
      const s = new THREE.Shape(); pts(s); const g = new THREE.ExtrudeGeometry(s, { depth: w - bevel * 2, bevelEnabled: true, bevelSize: bevel * .75, bevelThickness: bevel, bevelSegments: 5, curveSegments: 22 });
      g.translate(0, 0, -(w - bevel * 2) / 2); g.rotateY(HP); if (bend) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * bend(p.getY(i), p.getZ(i))); } add(soft(g, 34), mat);
    };
    // Smooth normals across gentle angles, keep sharp ones sharp
    function soft(g, deg) {
      g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, n = p.count, F = [], map = new Map(), lim = Math.cos(deg / 57.3), a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0);
      for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); const f = b.clone().cross(c); F.push(f); for (let k = 0; k < 3; k++) { const key = [p.getX(i + k), p.getY(i + k), p.getZ(i + k)].map(v => Math.round(v * 2000)).join(); if (!map.has(key)) map.set(key, []); map.get(key).push(i / 3); } }
      const U = F.map(f => f.clone().normalize()), out = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const key = [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 2000)).join(), t = i / 3 | 0, s = V(0, 0, 0); for (const k of map.get(key)) if (U[k].dot(U[t]) > lim) s.add(F[k]); s.normalize().toArray(out, i * 3); }
      g.setAttribute('normal', new THREE.BufferAttribute(out, 3)); return g;
    }
    const merge = list => { const P = [], N = []; for (const g of list) { P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return g; };
    const flush = to => { for (const k in bins) { const m = new THREE.Mesh(merge(bins[k]), mats[k]); m.castShadow = k !== 'glass'; m.receiveShadow = true; if (k === 'glass') m.renderOrder = 3; to.add(m); delete bins[k]; } };

    // ---- Bodywork ----
    const tum = (y) => 1 - .15 * Math.max(0, y - .93); // cabin leans in towards the roof
    slab(s => { const r = .6, cy = -.06, a = Math.asin((.13 - cy) / r); s.moveTo(-2.03, .2); s.lineTo(-2.06, .9); s.lineTo(.8, .93); s.quadraticCurveTo(1.6, .92, 2.02, .82); s.lineTo(2.08, .66); s.lineTo(2.06, .13); s.lineTo(1.4 + r * Math.cos(a), .13); s.absarc(1.4, cy, r, a, Math.PI - a, false); s.lineTo(-1.4 + r * Math.cos(a), .13); s.absarc(-1.4, cy, r, a, Math.PI - a, false); s.lineTo(-2.03, .2); }, 1.74, 'paint', .05, y => 1 - .035 * smooth(.55, .1, y) - .02 * smooth(.8, .95, y));
    // Cabin: pillars, header and gutter around open windows, so the interior shows
    const pil = (z0, y0, z1, y1, w, d) => { for (const e of [-1, 1]) { const x0 = .81 * tum(y0), x1 = .81 * tum(y1), dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, l = Math.hypot(dx, dy, dz), g = new THREE.BoxGeometry(w, l, d), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(dx * e, dy, dz).normalize()); g.applyQuaternion(q); add(g, 'paint', e * (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); } };
    pil(-.72, .92, -.2, 1.62, .06, .08); pil(.38, .92, .4, 1.62, .06, .1); pil(1.16, .92, 1.16, 1.62, .06, .1); pil(1.96, .92, 1.9, 1.62, .07, .16);
    for (const e of [-1, 1]) { box(.05, .07, 2.14, 'paint', e * .735, 1.6, .85); box(.03, .05, 2.75, 'paint', e * .818, .925, .62); }
    box(1.5, .07, .1, 'paint', 0, 1.6, 1.9); box(1.5, .07, .08, 'paint', 0, 1.6, -.2); box(1.62, .1, .08, 'paint', 0, .94, 1.99); box(1.6, .05, .1, 'trim', 0, .94, -.72);
    slab(s => { s.moveTo(-2.02, 1.62); s.quadraticCurveTo(-2.03, 1.7, -1.9, 1.715); s.lineTo(.05, 1.72); s.quadraticCurveTo(.2, 1.71, .24, 1.62); }, 1.55, 'roof', .045);
    for (let i = -2; i <= 2; i++) box(.05, .012, 1.9, 'roof', i * .25, 1.728, .9);
    // Glass
    for (const e of [-1, 1]) { const g = (z0, z1, zt0, zt1) => { const x0 = .812 * tum(.95), x1 = .812 * tum(1.57), q = new THREE.BufferGeometry(), v = [[e * x0, .95, z0], [e * x0, .95, z1], [e * x1, 1.57, zt1], [e * x1, 1.57, zt0]], o = e > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]; q.setAttribute('position', new THREE.Float32BufferAttribute(o.flatMap(i => v[i]), 3)); q.computeVertexNormals(); add(q, 'glass'); }; g(-.68, .34, -.2, .36); g(.42, 1.12, .44, 1.12); g(1.2, 1.88, 1.2, 1.84); }
    { const pane = (w0, w1, y0, y1, z0, z1, back) => { const q = new THREE.BufferGeometry(), v = [[-w0, y0, z0], [w0, y0, z0], [w1, y1, z1], [-w1, y1, z1]], o = back ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]; q.setAttribute('position', new THREE.Float32BufferAttribute(o.flatMap(i => v[i]), 3)); q.computeVertexNormals(); add(q, 'glass'); }; pane(.75, .69, .96, 1.57, 2.0, 1.94, true); pane(.77, .7, .94, 1.58, -.74, -.24, false); }
    // Rubber seals, shut lines, handles
    for (const e of [-1, 1]) {
      for (const [z, y0, y1] of [[-.62, .2, .92], [.4, .16, .92], [1.0, .62, .92]]) box(.008, y1 - y0, .012, 'seam', e * .866, (y0 + y1) / 2, z, 0, 0, 0, 0);
      box(.008, .012, 1.4, 'seam', e * .86, .17, .1, 0, 0, 0, 0); box(.014, .05, 3.9, 'trim', e * .87, .52, 0);
      for (const z of [.22, .86]) { box(.02, .05, .19, 'seam', e * .866, .76, z); box(.035, .026, .17, 'trim', e * .885, .765, z); }
      for (const z of [-1.4, 1.4]) { const g = new THREE.TorusGeometry(.635, .075, 8, 26, Math.PI * .96); g.scale(1, 1, 1.35); add(g, 'trim', e * .895, -.05, z, 0, HP, .06 * (e > 0 ? 1 : 1)); const l = new THREE.CylinderGeometry(.62, .62, .5, 24, 1, true, 0, Math.PI); l.scale(-1, 1, 1); add(l, 'seam', e * .66, -.06, z, 0, 0, HP); }
      rod([e * .97, -.1, -.72], [e * .97, -.1, .72], .035, 'trim', 12); for (const z of [-.55, 0, .55]) rod([e * .97, -.1, z], [e * .5, .02, z], .022, 'trim');
      box(.05, .13, .2, 'trim', e * 1.02, 1.08, -.55, 0, e * -.12, 0, .03); rod([e * .84, .98, -.58], [e * .98, 1.04, -.56], .016, 'trim'); box(.012, .1, .16, 'chrome', e * 1.02, 1.08, -.447, 0, e * -.12, 0, .004);
      { const g = new THREE.PlaneGeometry(.3, .3, 1, 3); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, (.15 - p.getY(i)) ** 2 * .3); add(g, 'rubber', e * .85, -.08, 1.99); const g2 = g.clone(); g2.rotateY(Math.PI); add(g2, 'rubber', 0, 0, .004); }
      // Tail lamps in round-cornered housings
      box(.15, .4, .05, 'trim', e * .765, .66, 2.055, 0, 0, 0, .02); box(.12, .15, .05, 'red', e * .765, .76, 2.068, 0, 0, 0, .02); box(.12, .09, .05, 'amber', e * .765, .635, 2.068, 0, 0, 0, .015); box(.12, .07, .05, 'lamp', e * .765, .545, 2.068, 0, 0, 0, .015);
      cyl(.125, .125, .06, 'trim', e * .6, .62, -2.08, HP); cyl(.105, .09, .05, 'lamp', e * .6, .62, -2.1, HP); box(.1, .1, .04, 'amber', e * .79, .62, -2.06); box(.05, .06, .03, 'red', e * .62, .2, 2.24);
      // Roof rack side rails
      tube([[e * .7, 1.8, -.12], [e * .72, 1.93, -.02], [e * .72, 1.93, 1.0], [e * .72, 1.93, 1.9], [e * .7, 1.8, 1.98]], .016, 'trim', 30); rod([e * .72, 1.8, -.1], [e * .72, 1.8, 1.96], .016, 'trim'); for (let i = 0; i < 6; i++) rod([e * .72, 1.8, i * .37], [e * .72, 1.93, i * .37], .01, 'trim'); for (const z of [.1, .9, 1.7]) box(.05, .1, .06, 'trim', e * .7, 1.755, z);
    }
    for (let i = 0; i < 13; i++) box(1.44, .014, .05, 'trim', 0, 1.8, -.06 + i * .165, 0, 0, 0, .004); for (const z of [-.12, 1.98]) { rod([-.7, 1.93, z + (z < 0 ? .1 : -.08)], [.7, 1.93, z + (z < 0 ? .1 : -.08)], .016, 'trim'); }
    // Grille, bonnet, bumpers, winch
    box(1.02, .3, .05, 'trim', 0, .6, -2.075); for (let i = -4; i <= 4; i++) box(.025, .24, .03, 'steel', i * .1, .6, -2.1); box(1.1, .03, .9, 'paint', 0, .935, -1.35, .06);
    box(1.78, .2, .2, 'frame', 0, .22, -2.2, 0, 0, 0, .03); cyl(.07, .07, .5, 'steel', 0, .36, -2.2, 0, 0, HP); rod([-.42, .34, -2.28], [-.42, .62, -2.24], .026, 'frame'); rod([.42, .34, -2.28], [.42, .62, -2.24], .026, 'frame'); rod([-.42, .62, -2.24], [.42, .62, -2.24], .026, 'frame');
    // Tailgate, rear bar, recovery points, tow hitch
    box(.012, .72, .01, 'seam', -.66, .55, 2.06, 0, 0, 0, 0); box(.012, .72, .01, 'seam', .66, .55, 2.06, 0, 0, 0, 0); box(1.32, .012, .01, 'seam', 0, .2, 2.05, 0, 0, 0, 0); box(1.32, .012, .01, 'seam', 0, .905, 2.062, 0, 0, 0, 0);
    box(1.04, .1, .022, 'paint', .06, .81, 2.066, 0, 0, 0, .01); box(1.04, .16, .022, 'paint', .06, .33, 2.052, 0, 0, 0, .01); box(.2, .07, .03, 'trim', .3, .7, 2.075, 0, 0, 0, .012); box(.17, .03, .05, 'chrome', .3, .7, 2.09, 0, 0, 0, .01); for (const y of [.35, .78]) box(.05, .09, .05, 'trim', -.71, y, 2.08, 0, 0, 0, .012);
    box(1.44, .02, 2.0, 'seat', 0, 1.6, .86, 0, 0, 0, 0); box(.02, .52, 2.9, 'seat', .79, .66, .5, 0, 0, 0, 0); box(.02, .52, 2.9, 'seat', -.79, .66, .5, 0, 0, 0, 0); box(1.5, .4, .02, 'seat', 0, .72, 1.98, 0, 0, 0, 0);
    box(1.8, .15, .17, 'frame', 0, .13, 2.15, 0, 0, 0, .025); box(1.5, .012, .12, 'steel', 0, .21, 2.15, 0, 0, 0, .004); box(.09, .09, .16, 'frame', 0, .03, 2.2); for (const x of [-.55, .55]) { const g = new THREE.TorusGeometry(.045, .014, 8, 16); add(g, 'coil', x, .09, 2.27, 0, HP); box(.05, .07, .05, 'frame', x, .12, 2.24); }
    tube([[-.5, .02, .4], [-.62, .0, 1.2], [-.6, .1, 1.7], [-.62, .02, 2.2]], .034, 'steel', 24); cyl(.1, .1, .5, 'steel', -.42, .0, .5, HP);
    // Snorkel, aerial, ladder, wiper, high brake lamp
    tube([[.88, .74, -1.1], [.93, .86, -.86], [.885, 1.2, -.55], [.83, 1.68, -.24]], .036, 'trim', 26); box(.09, .17, .1, 'trim', .83, 1.76, -.24, 0, 0, 0, .03); rod([-.84, .93, -1.35], [-.9, 2.35, -1.12], .005, 'trim', 5);
    for (const x of [.5, .68]) tube([[x, .36, 2.09], [x, .95, 2.13], [x, 1.62, 2.06], [x, 1.8, 1.96]], .012, 'trim', 20); for (let i = 0; i < 5; i++) rod([.5, .48 + i * .27, 2.112 - (i > 2 ? (i - 2) * .02 : 0)], [.68, .48 + i * .27, 2.112 - (i > 2 ? (i - 2) * .02 : 0)], .01, 'trim');
    rod([-.05, .98, 2.03], [-.4, 1.32, 1.995], .008, 'seam', 5); box(.3, .025, .03, 'red', -.1, 1.625, 1.965);
    // Roof load: jerry cans, crate, bedroll, light bar
    for (const x of [.52, .33]) { box(.16, .42, .32, 'green', x, 2.03, 1.55, 0, 0, 0, .035); box(.17, .05, .22, 'trim', x, 2.03, 1.55); cyl(.03, .03, .05, 'trim', x, 2.26, 1.64); box(.03, .025, .2, 'green', x, 2.265, 1.52); }
    box(.62, .3, .44, 'trim', -.26, 1.97, 1.5, 0, 0, 0, .03); box(.64, .06, .46, 'trim', -.26, 2.14, 1.5, 0, 0, 0, .02); for (const x of [-.42, -.1]) box(.035, .345, .47, 'canvasM', x, 1.985, 1.5, 0, 0, 0, .004);
    cyl(.14, .14, 1.05, 'canvasM', 0, 1.95, .8, 0, 0, HP, 22); for (const x of [-.3, .3]) cyl(.146, .146, .035, 'trim', x, 1.95, .8, 0, 0, HP, 22);
    box(1.16, .08, .07, 'trim', 0, 1.99, -.1, 0, 0, 0, .02); box(1.1, .05, .02, 'lamp', 0, 1.99, -.14, 0, 0, 0, .005);
    // Cabin interior
    box(1.5, .06, 2.7, 'seam', 0, .42, .62); box(1.5, .3, .3, 'seat', 0, .84, -.6, 0, 0, 0, .06); for (const x of [-.38, .38]) { box(.46, .14, .48, 'seat', x, .6, .12, 0, 0, 0, .05); box(.44, .62, .13, 'seat', x, .92, .38, .14, 0, 0, .05); box(.25, .16, .09, 'seat', x, 1.32, .44, .1, 0, 0, .04); } box(1.26, .56, .13, 'seat', 0, .88, 1.2, .14, 0, 0, .05); for (const x of [-.4, .4]) box(.24, .15, .08, 'seat', x, 1.24, 1.26, .1, 0, 0, .035);
    { const g = new THREE.SphereGeometry(.115, 16, 12); g.scale(.86, 1.12, 1); add(g, 'skin', -.38, 1.38, .22); cyl(.125, .135, .09, 'canvasM', -.38, 1.475, .22); box(.2, .015, .13, 'canvasM', -.38, 1.44, .1); box(.42, .5, .22, 'shirt', -.38, .96, .24, .1, 0, 0, .09); rod([-.56, 1.08, .2], [-.5, .98, -.2], .05, 'shirt'); rod([-.2, 1.08, .2], [-.28, .98, -.2], .05, 'shirt'); add(new THREE.TorusGeometry(.18, .015, 8, 24), 'trim', -.38, .98, -.26, -.45); }
    // Ladder frame, gearbox, tank
    for (const e of [-1, 1]) box(.08, .13, 4.0, 'frame', e * .42, .08, 0, 0, 0, 0, .01); for (const z of [-1.95, -.9, 0, .9, 1.95]) box(.84, .08, .1, 'frame', 0, .07, z); box(.42, .3, .6, 'frame', 0, .1, -.9, 0, 0, 0, .06); box(.34, .26, .5, 'frame', .04, .06, -.2, 0, 0, 0, .06); box(.5, .24, .62, 'frame', .12, .08, 1.0, 0, 0, 0, .05);
    flush(body);
    { const c = document.createElement('canvas'); c.width = 512; c.height = 140; const g = c.getContext('2d'); g.fillStyle = '#e9e6da'; g.fillRect(0, 0, 512, 140); g.strokeStyle = '#1a1a18'; g.lineWidth = 7; g.strokeRect(9, 9, 494, 122); g.fillStyle = '#1a1a18'; g.font = '700 92px "Saira Condensed",sans-serif'; g.textAlign = 'center'; g.fillText('RED CLAY', 256, 103); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = new THREE.Mesh(new THREE.PlaneGeometry(.44, .12), std('#ffffff', .5, 0, { map: t })); m.position.set(.18, .13, 2.243); body.add(m); }

    // ---- Wheels: mud-terrain tyres on steel rims ----
    const tyre = side => {
      const prof = [[.235, -.105], [.27, -.13], [.33, -.148], [.39, -.15], [.425, -.138], [.437, -.115], [.44, -.05], [.44, .05], [.437, .115], [.425, .138], [.39, .15], [.33, .148], [.27, .13], [.235, .105]].map(p => new THREE.Vector2(...p));
      add(new THREE.LatheGeometry(prof, 44), 'rubber', 0, 0, 0, 0, 0, HP);
      const lug = (w, h, d, x, a, tw, y = .442, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.rotateY(tw); g.rotateZ(rz); g.translate(x, y, 0); g.rotateX(a); add(g, 'rubber'); };
      for (let i = 0; i < 24; i++) { const a = i / 24 * 6.2832; lug(.075, .034, .062, -.032, a, .5); lug(.075, .034, .062, .036, a + .13, .5); for (const e of [-1, 1]) { lug(.062, .036, i % 2 ? .072 : .056, e * .112, a + (e > 0 ? .13 : 0), 0); lug(.012, .06, i % 2 ? .07 : .05, e * .147, a + (e > 0 ? .13 : 0), 0, .402, e * -.22); } }
      for (const r of [.3, .345]) add(new THREE.TorusGeometry(r, .004, 5, 44), 'rubber', side * .147, 0, 0, 0, HP);
      const o = side, rim = [[.0, .045], [.075, .05], [.1, .035], [.17, .02], [.2, .05], [.225, .085], [.24, .105], [.236, .118], [.222, .11], [.21, .06], [.205, -.1], [.24, -.108]].map(p => new THREE.Vector2(...p));
      { const g = new THREE.LatheGeometry(rim, 36); if (o > 0) add(g, 'rim', 0, 0, 0, 0, 0, -HP); else add(g, 'rim', 0, 0, 0, 0, 0, HP); }
      for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832; cyl(.026, .026, .012, 'seam', o * .034, Math.cos(a) * .142, Math.sin(a) * .142, 0, 0, HP, 12); }
      for (let i = 0; i < 6; i++) { const a = i / 6 * 6.2832; cyl(.012, .012, .03, 'steel', o * .055, Math.cos(a) * .068, Math.sin(a) * .068, 0, 0, HP, 6); } cyl(.045, .05, .07, 'trim', o * .075, 0, 0, 0, 0, HP, 16);
      cyl(.17, .17, .025, 'steel', o * -.04, 0, 0, 0, 0, HP, 24);
    };
    const axles = [0, 1].map(k => {
      const g = new THREE.Group(), z = k ? 1.4 : -1.4; g.position.set(0, -.12, z); body.add(g);
      rod([-.72, 0, 0], [.72, 0, 0], .052, 'frame', 14); { const s = new THREE.SphereGeometry(.165, 20, 14); s.scale(.8, 1, 1.05); add(s, 'frame', k ? .08 : .26, 0, 0); cyl(.13, .13, .05, 'steel', k ? .08 : .26, 0, k ? .16 : -.16, HP, 0, 0, 20); for (let i = 0; i < 8; i++) cyl(.01, .01, .02, 'steel', (k ? .08 : .26) + Math.cos(i * .785) * .11, Math.sin(i * .785) * .11, (k ? .19 : -.19), HP, 0, 0, 6); rod([(k ? .08 : .26), .02, k ? -.1 : .1], [(k ? .08 : .26), .05, k ? -.32 : .32], .05, 'frame'); }
      for (const e of [-1, 1]) { cyl(.09, .09, .02, 'frame', e * .52, .07, 0); box(.06, .1, .12, 'frame', e * .52, -.03, 0); }
      flush(g); return { g, k };
    });
    const wheels = Car.WHEELS.map(([x], i) => { const h = new THREE.Group(), s = new THREE.Group(); tyre(Math.sign(x)); flush(s); h.add(s); h.position.set(x, 0, 0); axles[i >> 1].g.add(h); return { h, s }; });
    // Spare on the tailgate
    { const sp = new THREE.Group(), t = new THREE.Group(); tyre(1); flush(t); t.rotation.y = -HP; sp.add(t); sp.position.set(-.2, .66, 2.25); sp.scale.setScalar(.9); body.add(sp); cyl(.05, .05, .2, 'frame', -.2, .66, 2.13, HP); flush(body); }
    // Parts that stretch between axle and body: coils, dampers, links, prop shafts. Each is one unit tall and gets scaled into place.
    const span = []; const link = (geo, mat, a, b, k, thin = 1) => { const m = new THREE.Mesh(geo, mats[mat]); m.castShadow = true; body.add(m); span.push({ m, a: V(...a), b: V(...b), k, thin }); };
    class Helix extends THREE.Curve { getPoint(t, o = V(0, 0, 0)) { const n = 6.5, e = Math.min(1, t * 8, (1 - t) * 8); return o.set(Math.cos(t * n * 6.2832) * .062, t, Math.sin(t * n * 6.2832) * .062); } }
    const coil = new THREE.TubeGeometry(new Helix(), 110, .0095, 6), pipe = r => { const g = new THREE.CylinderGeometry(r, r, 1, 12); g.translate(0, .5, 0); return g; }, half = (r, y0, y1) => { const g = new THREE.CylinderGeometry(r, r, y1 - y0, 14); g.translate(0, (y0 + y1) / 2, 0); return g; };
    for (const k of [0, 1]) { const z = k ? 1.4 : -1.4, s = k ? 1 : -1; for (const e of [-1, 1]) { link(coil, 'coil', [e * .52, .07, 0], [e * .5, .3, z], k); link(half(.032, 0, .56), 'damper', [e * .6, -.02, .1 * s], [e * .52, .42, z + .2 * s], k); link(half(.015, .5, 1), 'chrome', [e * .6, -.02, .1 * s], [e * .52, .42, z + .2 * s], k); link(pipe(.024), 'frame', [e * .5, -.06, 0], [e * .42, .0, z - .95 * s], k); } link(pipe(.018), 'frame', [.55, .06, .12 * s], [-.42, .1, z + .12 * s], k); link(pipe(.032), 'steel', [k ? .08 : .26, .05, -.32 * s], [.05, .06, k ? .1 : -.45], k); }
    const up = V(0, 1, 0), A = V(0, 0, 0), D = V(0, 0, 0);
    function pose(c) {
      root.position.set(c.x, c.y, c.z); root.quaternion.set(c.q[0], c.q[1], c.q[2], c.q[3]); body.position.y = -Car.P.cg;
      axles.forEach((o, k) => { const a = c.ax[k]; o.g.position.y = -.12 + a.d; o.g.rotation.z = a.t; });
      wheels.forEach((o, i) => { o.h.rotation.y = i < 2 ? c.steer : 0; o.s.rotation.x = -c.wh[i].spin; });
      for (const s of span) { const g = axles[s.k].g; A.copy(s.a).applyAxisAngle(V(0, 0, 1), g.rotation.z).add(g.position); D.copy(s.b).sub(A); const l = D.length(); s.m.position.copy(A); s.m.quaternion.setFromUnitVectors(up, D.normalize()); s.m.scale.set(1, l, 1); }
      mats.red.emissiveIntensity = c.brake > 0 && c.dir > 0 ? 2.6 : .12;
    }
    return { root, body, pose, dirt, wet, mats };
  }
  window.CarModel = { build };
})();
