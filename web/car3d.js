// The 4x4's looks: bodywork, cabin, and the running gear that moves with the simulation (axles, coils, dampers, links).
(function () {
  const { clamp, smooth } = World, V = (x, y, z) => new THREE.Vector3(x, y, z);
  function build(sp, env, noiseT) {
    const ridge = sp.id === 'ridge';
    const root = new THREE.Group(), body = new THREE.Group(), bins = {}, dirt = { value: 0.16 }, wet = { value: 0 };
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
            #ifdef SEAMS
            if(abs(vP.x)>.8&&vP.y<.752&&vP.y>-.0){float e=min(min(abs(vP.z+1.03),abs(vP.z-.17)),abs(vP.z-1.03-max(0.,.32-vP.y)*-.55));e=min(e,vP.z>-1.03&&vP.z<1.03?abs(vP.y-.022):1.);diffuseColor.rgb*=smoothstep(.0022,.0052,e)*.93+.07;}
            #endif
            diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.25,.12,.06),vec3(.34,.18,.095),fine)*(1.-.45*wetC),gD*.93);}`)
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(roughness,mix(.95,.4,wetC),gD);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metalness*(1.-gD);');
        if (m.isMeshPhysicalMaterial) s.fragmentShader = s.fragmentShader.replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>').replace('material.clearcoat = clearcoat;', 'material.clearcoat = clearcoat*(1.-gD);');
      }; return m;
    };
    const std = (color, roughness, metalness = 0, more = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...more });
    const mats = {
      paint: muddy(new THREE.MeshPhysicalMaterial({ color: '#d08a10', roughness: .5, metalness: .05, clearcoat: .8, clearcoatRoughness: .07, envMapIntensity: .62 }), 1),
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
    function wagon() {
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

    }

    // ---- Double-cab pickup, our own design to the published size of a mid-size truck ----
    function pickup() {
      // A sheet of bodywork from a formula: f(u, v) gives the point
      const sheet = (f, nu, nv, mat, flip) => { const P = [], I = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(...f(i / nu, j / nv)); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * (nu + 1) + i, q = [k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1]; I.push(...(flip ? q.reverse() : q)); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); add(g, mat); };
      const FW = -1.675, RW = 1.675, YC = -.10, RA = .515, SILL = .0, NOSE = -2.56, TAIL = 2.76;
      const top = z => z < -1.22 ? .735 - .085 * smooth(-1.22, -2.56, z) - .03 * smooth(-2.2, -2.56, z) : .755;
      const arch = z => { let y = SILL + .02 * smooth(-1.1, -2.5, z) + .05 * smooth(2.1, 2.7, z); for (const c of [FW, RW]) { const d = z - c; if (Math.abs(d) < RA) y = Math.max(y, YC + Math.sqrt(RA * RA - d * d)); } return y; };
      const wide = (z, y) => {
        let x = .925 - .16 * smooth(-1.95, -2.66, z) ** 1.4 - .012 * smooth(1.8, 2.8, z);
        x -= .075 * smooth(.16, -.06, y) + .05 * smooth(.6, .80, y); x += .014 * smooth(.40, .56, y) * (1 - smooth(.585, .60, y)); x -= .012 * smooth(.16, .30, y) * (1 - smooth(.30, .46, y));
        for (const c of [FW, RW]) { const d = Math.hypot(z - c, (y - YC) * 1.02), k = 1 - smooth(RA + .055, RA + .15, d); x += .046 * k * (1 - .55 * smooth(-.1, .75, y)); }
        return x;
      };
      const zs = []; { let z = NOSE; while (z < TAIL) { zs.push(z); const n = Math.min(Math.abs(Math.abs(z - FW) - RA), Math.abs(Math.abs(z - RW) - RA)); z += n < .1 ? .012 : .035; } zs.push(TAIL); }
      const side = (e, za, zb, up) => { const L = [za, ...zs.filter(z => z > za + .004 && z < zb - .004), zb]; sheet((u, v) => { const z = L[Math.round(u * (L.length - 1))], a = arch(z), t = v < 1 ? v : 1, y = a + (up(z) - a) * t; return [e * wide(z, y), y, z]; }, L.length - 1, 22, 'paint', e > 0); };
      const rail = () => .805;
      for (const e of [-1, 1]) {
        side(e, NOSE, 1.13, top); side(e, 1.165, TAIL, rail);
        // black arch mouldings and inner wells
        for (const c of [FW, RW]) { sheet((u, v) => { const a = Math.PI * (1.09 - 1.18 * u), r = RA + .008 + .058 * v, y = YC + Math.sin(a) * r, z = c + Math.cos(a) * r; return [e * (wide(z, Math.max(y, .0)) + .016 - .012 * Math.abs(v - .5) * 2), y, z]; }, 34, 3, 'trim', e > 0); sheet((u, v) => { const a = Math.PI * u, r = RA + .008; return [e * (.95 - .5 * v), YC + Math.sin(a) * r, c - Math.cos(a) * r]; }, 24, 2, 'seam', e < 0); sheet((u, v) => { const a = Math.PI * (1.09 - 1.18 * u), r = RA - .004; return [e * (.955 - .07 * v), YC + Math.sin(a) * r, c + Math.cos(a) * r]; }, 34, 1, 'trim', e < 0); }
        box(.05, .10, 2.02, 'trim', e * .905, -.01, .0, 0, 0, 0, .02); rod([e * .93, -.10, -.98], [e * .93, -.10, .98], .036, 'trim', 12); for (const z of [-.75, 0, .75]) rod([e * .93, -.10, z], [e * .5, .0, z], .022, 'trim');
        for (const z of [.02, .88]) { const x = wide(z, .62); box(.018, .05, .2, 'seam', e * (x - .002), .625, z); box(.034, .026, .19, 'paint', e * (x + .02), .632, z, 0, 0, 0, .012); }
        // mirrors
        box(.16, .17, .11, 'trim', e * 1.03, .86, -.9, 0, e * -.12, 0, .04); rod([e * .84, .78, -.93], [e * .98, .82, -.91], .022, 'trim'); box(.14, .14, .01, 'chrome', e * 1.03, .86, -.842, 0, e * -.12, 0, .004);
      }
      // Bonnet with a raised centre, cowl, front end
      sheet((u, v) => { const z = NOSE + .015 + (1.36) * v, x = (u * 2 - 1), w = wide(z, top(z)) - .002; return [x * w, top(z) + .055 * (1 - Math.abs(x) ** 3) * smooth(0, .12, v) + .022 * smooth(.62, .5, Math.abs(x)) * smooth(.02, .16, v) - .05 * (1 - smooth(0, .05, v)), z]; }, 40, 26, 'paint', true);
      box(1.62, .05, .2, 'trim', 0, .765, -1.14); box(1.42, .30, .07, 'trim', 0, .46, -2.58, 0, 0, 0, .03); for (let i = 0; i < 5; i++) box(1.02, .02, .03, 'seam', 0, .36 + i * .05, -2.62); box(1.04, .035, .03, 'steel', 0, .60, -2.615, 0, 0, 0, .012);
      for (const e of [-1, 1]) { box(.34, .13, .08, 'lamp', e * .69, .52, -2.55, 0, e * .24, 0, .03); box(.35, .02, .085, 'lamp', e * .69, .44, -2.555, 0, e * .24, 0, .008); box(.16, .08, .05, 'amber', e * .72, .24, -2.60, 0, e * .24, 0, .02); }
      box(1.72, .22, .16, 'trim', 0, .22, -2.56, 0, 0, 0, .05); box(1.2, .07, .2, 'steel', 0, .06, -2.48, .5, 0, 0, .02); for (const x of [-.5, .5]) { const g = new THREE.TorusGeometry(.05, .016, 8, 16); add(g, 'coil', x, .1, -2.66, 0, HP); }
      // Cab: pillars follow the glass, roof is one curved sheet
      const TW = y => .862 - .30 * Math.max(0, y - .755) - .12 * Math.max(0, y - .755) ** 2, RY = 1.305;
      const pil = (z0, z1, d, w = .05) => { for (const e of [-1, 1]) { const y0 = .75, y1 = RY, n = 5; for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, p = t => V(e * TW(y0 + (y1 - y0) * t), y0 + (y1 - y0) * t, z0 + (z1 - z0) * t), A = p(a), B = p(b), D = B.clone().sub(A), l = D.length(), g = new THREE.BoxGeometry(w, l * 1.04, d); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), D.normalize())); add(g, 'paint', (A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); } } };
      pil(-1.19, -.38, .07); pil(.17, .19, .085, .045); pil(1.06, .98, .15);
      sheet((u, v) => { const x = u * 2 - 1, z = -.42 + 1.5 * v, w = TW(RY) + .012, ed = Math.max(Math.abs(x) ** 6, Math.abs(v * 2 - 1) ** 10); return [x * w, RY + .012 + .062 * (1 - Math.abs(x) ** 2.6) * (1 - .55 * Math.abs(v * 2 - 1) ** 3) - .03 * ed, z]; }, 30, 20, 'paint', true);
      for (const e of [-1, 1]) { box(.045, .055, 1.42, 'paint', e * (TW(RY) - .008), RY - .005, .3, 0, 0, 0, .015); rod([e * .6, RY + .075, -.2], [e * .6, RY + .075, .92], .014, 'trim'); box(.03, .03, 2.2, 'trim', e * .872, .758, -.02, 0, 0, 0, .006); }
      box(1.34, .06, .06, 'paint', 0, RY - .005, -.4); box(1.34, .06, .07, 'paint', 0, RY - .01, 1.0); box(1.62, .47, .035, 'paint', 0, .53, 1.1); box(1.5, .05, .1, 'seat', 0, .775, 1.04);
      const pane = (v, out) => { const q = new THREE.BufferGeometry(), o = out ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]; q.setAttribute('position', new THREE.Float32BufferAttribute(o.flatMap(i => v[i]), 3)); q.computeVertexNormals(); add(q, 'glass'); };
      const GW = [TW(.77) + .006, TW(1.29) + .006]; for (const e of [-1, 1]) for (const [a, b, c, d] of [[-1.13, .13, -.36, .15], [.21, 1.0, .23, .92]]) pane([[e * GW[0], .77, a], [e * GW[0], .77, b], [e * GW[1], 1.29, d], [e * GW[1], 1.29, c]], e > 0);
      pane([[-.82, .775, -1.2], [.82, .775, -1.2], [.665, 1.3, -.42], [-.665, 1.3, -.42]], true); pane([[-.76, .80, 1.085], [.76, .80, 1.085], [.64, 1.28, 1.03], [-.64, 1.28, 1.03]], false); box(.012, .5, .02, 'trim', -.25, 1.04, 1.06, -.1); box(.012, .5, .02, 'trim', .25, 1.04, 1.06, -.1); box(.34, .028, .03, 'red', 0, RY + .035, 1.075);
      // Interior
      box(1.5, .06, 2.3, 'seam', 0, .1, -.05); box(1.52, .26, .34, 'seat', 0, .68, -1.0, 0, 0, 0, .06); box(1.3, .02, 1.3, 'seat', 0, RY - .03, .3, 0, 0, 0, 0); for (const e of [-1, 1]) box(.02, .6, 2.1, 'seat', e * .83, .42, 0, 0, 0, 0, 0);
      for (const x of [-.4, .4]) { box(.48, .15, .5, 'seat', x, .33, -.28, 0, 0, 0, .05); box(.47, .64, .14, 'seat', x, .67, .0, .16, 0, 0, .05); box(.27, .17, .09, 'seat', x, 1.09, .07, .1, 0, 0, .04); } box(1.34, .58, .14, 'seat', 0, .62, .84, .16, 0, 0, .05); for (const x of [-.42, .42]) box(.25, .15, .08, 'seat', x, 1.0, .92, .1, 0, 0, .035);
      { const g = new THREE.SphereGeometry(.112, 16, 12); g.scale(.86, 1.12, 1); add(g, 'skin', -.4, 1.12, -.14); cyl(.122, .13, .08, 'seam', -.4, 1.21, -.14); box(.19, .014, .12, 'seam', -.4, 1.18, -.26); box(.42, .48, .22, 'shirt', -.4, .72, -.12, .1, 0, 0, .09); rod([-.58, .82, -.15], [-.52, .72, -.54], .048, 'shirt'); rod([-.22, .82, -.15], [-.3, .72, -.54], .048, 'shirt'); add(new THREE.TorusGeometry(.185, .015, 8, 24), 'trim', -.4, .72, -.6, -.45); }
      // Bed: liner, wheel boxes, rail caps
      const BF = .262, bz0 = 1.18, bz1 = 2.71; sheet((u, v) => { const x = (u * 2 - 1) * .70; return [x, BF + .008 * Math.sign(Math.sin(u * 62)), bz0 + (bz1 - bz0) * v]; }, 90, 2, 'trim', true); for (const e of [-1, 1]) { sheet((u, v) => [e * .705, BF + (.80 - BF) * v, bz0 + (bz1 - bz0) * u], 2, 2, 'trim', e < 0); box(.2, .25, .86, 'trim', e * .61, BF + .11, RW, 0, 0, 0, .06); box(.20, .03, bz1 - bz0 + .07, 'trim', e * .79, .815, (bz0 + bz1) / 2 + .01, 0, 0, 0, .012); box(.03, .035, bz1 - bz0 - .1, 'steel', e * .68, .78, (bz0 + bz1) / 2, 0, 0, 0, .008); } box(1.42, .55, .04, 'trim', 0, .54, bz0, 0, 0, 0, .01);
      // Tailgate: pressed panel, handle, lamps
      sheet((u, v) => { const x = (u * 2 - 1), y = .235 + .575 * v, inn = smooth(.86, .82, Math.abs(x)) * smooth(.1, .15, v) * (1 - smooth(.62, .67, v)); return [x * .765, y, TAIL + .012 + .02 * smooth(.88, .94, v) * (1 - smooth(.97, 1, v)) - .016 * inn - .02 * smooth(.97, 1, Math.abs(x))]; }, 60, 34, 'paint', false); box(1.5, .54, .035, 'trim', 0, .53, TAIL - .035); box(1.52, .025, .07, 'trim', 0, .818, TAIL - .02, 0, 0, 0, .01); box(.26, .075, .02, 'trim', 0, .70, TAIL + .022, 0, 0, 0, .015); box(.2, .035, .025, 'seam', 0, .70, TAIL + .03, 0, 0, 0, .01);
      for (const e of [-1, 1]) { box(.135, .40, .10, 'trim', e * .85, .575, TAIL - .025, 0, 0, 0, .025); box(.112, .17, .09, 'red', e * .855, .67, TAIL - .008, 0, 0, 0, .022); box(.112, .075, .09, 'lamp', e * .855, .535, TAIL - .008, 0, 0, 0, .015); box(.112, .085, .09, 'red', e * .855, .445, TAIL - .008, 0, 0, 0, .018); box(.012, .42, .012, 'seam', e * .775, .55, TAIL + .006, 0, 0, 0, 0); { const g = new THREE.PlaneGeometry(.29, .27, 1, 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, (.135 - p.getY(i)) ** 2 * .4); add(g, 'rubber', e * .84, -.05, 2.26); const g2 = g.clone(); g2.rotateY(Math.PI); add(g2, 'rubber', 0, 0, .004); } }
      { const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const g = c.getContext('2d'); g.font = '700 104px "Saira Condensed",sans-serif'; g.textAlign = 'center'; g.fillStyle = '#fff'; if ('letterSpacing' in g) g.letterSpacing = '34px'; g.fillText('RIDGE', 512, 100); const t = new THREE.CanvasTexture(c), m = new THREE.Mesh(new THREE.PlaneGeometry(1.0, .125), new THREE.MeshStandardMaterial({ alphaMap: t, alphaTest: .5, color: '#1c1c1a', roughness: .6 })); m.position.set(0, .43, TAIL + .0005); body.add(m); }
      // Rear bar with steps, hitch, plate
      box(1.70, .17, .20, 'frame', 0, .10, TAIL + .03, 0, 0, 0, .04); for (const e of [-1, 1]) box(.42, .02, .2, 'trim', e * .6, .19, TAIL + .04, 0, 0, 0, .006); box(.1, .1, .24, 'frame', 0, -.03, TAIL); box(.062, .062, .02, 'seam', 0, -.03, TAIL + .125); for (const x of [-.42, .42]) { const g = new THREE.TorusGeometry(.045, .014, 8, 16); add(g, 'coil', x, .0, TAIL + .12, 0, HP); box(.05, .08, .06, 'frame', x, .03, TAIL + .09); }
      { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#e6e3d8'; g.fillRect(0, 0, 512, 256); g.strokeStyle = '#23231f'; g.lineWidth = 9; g.strokeRect(12, 12, 488, 232); g.fillStyle = '#23231f'; g.font = '700 124px "Saira Condensed",sans-serif'; g.textAlign = 'center'; g.fillText('RDG 24', 256, 172); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = new THREE.Mesh(new THREE.PlaneGeometry(.29, .145), std('#ffffff', .5, 0, { map: t })); m.position.set(.28, .10, TAIL + .1335); body.add(m); }
      // Trail kit in the bed: sports bar, boards, cans, box
      for (const e of [-1, 1]) tube([[e * .74, .82, 1.95], [e * .70, 1.02, 1.62], [e * .62, 1.17, 1.38], [e * .4, 1.20, 1.36]], .032, 'trim', 24); rod([-.42, 1.20, 1.36], [.42, 1.20, 1.36], .032, 'trim', 12); box(.92, .06, .055, 'trim', 0, 1.255, 1.35, 0, 0, 0, .02); box(.86, .038, .015, 'lamp', 0, 1.255, 1.318, 0, 0, 0, .004);
      box(.66, .32, .48, 'trim', .3, .43, 1.46, 0, 0, 0, .03); box(.68, .06, .5, 'trim', .3, .61, 1.46, 0, 0, 0, .02); for (const x of [-.52, -.33]) { box(.16, .42, .33, 'green', x, .48, 1.42, 0, 0, 0, .035); cyl(.03, .03, .05, 'trim', x, .71, 1.5); box(.03, .025, .2, 'green', x, .715, 1.38); } for (const y of [0, .045]) box(.3, .035, 1.12, 'amber', -.12, .31 + y, 2.12, 0, .06, 0, .012);
      flush(body); { const t = new THREE.Group(); tyre(1); flush(t); t.rotation.set(0, 0, HP); t.position.set(.26, .40, 2.2); t.scale.setScalar(.872); body.add(t); }
      rod([.8, .74, -1.5], [.86, 1.45, -1.32], .004, 'trim', 5);
      // Frame, engine sump, gearbox, transfer case, tank, exhaust
      for (const e of [-1, 1]) box(.075, .13, 4.9, 'frame', e * .40, .03, .15, 0, 0, 0, .01); for (const z of [-2.2, -1.0, 0, 1.0, 2.1]) box(.8, .07, .1, 'frame', 0, .02, z); box(.44, .3, .7, 'frame', 0, .06, -1.5, 0, 0, 0, .06); box(.34, .26, .8, 'frame', 0, .06, -.6, 0, 0, 0, .06); box(.42, .2, .34, 'frame', .08, .02, .0, 0, 0, 0, .05); box(.42, .22, .95, 'frame', -.12, .05, .75, 0, 0, 0, .05); box(.9, .015, .7, 'steel', 0, -.12, -1.95, -.18, 0, 0, .004);
      tube([[.34, .0, -.6], [.52, .0, .4], [.5, .02, 1.1], [.62, .12, 1.7], [.6, .02, 2.35], [.7, .0, 2.62]], .032, 'steel', 40); cyl(.1, .1, .55, 'steel', .5, .0, .72, HP);
      flush(body);
    }
    function alloy(o) {
      const rim = [[.2, .05], [.222, .075], [.243, .108], [.238, .122], [.226, .114], [.214, .06], [.205, -.1], [.24, -.108]].map(p => new THREE.Vector2(...p)), g = new THREE.LatheGeometry(rim, 40); add(g, 'rim', 0, 0, 0, 0, 0, o > 0 ? -HP : HP);
      for (let i = 0; i < 6; i++) { const a = i / 6 * 6.2832; for (const k of [-.13, .13]) { const b = new THREE.BoxGeometry(.034, .17, .03); b.translate(o * .052, .135, 0); b.rotateX(a + k); add(b, 'rim'); } cyl(.011, .011, .02, 'steel', o * .062, Math.cos(a + .5) * .055, Math.sin(a + .5) * .055, 0, 0, HP, 6); } cyl(.075, .08, .05, 'rim', o * .045, 0, 0, 0, 0, HP, 24); cyl(.034, .036, .03, 'trim', o * .072, 0, 0, 0, 0, HP, 16); cyl(.165, .165, .026, 'steel', o * -.03, 0, 0, 0, 0, HP, 28); box(.07, .1, .16, 'coil', o * -.03, .12, -.06, 0, 0, 0, .02); cyl(.2, .2, .01, 'seam', o * -.075, 0, 0, 0, 0, HP, 24);
    }

    // ---- Wheels: mud-terrain tyres on steel rims ----
    const tyre = side => {
      const prof = [[.235, -.105], [.27, -.13], [.33, -.148], [.39, -.15], [.425, -.138], [.437, -.115], [.44, -.05], [.44, .05], [.437, .115], [.425, .138], [.39, .15], [.33, .148], [.27, .13], [.235, .105]].map(p => new THREE.Vector2(...p));
      add(new THREE.LatheGeometry(prof, 44), 'rubber', 0, 0, 0, 0, 0, HP);
      const lug = (w, h, d, x, a, tw, y = .442, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.rotateY(tw); g.rotateZ(rz); g.translate(x, y, 0); g.rotateX(a); add(g, 'rubber'); };
      for (let i = 0; i < 24; i++) { const a = i / 24 * 6.2832; lug(.075, .034, .062, -.032, a, .5); lug(.075, .034, .062, .036, a + .13, .5); for (const e of [-1, 1]) { lug(.062, .036, i % 2 ? .072 : .056, e * .112, a + (e > 0 ? .13 : 0), 0); lug(.012, .06, i % 2 ? .07 : .05, e * .147, a + (e > 0 ? .13 : 0), 0, .402, e * -.22); } }
      for (const r of [.3, .345]) add(new THREE.TorusGeometry(r, .004, 5, 44), 'rubber', side * .147, 0, 0, 0, HP);
      if (ridge) alloy(side); else {
      const o = side, rim = [[.0, .045], [.075, .05], [.1, .035], [.17, .02], [.2, .05], [.225, .085], [.24, .105], [.236, .118], [.222, .11], [.21, .06], [.205, -.1], [.24, -.108]].map(p => new THREE.Vector2(...p));
      { const g = new THREE.LatheGeometry(rim, 36); if (o > 0) add(g, 'rim', 0, 0, 0, 0, 0, -HP); else add(g, 'rim', 0, 0, 0, 0, 0, HP); }
      for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832; cyl(.026, .026, .012, 'seam', o * .034, Math.cos(a) * .142, Math.sin(a) * .142, 0, 0, HP, 12); }
      for (let i = 0; i < 6; i++) { const a = i / 6 * 6.2832; cyl(.012, .012, .03, 'steel', o * .055, Math.cos(a) * .068, Math.sin(a) * .068, 0, 0, HP, 6); } cyl(.045, .05, .07, 'trim', o * .075, 0, 0, 0, 0, HP, 16);
      cyl(.17, .17, .025, 'steel', o * -.04, 0, 0, 0, 0, HP, 24); }
    };

    if (ridge) { mats.paint.defines = { ...mats.paint.defines, SEAMS: '' }; pickup(); } else wagon();
    // ---- Running gear. Solid axles are one beam; the pickup's front wheels each hang on their own pair of arms ----
    const zW = [-sp.wheelbase / 2, sp.wheelbase / 2], kR = sp.R / .46, up = V(0, 1, 0), A = V(0, 0, 0), D = V(0, 0, 0), ZA = V(0, 0, 1);
    const axles = [0, 1].map(k => {
      const g = new THREE.Group(), z = zW[k], ifs = !k && sp.front.ifs; g.position.set(0, sp.axleY, z); body.add(g); const off = ridge ? 0 : k ? .08 : .26, b = ridge ? .53 : .52;
      const diff = () => { const s = new THREE.SphereGeometry(ifs ? .135 : .165, 20, 14); s.scale(.8, 1, 1.05); add(s, 'frame', off, 0, 0); cyl(.13, .13, .05, 'steel', off, 0, k ? .16 : -.16, HP, 0, 0, 20); for (let i = 0; i < 8; i++) cyl(.01, .01, .02, 'steel', off + Math.cos(i * .785) * .11, Math.sin(i * .785) * .11, (k ? .19 : -.19), HP, 0, 0, 6); rod([off, .02, k ? -.1 : .1], [off, .05, k ? -.32 : .32], .05, 'frame'); };
      if (ifs) { const m = new THREE.Group(); diff(); flush(m); m.position.set(0, sp.axleY + .06, z); body.add(m); } // its differential is bolted to the frame
      else { rod([-.72, 0, 0], [.72, 0, 0], .052, 'frame', 14); diff(); for (const e of [-1, 1]) { cyl(.09, .09, .02, 'frame', e * b, .07, 0); box(.06, .1, .12, 'frame', e * b, -.03, 0); } flush(g); }
      return { g, k, ifs };
    });
    const wheels = sp.wheels.map(([x], i) => { const h = new THREE.Group(), s = new THREE.Group(), k = i >> 1; tyre(Math.sign(x)); flush(s); s.scale.setScalar(kR); h.add(s); if (axles[k].ifs) { h.position.set(x, sp.axleY, zW[0]); body.add(h); box(.09, .2, .1, 'frame', -Math.sign(x) * .13, 0, 0, 0, 0, 0, .03); flush(h); } else { h.position.set(x, 0, 0); axles[k].g.add(h); } return { h, s }; });
    if (!ridge) { const spare = new THREE.Group(), t = new THREE.Group(); tyre(1); flush(t); t.rotation.y = -HP; spare.add(t); spare.position.set(-.2, .66, 2.25); spare.scale.setScalar(.9); body.add(spare); cyl(.05, .05, .2, 'frame', -.2, .66, 2.13, HP); flush(body); }
    // Parts that stretch between the moving end and the body: coils, dampers, arms, shafts. One unit tall, scaled into place.
    const span = [], link = (geo, mat, a, b, on) => { const m = new THREE.Mesh(geo, mats[mat]); m.castShadow = true; body.add(m); span.push({ m, a: V(...a), b: V(...b), on }); };
    class Helix extends THREE.Curve { getPoint(t, o = V(0, 0, 0)) { const n = 6.5, e = Math.min(1, t * 8, (1 - t) * 8); return o.set(Math.cos(t * n * 6.2832) * .062, t, Math.sin(t * n * 6.2832) * .062); } }
    const coil = new THREE.TubeGeometry(new Helix(), 110, .0095, 6), pipe = r => { const g = new THREE.CylinderGeometry(r, r, 1, 12); g.translate(0, .5, 0); return g; }, half = (r, y0, y1) => { const g = new THREE.CylinderGeometry(r, r, y1 - y0, 14); g.translate(0, (y0 + y1) / 2, 0); return g; };
    for (const k of [0, 1]) {
      const z = zW[k], s = k ? 1 : -1;
      if (axles[k].ifs) { for (const i of [0, 1]) { const e = i ? 1 : -1, on = wheels[i].h; link(pipe(.026), 'frame', [-e * .15, -.10, -.02], [e * .32, -.06, z - .22], on); link(pipe(.026), 'frame', [-e * .15, -.10, .02], [e * .32, -.06, z + .26], on); link(pipe(.018), 'frame', [-e * .15, .13, 0], [e * .42, .20, z - .12], on); link(pipe(.018), 'frame', [-e * .15, .13, 0], [e * .42, .20, z + .12], on); link(coil, 'coil', [-e * .32, -.03, 0], [e * .44, .40, z], on); link(half(.034, 0, .5), 'damper', [-e * .32, -.08, 0], [e * .44, .42, z], on); link(half(.015, .45, 1), 'chrome', [-e * .32, -.08, 0], [e * .44, .42, z], on); link(pipe(.021), 'steel', [-e * .08, 0, 0], [e * .16, sp.axleY + .06, z], on); link(pipe(.013), 'steel', [-e * .14, -.05, -.14], [e * .34, -.05, z - .16], on); } continue; }
      const on = axles[k].g, b = ridge ? .53 : .52, m = ridge ? .4 : .42; for (const e of [-1, 1]) { link(coil, 'coil', [e * b, .07, 0], [e * (b - .02), ridge ? .24 : .3, z], on); link(half(.032, 0, .56), 'damper', [e * .6, -.02, .1 * s], [e * .52, ridge ? .36 : .42, z + .2 * s], on); link(half(.015, .5, 1), 'chrome', [e * .6, -.02, .1 * s], [e * .52, ridge ? .36 : .42, z + .2 * s], on); link(pipe(.024), 'frame', [e * .5, -.06, 0], [e * m, .0, z - .95 * s], on); if (ridge) link(pipe(.02), 'frame', [e * .24, .12, 0], [e * .36, .1, z - .7], on); }
      link(pipe(.018), 'frame', [.55, .06, .12 * s], [-.42, .1, z + .12 * s], on); link(pipe(.032), 'steel', [ridge ? 0 : k ? .08 : .26, .05, -.32 * s], [.05, .06, ridge ? .15 : k ? .1 : -.45], on);
    }
    function pose(c) {
      root.position.set(c.x, c.y, c.z); root.quaternion.set(c.q[0], c.q[1], c.q[2], c.q[3]); body.position.set(0, -sp.cg, sp.mid);
      axles.forEach((o, k) => { const a = c.ax[k]; if (o.ifs) for (const i of [0, 1]) { const h = wheels[i].h, d = a.d + a.t * sp.wheels[i][0]; h.position.y = sp.axleY + d; h.rotation.z = -Math.sign(sp.wheels[i][0]) * d * .22; } else { o.g.position.y = sp.axleY + a.d; o.g.rotation.z = a.t; } });
      wheels.forEach((o, i) => { o.h.rotation.y = i < 2 ? c.steer : 0; o.s.rotation.x = -c.wh[i].spin; });
      for (const s of span) { A.copy(s.a).applyAxisAngle(ZA, s.on.rotation.z).add(s.on.position); D.copy(s.b).sub(A); const l = D.length(); s.m.position.copy(A); s.m.quaternion.setFromUnitVectors(up, D.normalize()); s.m.scale.set(1, l, 1); }
      mats.red.emissiveIntensity = c.brake > 0 && c.dir > 0 ? 2.6 : .12;
    }

    return { sp, root, body, pose, paint(c) { mats.paint.color.set(c); }, dirt, wet, mats, dispose() { root.traverse(m => m.geometry?.dispose()); } };
  }
  window.CarModel = { build };
})();
