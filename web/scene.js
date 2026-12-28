// Everything around the 4x4: light, haze, sky, ground, jungle, water, dust, camera and the final film-like pass.
(function () {
  const { clamp, smooth, lerp, rng } = World, V = (x, y, z) => new THREE.Vector3(x, y, z), col = h => new THREE.Color(h);
  const SUN = V(-0.60, 0.70, 0.40).normalize();
  const glsl = v => `vec3(${v.toArray().map(n => n.toFixed(4)).join(',')})`;

  // ---------- Haze: thicker near the ground, warmer towards the sun. Replaces Three's flat fog everywhere ----------
  THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vRay;\n#endif';
  THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvRay=mvPosition.xyz*mat3(viewMatrix);\n#endif';
  THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
    varying vec3 vRay;uniform vec3 fogColor;
    vec3 hazeAt(vec3 d){float s=max(dot(d,${glsl(SUN)}),0.);return fogColor*(.86+.5*max(d.y,0.))+vec3(.85,.62,.34)*(pow(s,4.)*.45+pow(s,24.)*.5);}
    vec3 addHaze(vec3 c,vec3 ray){float l=length(ray);vec3 d=ray/max(l,.001);float dens=.0058*(1.-.55*smoothstep(-.02,.22,d.y));float f=1.-exp(-pow(l*dens,1.25));return mix(c,hazeAt(d),f);}
    #endif`;
  THREE.ShaderChunk.fog_fragment = '#ifdef USE_FOG\ngl_FragColor.rgb=addHaze(gl_FragColor.rgb,vRay);\n#endif';
  const HAZE = new THREE.Color(.62, .71, .66);

  // Normal maps are packed as R = sideways, G = cut-out or height, B = upwards
  const TBN = `vec3 bumpBy(vec3 n,vec3 vp,vec2 uv,vec2 m){vec3 a=dFdx(vp),b=dFdy(vp);vec2 s=dFdx(uv),t=dFdy(uv);vec3 p=cross(b,n),q=cross(n,a);vec3 T=p*s.x+q*t.x,B=p*s.y+q*t.y;float k=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-12));return normalize(T*(m.x*k)+B*(m.y*k)+n);}\n`;

  function noiseTexture() {
    const n = 256, d = new Uint8Array(n * n * 4), R = rng(5);
    for (let c = 0; c < 4; c++) {
      const out = new Float32Array(n * n); let amp = 1, tot = 0;
      for (let f = [4, 8, 16, 32][c]; f <= 128; f *= 2) {
        const lat = Array.from({ length: f * f }, R);
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n * f, v = y / n * f, i = Math.floor(u), j = Math.floor(v), a = smooth(0, 1, u - i), b = smooth(0, 1, v - j), i1 = (i + 1) % f, j1 = (j + 1) % f; out[y * n + x] += amp * lerp(lerp(lat[j * f + i], lat[j * f + i1], a), lerp(lat[j1 * f + i], lat[j1 * f + i1], a), b); }
        tot += amp; amp *= 0.55;
      }
      for (let i = 0; i < n * n; i++) d[i * 4 + c] = clamp((out[i] / tot - 0.5) * 1.9 + 0.5, 0, 1) * 255;
    }
    const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
  }
  const FILES = ['cards_c', 'cards_n', 'plants_c', 'plants_n', 'clay_c', 'clay_n', 'grit_c', 'mud_c', 'mud_n', 'litter_c', 'litter_n', 'moss_c', 'bark_c', 'bark_n', 'sky'];
  function load(progress) {
    const L = new THREE.TextureLoader(), out = {}; let done = 0;
    return Promise.all(FILES.map(f => new Promise((ok, no) => L.load('img/' + f + '.webp', t => { t.colorSpace = f.endsWith('_n') ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; out[f] = t; progress(++done / FILES.length); ok(); }, undefined, () => no(new Error('img/' + f)))))).then(() => out);
  }

  // ---------- Plant building ----------
  const TILE = { jac1: 0, jac2: 1, isl1: 2, isl2: 3, sml1: 4, sml2: 5, pac1: 6, pac2: 7, anth: 8, fern: 9, fernt: 10, cala: 11, palm: 12, banana: 13, grass: 14 };
  class Build {
    constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
    v(p, n, u, v, c) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.u.push(u, v); this.c.push(c.r, c.g, c.b); return this.p.length / 3 - 1; }
    static uv(tile, u, v) { const k = TILE[tile], e = .004; return [(k % 4 + e + u * (1 - 2 * e)) / 4, 1 - ((k >> 2) + e + (1 - v) * (1 - 2 * e)) / 4]; }
    // Flat photo card. t1 = its right, t2 = its up. nc = centre it is lit around
    card(c, t1, t2, w, h, tile, nc, tint, bow = 0) {
      const fwd = V(0, 0, 0).crossVectors(t1, t2), id = []; for (let y = 0; y <= 1; y++) for (let x = 0; x <= (bow ? 2 : 1); x++) { const u = bow ? x / 2 : x, q = c.clone().addScaledVector(t1, (u - .5) * w).addScaledVector(t2, (y - .5) * h).addScaledVector(fwd, bow ? (u === .5 ? bow : -bow * .4) : 0), n = q.clone().sub(nc).normalize(), k = typeof tint === 'function' ? tint(q, n) : tint; id.push(this.v(q, n, ...Build.uv(tile, u, y), k)); }
      const s = bow ? 3 : 2; for (let x = 0; x < s - 1; x++) this.i.push(id[x], id[x + 1], id[x + s + 1], id[x], id[x + s + 1], id[x + s]);
    }
    clump(o, rad, squash, cards, size, tiles, crown, R, hue) {
      for (let k = 0; k < cards; k++) {
        const y = 1 - (k + .5) / cards * 1.66, a = k * 2.4 + R(), q = Math.sqrt(Math.max(0, 1 - y * y)), dir = V(q * Math.cos(a), y, q * Math.sin(a)), c = o.clone().add(V(dir.x * rad, dir.y * rad * squash, dir.z * rad).multiplyScalar(.5 + R() * .42));
        const f = dir.clone().add(V(R() - .5, R() * .5 - .1, R() - .5).multiplyScalar(1.0)).normalize(), t1 = V(0, 1, 0).add(V(R() - .5, 0, R() - .5).multiplyScalar(.7)).cross(f).normalize(), t2 = V(0, 0, 0).crossVectors(f, t1), s = size * (.8 + R() * .45);
        const nc = o.clone().lerp(crown, .45).add(V(0, -rad * .5, 0)); this.card(c, t1, t2, s, s, tiles[k % tiles.length], nc, (p, n) => { const e = clamp(p.clone().sub(o).length() / rad, 0, 1.1), v = (.7 + .75 * e) * (.68 + .42 * smooth(-.6, .8, n.y)); return new THREE.Color(v * hue[0], v * hue[1], v * hue[2]); }, s * .1);
      }
    }
    blade(o, yaw, up, len, wide, droop, tile, tint, segs = 5, fold = .22) {
      let e = up, p = o.clone(), rows = []; const side = V(Math.cos(yaw), 0, -Math.sin(yaw));
      for (let k = 0; k <= segs; k++) { const t = k / segs, f = V(Math.sin(yaw) * Math.cos(e), Math.sin(e), Math.cos(yaw) * Math.cos(e)), n = V(0, 0, 0).crossVectors(f, side).normalize(); if (n.y < 0) n.negate(); const c = tint.clone().multiplyScalar(.75 + .7 * t), w = wide / 2; rows.push([-1, 0, 1].map(s => this.v(p.clone().addScaledVector(side, s * w).addScaledVector(n, s ? w * fold : 0), n.clone().addScaledVector(side, -s * .35).lerp(V(0, 1, 0), .25).normalize(), ...Build.uv(tile, (s + 1) / 2, t * .985), c))); p.addScaledVector(f, len / segs); e -= droop / segs * (.55 + t); }
      for (let k = 0; k < segs; k++) { const a = rows[k], b = rows[k + 1]; for (let j = 0; j < 2; j++) this.i.push(a[j], a[j + 1], b[j + 1], a[j], b[j + 1], b[j]); }
    }
    trunk(path, radii, sides, flute = 0, shade = 1) {
      let prev, len = 0; const rep = Math.max(1, Math.round(radii[0] * 6.28 / 1.3)); path.forEach((p, k) => { if (k) len += p.distanceTo(path[k - 1]); const row = []; for (let j = 0; j <= sides; j++) { const a = j / sides * 6.2832, r = radii[k] * (1 + (flute && k < 3 ? flute * Math.pow(Math.max(0, Math.cos(a * 2.5 + .6)), 2) * (1 - k * .4) : 0) + .05 * Math.sin(a * 3 + k)), n = V(Math.cos(a), 0, Math.sin(a)); const s = shade * (.55 + .45 * Math.min(1, k * .6)); row.push(this.v(p.clone().addScaledVector(n, r), n, j / sides * rep, len / 1.5, new THREE.Color(s, s, s))); } if (prev) for (let j = 0; j < sides; j++) this.i.push(prev[j], row[j + 1], prev[j + 1], prev[j], row[j], row[j + 1]); prev = row; });
    }
    geo() { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(this.i); return g; }
  }
  const raw = (s, T) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new T(a.buffer); };
  function scan(name, tint = [1, 1, 1], ao = true) {
    const o = SHAPES[name], P = raw(o.p, Int16Array), N = raw(o.n, Int8Array), U = raw(o.u, Uint16Array), n = P.length / 3, p = new Float32Array(n * 3), nn = new Float32Array(n * 3), u = new Float32Array(n * 2), c = new Float32Array(n * 3); let top = 0;
    for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { p[i * 3 + k] = P[i * 3 + k] / 32767 * o.s; nn[i * 3 + k] = N[i * 3 + k] / 127; } u[i * 2] = U[i * 2] / 65535; u[i * 2 + 1] = 1 - U[i * 2 + 1] / 65535; top = Math.max(top, p[i * 3 + 1]); }
    for (let i = 0; i < n; i++) { const s = ao ? .6 + .85 * clamp((p[i * 3 + 1] / top) * .7 + Math.hypot(p[i * 3], p[i * 3 + 2]) / o.s * .6, 0, 1) : 1; for (let k = 0; k < 3; k++) c[i * 3 + k] = s * tint[k]; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setIndex(new THREE.BufferAttribute(raw(o.i, Uint16Array), 1)); return g;
  }

  let shared = null; // one renderer for the life of the page; each course gets its own scene
  function create(canvas, w, tex, opt) {
    const renderer = shared ||= new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }), hi = !opt.mobile;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = true;
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(50, 1, .25, 700); scene.fog = new THREE.Fog(HAZE, 1, 2);
    const time = { value: 0 }, carAt = { value: new THREE.Vector4() }, noiseT = noiseTexture(); tex.sky.wrapT = THREE.ClampToEdgeWrapping; tex.sky.anisotropy = 1;

    // Sky photo, turned so its sun sits where our light comes from
    const turn = Math.atan2(SUN.z, SUN.x) / 6.28318 + .5 - .5947;
    const skyMat = env => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { map: { value: tex.sky }, nz: { value: noiseT }, fogColor: { value: HAZE } },
      vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
      fragmentShader: `#define USE_FOG\n#define varying_ray\nvarying vec3 d;uniform sampler2D map,nz;uniform vec3 fogColor;
        vec3 hazeAt(vec3 v){float s=max(dot(v,${glsl(SUN)}),0.);return fogColor*(.86+.5*max(v.y,0.))+vec3(.85,.62,.34)*(pow(s,4.)*.45+pow(s,24.)*.5);}
        void main(){vec3 v=normalize(d);float el=asin(clamp(v.y,-1.,1.))*57.29578;float u=atan(v.z,v.x)/6.28318+.5-(${turn.toFixed(5)});
        vec3 c=textureGrad(map,vec2(u,1.-clamp((90.-el)/100.8,0.,.985)),vec2(.0008,0.),vec2(0.,.0015)).rgb;c=pow(c,vec3(1.12))*1.75;
        float s=dot(v,${glsl(SUN)});c+=vec3(1.,.9,.7)*(smoothstep(.9992,.9997,s)*${env ? '0.' : '30.'}+pow(max(s,0.),180.)*1.2);
        float az=atan(v.x,-v.z);float r1=.035+.07*texture2D(nz,vec2(az*.19,.3)).r+.016*texture2D(nz,vec2(az*1.9,.6)).a;float r2=.012+.05*texture2D(nz,vec2(az*.31+.4,.7)).g+.02*texture2D(nz,vec2(az*3.1,.2)).a;
        c=mix(c,hazeAt(v),1.-smoothstep(-.02,.24,v.y)*1.);c=mix(c,mix(hazeAt(v),vec3(.05,.10,.075),.28),smoothstep(r1+.004,r1-.004,v.y));c=mix(c,mix(hazeAt(v),vec3(.03,.07,.035),.42),smoothstep(r2+.004,r2-.004,v.y));
        ${env ? 'float tr=.18+.22*texture2D(nz,vec2(az*.6,.4)).g+.1*texture2D(nz,vec2(az*3.,.8)).a;c=mix(c,vec3(.035,.06,.02)*(1.+1.6*smoothstep(-.1,.4,v.y)),smoothstep(tr+.05,tr-.05,v.y));c=mix(c,vec3(.12,.06,.03),smoothstep(-.02,-.2,v.y));' : 'c=mix(c,hazeAt(v),smoothstep(.0,-.03,v.y));'}
        gl_FragColor=vec4(c,1.);}` });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 32), skyMat(false)); sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky);
    const pg = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(); es.add(new THREE.Mesh(sky.geometry, skyMat(true))); const env = pg.fromScene(es, 0, .1, 900).texture; pg.dispose();

    const hemi = new THREE.HemisphereLight('#cfdfe2', '#6b5a30', 2.5); scene.add(hemi);
    const sun = new THREE.DirectionalLight('#ffe6c2', 8.2); sun.castShadow = true; sun.shadow.mapSize.setScalar(opt.mobile ? 1024 : 3072); const sc = sun.shadow.camera, SR = opt.mobile ? 36 : 52; sc.left = sc.bottom = -SR; sc.right = sc.top = SR; sc.near = 1; sc.far = 220; sun.shadow.bias = -.0009; sun.shadow.normalBias = .06; sun.shadow.radius = 1.6; scene.add(sun, sun.target);
    const shade = { value: new THREE.Vector3() };

    // ---------- Ground: photo-scanned laterite, gravel, mud, leaf litter and moss, blended by height ----------
    const groundMat = fine => {
      const m = new THREE.MeshStandardMaterial({ roughness: 1, envMap: env, envMapIntensity: .55 }); if (fine) { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2; }
      m.onBeforeCompile = s => {
        Object.assign(s.uniforms, { nz: { value: noiseT }, tClay: { value: tex.clay_c }, tClayN: { value: tex.clay_n }, tGrit: { value: tex.grit_c }, tMud: { value: tex.mud_c }, tMudN: { value: tex.mud_n }, tLit: { value: tex.litter_c }, tLitN: { value: tex.litter_n }, tMoss: { value: tex.moss_c }, shade });
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 road;attribute vec2 dip;varying vec4 vR;varying vec3 vW;varying float vDip;varying float vRock;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=road;vW=position;vDip=dip.x;vRock=dip.y;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vR;varying vec3 vW;varying float vDip;varying float vRock;uniform sampler2D nz,tClay,tClayN,tGrit,tMud,tMudN,tLit,tLitN,tMoss;uniform vec3 shade;vec3 gN;float gRough;float gPud;float gAO;')
          .replace('#include <color_fragment>', `${fine ? '' : 'if(vR.y<5.55)discard;'}
          vec2 q=vec2(vW.x,-vW.z);float dist=length(vW-cameraPosition);vec4 n1=texture2D(nz,q*.011),n2=texture2D(nz,q*.057),n3=texture2D(nz,q*.33);
          float u=vR.y;float far=smoothstep(14.,55.,dist);
          // two scales of the same scan, the second turned, so the repeat never shows
          mat2 rt=mat2(.788,.616,-.616,.788);vec2 qa=q/2.7,qb=rt*q/7.3;
          vec4 cN=texture2D(tClayN,qa),cN2=texture2D(tClayN,qb);vec3 clay=mix(texture2D(tClay,qa).rgb,texture2D(tClay,qb).rgb,.35+.3*far);clay*=vec3(1.32,.98,.84);
          vec3 grit=texture2D(tGrit,rt*q/2.3).rgb*vec3(1.22,.88,.72);float gk=smoothstep(.48,.72,n2.b*.6+n1.g*.5+(cN.g-.5)*.25+.12*smoothstep(1.4,3.2,u));clay=mix(clay,grit,gk*.85);
          clay*=.74+.5*n1.r+.14*(n3.b-.5);
          vec3 lit=texture2D(tLit,qa*.93).rgb;vec4 lN=texture2D(tLitN,qa*.93);vec3 moss=texture2D(tMoss,qb*1.6).rgb;lit=mix(lit*vec3(.62,.62,.5),moss*vec3(.72,.98,.62),smoothstep(.4,.66,n2.g+(lN.g-.5)*.4));lit*=.55+.5*n1.b;
          float edge=u+(n2.g-.5)*2.4+(n3.a-.5)*.9+(lN.g-cN.g)*.9;float road_=1.-smoothstep(4.2,5.0,edge);
          vec3 mudc=texture2D(tMud,rt*q/2.9).rgb*vec3(1.05,.62,.42);vec4 mN=texture2D(tMudN,rt*q/2.9);
          float wet=smoothstep(.3,.62,vR.w+(n2.r-.5)*.5-(cN.g-.5)*.2);
          float rk=smoothstep(.25,.6,vRock+(n2.b-.5)*.5+(cN2.g-.5)*.5)*road_;vec3 stone=mix(texture2D(tGrit,q/1.7).rgb,texture2D(tGrit,rt*q/5.1).rgb,.5);stone=vec3(dot(stone,vec3(.4,.4,.2)))*vec3(1.75,1.62,1.45)*(.7+.6*n3.a);clay=mix(clay,mix(stone,clay,.18),rk);
          vec3 g=mix(lit,clay,road_);g=mix(g,mudc*.62,wet);
          vec2 nn=mix(mix(lN.rb,mix(cN.rb,cN2.rb,.4),road_),mN.rb,wet)*2.-1.;gN=vec3(nn.x,0.,-nn.y)*mix(1.25,.35,far);
          float h=mix(mix(lN.g,cN.g,road_),mN.g,wet);gAO=(.62+.5*h)*mix(1.,clamp(1.+vDip*3.4,.5,1.12),1.-far*.5);
          // damp soil in the bottoms of ruts, standing water where it is wettest
          float damp=smoothstep(-.03,-.11,vDip)*road_*(.35+.65*n1.a);g*=1.-.38*damp*(1.-wet);
          gPud=smoothstep(.5,.62,wet*(1.-h*.35)-smoothstep(-.17,-.02,vDip)*.55+(n2.a-.5)*.3)*step(.05,vR.w);
          g*=mix(1.,.55,gPud);gRough=mix(mix(.96,.62,damp),mix(.5,.32,1.-h),wet);gRough=mix(gRough,.035,gPud);
          // under the trees, and beyond the reach of the shadow map, the canopy still blocks light
          float sh=smoothstep(${(SR * .72).toFixed(1)},${(SR * .98).toFixed(1)},length(vW.xz-shade.xy));g*=mix(1.,mix(.5,1.02,smoothstep(.42,.6,texture2D(nz,q*.021+.2).g+.10-.06*u*.1)),sh*(1.-.0*road_));
          g*=mix(1.,.62,smoothstep(8.,18.,u));diffuseColor.rgb=g;`)
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gRough;')
          .replace('#include <normal_fragment_maps>', 'normal=normalize(normal+(viewMatrix*vec4(gN*(1.-gPud*.97),0.)).xyz);')
          .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=gAO*gAO;reflectedLight.directDiffuse*=min(1.,gAO+.12);reflectedLight.indirectSpecular*=mix(.35,1.6,gPud)*mix(1.,1.3,step(.5,gPud));');
      }; m.customProgramCacheKey = () => 'ground' + fine; return m;
    };
    const base = groundMat(false), fineM = groundMat(true), TILEN = 24;
    for (let b = 0; b < w.D - 1; b += TILEN) for (let a = 0; a < w.W - 1; a += TILEN) {
      const aw = Math.min(TILEN, w.W - 1 - a), bh = Math.min(TILEN, w.D - 1 - b), P = [], N = [], Rr = [], I = []; let near = 99;
      for (let j = 0; j <= bh; j++) for (let i = 0; i <= aw; i++) {
        const q = (b + j) * w.W + a + i, l = w.LAT[q], u = Math.abs(l); near = Math.min(near, u); P.push(w.x0 + (a + i) * w.CELL, w.H[q], w.z0 + (b + j) * w.CELL); const ix = a + i, jz = b + j, n = V(-(w.H[jz * w.W + Math.min(w.W - 1, ix + 1)] - w.H[jz * w.W + Math.max(0, ix - 1)]), 2 * w.CELL, -(w.H[Math.min(w.D - 1, jz + 1) * w.W + ix] - w.H[Math.max(0, jz - 1) * w.W + ix])).normalize(); N.push(n.x, n.y, n.z); Rr.push(l, u, w.S[q], w.WET[q]);
        if (i < aw && j < bh) { const k = j * (aw + 1) + i; I.push(k, k + aw + 1, k + 1, k + 1, k + aw + 1, k + aw + 2); }
      }
      if (near > 78) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('road', new THREE.Float32BufferAttribute(Rr, 4)); g.setAttribute('dip', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setIndex(I); const m = new THREE.Mesh(g, base); m.receiveShadow = true; scene.add(m);
    }
    // The road surface, built finely as you approach: every rut and hole you see is the one the tyres feel
    const CH = 16, strips = []; for (let s = 0; s < w.LEN - 1; s += CH) { const p = w.at(s + CH / 2); strips.push({ s, x: p.x, z: p.z, m: [null, null] }); }
    function buildStrip(o, lod) {
      const ds = lod ? 1 : .25, dl = lod ? .55 : .22, W = 6.4, nl = Math.round(2 * W / dl), ns = CH / ds, H = [], P = [], N = [], Rr = [], Dp = [], I = [], row = nl + 1;
      for (let j = -1; j <= ns + 1; j++) { const s = clamp(o.s + j * ds, 0, w.LEN), p = w.at(s), cs = Math.cos(p.t), sn = Math.sin(p.t), r = []; for (let i = 0; i <= nl; i++) { const lat = -W + i * 2 * W / nl, x = p.x + cs * lat, z = p.z - sn * lat, d = Math.abs(lat) < 5.7 ? w.micro(s, lat, true) : 0; r.push(x, w.height(x, z) + d, z, lat, d); } H.push([r, s]); }
      for (let j = 0; j <= ns; j++) { const [r, s] = H[j + 1], a = H[j][0], b = H[j + 2][0], rk = w.rocky(s); for (let i = 0; i <= nl; i++) { const k = i * 5, l = Math.max(0, i - 1) * 5, q = Math.min(nl, i + 1) * 5, ux = r[q] - r[l], uy = r[q + 1] - r[l + 1], uz = r[q + 2] - r[l + 2], vx = b[k] - a[k], vy = b[k + 1] - a[k + 1], vz = b[k + 2] - a[k + 2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const n = (ny < 0 ? -1 : 1) / (Math.hypot(nx, ny, nz) || 1); P.push(r[k], r[k + 1], r[k + 2]); N.push(nx * n, ny * n, nz * n); Rr.push(r[k + 3], Math.abs(r[k + 3]), s, w.wetAt(r[k], r[k + 2])); Dp.push(w.course === 'trail' ? r[k + 4] * .55 : r[k + 4], rk); if (i < nl && j < ns) { const e = j * row + i; I.push(e, e + 1, e + row, e + 1, e + row + 1, e + row); } } }
      // short skirts hide the seams between fine and coarse strips
      for (const j of [0, ns]) { const at = P.length / 3; for (let i = 0; i <= nl; i++) { const e = j * row + i; P.push(P[e * 3], P[e * 3 + 1] - .25, P[e * 3 + 2]); N.push(N[e * 3], N[e * 3 + 1], N[e * 3 + 2]); Rr.push(Rr[e * 4], Rr[e * 4 + 1], Rr[e * 4 + 2], Rr[e * 4 + 3]); Dp.push(Dp[e * 2], Dp[e * 2 + 1]); if (i < nl) { if (j) I.push(e, e + 1, at + i, e + 1, at + i + 1, at + i); else I.push(e, at + i, e + 1, e + 1, at + i, at + i + 1); } } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('road', new THREE.Float32BufferAttribute(Rr, 4)); g.setAttribute('dip', new THREE.Float32BufferAttribute(Dp, 2)); g.setIndex(I); const m = new THREE.Mesh(g, fineM); m.receiveShadow = true; m.castShadow = !lod; scene.add(m); o.m[lod] = m;
    }
    function road(x, z, all) {
      let work = all ? 99 : 1; const near = opt.mobile ? 34 : 48;
      for (const o of strips) { const d = Math.hypot(o.x - x, o.z - z), want = d < near ? 0 : 1; if (d < 330) { if (!o.m[want] && work > 0) { buildStrip(o, want); work--; } if (d < near + 16 && !o.m[0] && work > 0) { buildStrip(o, 0); work--; } } const show = d < 330 ? (o.m[want] ? want : o.m[1 - want] ? 1 - want : -1) : -1; for (let k = 0; k < 2; k++) if (o.m[k]) { o.m[k].visible = k === show; if (d > 420 && k === 0) { scene.remove(o.m[0]); o.m[0].geometry.dispose(); o.m[0] = null; } } }
    }

    // ---------- Foliage shading: sun wraps round leaves and glows through them ----------
    const leafLight = THREE.ShaderChunk.lights_lambert_pars_fragment.replace(/void RE_Direct_Lambert[\s\S]*?\n}/, `void RE_Direct_Lambert(const in IncidentLight directLight,const in vec3 geometryPosition,const in vec3 geometryNormal,const in vec3 geometryViewDir,const in vec3 geometryClearcoatNormal,const in LambertMaterial material,inout ReflectedLight reflectedLight){
      float nl=dot(geometryNormal,directLight.direction);float wrap=saturate((nl+.25)/1.25);wrap*=wrap;float back=saturate(-nl*.7+.3)*(.35+1.5*pow(saturate(dot(-geometryViewDir,directLight.direction)),5.));
      vec3 c=directLight.color;reflectedLight.directDiffuse+=c*wrap*BRDF_Lambert(material.diffuseColor);reflectedLight.directDiffuse+=c*back*.42*BRDF_Lambert(material.diffuseColor*vec3(1.5,1.65,.45));
      vec3 hv=normalize(directLight.direction+geometryViewDir);reflectedLight.directDiffuse+=c*pow(saturate(dot(geometryNormal,hv)),26.)*.028*saturate(nl*3.);}`);
    const leaf = (map, nrm, scanned) => {
      const m = new THREE.MeshLambertMaterial({ map, vertexColors: true, side: THREE.DoubleSide }); m.alphaToCoverage = true;
      m.onBeforeCompile = s => {
        s.uniforms.time = time; s.uniforms.carAt = carAt; s.uniforms.tN = { value: nrm }; s.uniforms.tV = { value: noiseT };
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;uniform vec4 carAt;varying float vSeed;').replace('#include <begin_vertex>', `#include <begin_vertex>
          vSeed=0.;
          #ifdef USE_INSTANCING
          vSeed=fract(instanceMatrix[3].x*.37);{vec3 o=instanceMatrix[3].xyz;float y=max(position.y,0.);float gust=.6+.4*sin(time*.5+o.x*.05+o.z*.04);float k=(.0011*y*min(y,9.)+.018*min(y,.8))*gust;transformed.x+=sin(time*1.3+o.x*.3+y*.4)*k;transformed.z+=cos(time*1.05+o.z*.3+y*.3)*k;float f=.012*min(y,1.5)*gust;transformed+=normal*sin(time*4.3+position.x*3.+position.z*4.+o.x)*f;}
          {vec2 away=instanceMatrix[3].xz-carAt.xy;float d=length(away),p=(1.-smoothstep(1.1,2.5,d))*min(max(position.y,0.),1.6);if(p>.001){mat3 im=mat3(instanceMatrix);float sc=1./max(dot(im[0],im[0]),.01);transformed+=(vec3(away.x,0.,away.y)/max(d,.1)*im)*sc*p*.85;transformed.y-=p*.45;}}
          #endif`);
        s.fragmentShader = s.fragmentShader.replace('#include <lights_lambert_pars_fragment>', leafLight).replace('#include <common>', '#include <common>\nuniform sampler2D tN,tV;varying float vSeed;vec4 gT;\n' + TBN)
          .replace('#include <map_fragment>', `gT=texture2D(tN,vMapUv);vec2 dx=dFdx(vMapUv*2048.),dy=dFdy(vMapUv*2048.);float mip=max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy))));
            float hard=clamp((gT.g-.46)/max(fwidth(gT.g),.02)+.5,0.,1.);float a=mix(hard,smoothstep(.12,.92,gT.g),smoothstep(.8,2.4,mip)*.85);if(a<.1)discard;
            vec3 lc=texture2D(map,vMapUv).rgb;vec4 ln=texture2D(tV,vMapUv*vec2(3.1,3.1)+vSeed);float lk=smoothstep(.6,2.2,mip);lc*=mix(1.,.45+1.1*ln.a*.5+1.1*ln.b*.5,lk*.9);diffuseColor.rgb*=lc;`)
          .replace('#include <normal_fragment_begin>', scanned ? '#include <normal_fragment_begin>\nnormal=bumpBy(normal,-vViewPosition,vMapUv,(gT.rb*2.-1.)*faceDirection);'
            : 'float faceDirection=1.;vec3 plane=normalize(cross(dFdx(-vViewPosition),dFdy(-vViewPosition)));vec3 lf=bumpBy(plane,-vViewPosition,vMapUv,(gT.rb*2.-1.)*1.2);vec3 normal=normalize(normalize(vNormal)+lf*.75);vec3 nonPerturbedNormal=normal;')
          .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a=a;');
      }; m.customProgramCacheKey = () => 'leaf' + scanned;
      const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaMap: nrm, alphaTest: .36, side: THREE.DoubleSide }); return { m, d };
    };
    for (const k of ['cards_c', 'cards_n', 'plants_c', 'plants_n']) tex[k].wrapS = tex[k].wrapT = THREE.ClampToEdgeWrapping;
    const cards = leaf(tex.cards_c, tex.cards_n, false), plants = leaf(tex.plants_c, tex.plants_n, true);
    const solid = (map, nrm, moss, rough = .95) => { const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: rough, envMap: env, envMapIntensity: .4 }); m.onBeforeCompile = s => { s.uniforms.tN = { value: nrm }; s.uniforms.nz = { value: noiseT }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;varying float vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nvWp=(instanceMatrix*vec4(position,1.)).xyz;vUp=normalize(mat3(instanceMatrix)*normal).y;\n#else\nvWp=position;vUp=normal.y;\n#endif'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;varying float vUp;uniform sampler2D tN,nz;\n' + TBN).replace('#include <color_fragment>', `#include <color_fragment>\n${moss}`).replace('#include <normal_fragment_maps>', 'normal=bumpBy(normal,-vViewPosition,vMapUv,(texture2D(tN,vMapUv).rb*2.-1.)*1.3);'); }; m.customProgramCacheKey = () => 'solid' + moss.length; return { m }; };
    const bark = solid(tex.bark_c, tex.bark_n, 'float mn=texture2D(nz,vWp.xy*.14+vWp.z*.1).g;diffuseColor.rgb*=vec3(.82,.76,.68);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.55,.85,.32),smoothstep(.45,.7,mn)*.8);');
    const rockM = solid(tex.plants_c, tex.plants_n, 'float mn=texture2D(nz,vWp.xz*.4).g;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.085,.04)*(.7+.7*mn),smoothstep(.95,.25,vUp+mn*.5)*.55);', .88);

    const R = rng(21), G = [1, 1, 1], kinds = {}, W1 = new THREE.Color(1, 1, 1), tone = (...c) => new THREE.Color(...c);
    const crownTree = (h, stems, clumps, tiles, hue, size, n, bare) => { const t = new Build(); stems(t); const mk = (cnt, k) => { const b = new Build(), r = rng(h * 7 + 3), cr = V(0, h * .8, 0); for (const [x, y, z, rad] of clumps) b.clump(V(x, y, z), rad, .66, cnt, size * k, tiles, cr, r, hue); return b.geo(); }; return { near: [[t.geo(), bark], [mk(n, 1), cards]], far: [[t.geo(), bark], [mk(Math.ceil(n * .4), 1.5), cards]] }; };
    kinds.giant = { r: 300, nd: 62, big: 1, ...crownTree(20, t => { t.trunk([V(0, -1.2, 0), V(0, .5, 0), V(.08, 2.4, 0), V(.3, 7, .1), V(.2, 13, .3), V(.5, 18.5, .2)], [1.35, 1.05, .74, .6, .48, .22], 14, .95); for (const [x, y, z] of [[4.8, 17, 1.2], [-4.2, 17.6, 2.8], [-1.6, 16.8, -4.9], [2.8, 18.4, -3.6], [.8, 15.8, 5]]) t.trunk([V(.2, 11.8, .2), V(x * .5, y - 3.2, z * .5), V(x, y - .4, z)], [.3, .19, .07], 6); for (let i = 0; i < 8; i++) { const a = R() * 6.28, r = 2 + R() * 4.5, x = Math.cos(a) * r, z = Math.sin(a) * r, b = 3 + R() * 7; t.trunk([V(x, 16.5, z), V(x + .35, (16.5 + b) / 2, z + .1), V(x, b, z + .2)], [.035, .03, .015], 4, 0, .7); } },
      [[0, 20.4, 0, 4.4], [4.8, 17.2, 1.2, 3.6], [-4.2, 17.9, 2.8, 3.8], [-1.6, 17, -4.9, 3.6], [2.8, 18.7, -3.6, 3.4], [.8, 16, 5, 3.1], [2.6, 19, 3.2, 3.0], [-3.4, 19, -1.6, 3.2]], ['isl1', 'sml1', 'isl2', 'jac1', 'sml2'], [.95, 1, .9], 2.7, 24) };
    kinds.tree = { r: 270, nd: 52, big: 1, ...crownTree(11, t => { t.trunk([V(0, -.9, 0), V(.05, .6, 0), V(.45, 4.6, .3), V(.2, 9.4, .1)], [.44, .32, .23, .1], 10, .35); for (const [x, y, z] of [[2.7, 8.6, .8], [-2.3, 9, 1.5], [-.2, 8.2, -2.8], [.6, 7.2, 2.5]]) t.trunk([V(.4, 5, .2), V(x * .55, y - 1.4, z * .55), V(x, y, z)], [.13, .085, .03], 5); }, [[.2, 11, 0, 2.7], [2.7, 9, .8, 2.3], [-2.3, 9.4, 1.5, 2.4], [-.2, 8.6, -2.8, 2.3], [.6, 7.6, 2.5, 1.9]], ['jac1', 'jac2'], [1.05, 1.08, .8], 2.6, 18) };
    kinds.broad = { r: 250, nd: 48, big: 1, ...crownTree(8, t => { t.trunk([V(0, -.8, 0), V(.03, .5, 0), V(-.2, 3.6, .15), V(.1, 6.8, 0)], [.36, .26, .19, .08], 9, .2); for (const [x, y, z] of [[1.9, 6, .7], [-1.7, 6.3, .9], [0, 5.6, -2]]) t.trunk([V(-.15, 3.4, .1), V(x * .55, y - 1, z * .55), V(x, y, z)], [.11, .07, .03], 5); }, [[.1, 8, 0, 2], [1.9, 6.4, .7, 1.8], [-1.7, 6.7, .9, 1.8], [0, 6, -2, 1.7], [.3, 5.2, 1.7, 1.4]], ['pac2', 'pac1', 'isl2', 'sml2'], [.9, 1, .75], 1.9, 18) };
    { const t = new Build(); t.trunk([V(0, -.7, 0), V(.05, .5, 0), V(.45, 3.6, .1), V(1.2, 6.8, .2), V(1.9, 9.1, .3)], [.3, .2, .165, .145, .13], 9); const mk = n => { const b = new Build(); for (let i = 0; i < n; i++) b.blade(V(1.9, 9.05, .3), i * 2.4, i < n * .3 ? 1.2 : i < n * .7 ? .7 : .05, 3.7 + (i % 3) * .4, 1.35, 1.75 + (i % 4) * .18, 'palm', tone(.95, 1, .7), 6, .3); return b.geo(); }; kinds.palm = { r: 240, nd: 60, big: 1, near: [[t.geo(), bark], [mk(19), cards]], far: [[t.geo(), bark], [mk(12), cards]] }; }
    { const mk = n => { const b = new Build(); for (let i = 0; i < n; i++) b.blade(V(0, .3 + i * .1, 0), i * 2.4, 1.38 - i * .07, 2.3 + (i % 3) * .45, .82, 1.5 + (i % 4) * .22, 'banana', tone(.95, 1.02, .8), 6, .22); return b.geo(); }; const t = new Build(); t.trunk([V(0, -.3, 0), V(0, 1.4, 0)], [.13, .07], 7); kinds.banana = { r: 130, nd: 45, big: 1, near: [[mk(10), cards], [t.geo(), bark]], far: [[mk(6), cards]] }; }
    { const mk = (n, k) => { const b = new Build(), r = rng(9); b.clump(V(0, .75, 0), 1.25, .8, n, 1.55 * k, ['sml1', 'isl1', 'sml2'], V(0, .4, 0), r, [.92, 1, .82]); b.clump(V(1.0, .5, .5), .8, .75, Math.ceil(n * .5), 1.2 * k, ['isl2', 'sml1'], V(.6, .3, .3), r, [.85, .95, .75]); return b.geo(); }; kinds.bush = { r: 165, nd: 34, big: 1, near: [[mk(16, 1), cards]], far: [[mk(7, 1.35), cards]] }; }
    const cross = (tile, n, wd, ht, y0, hue) => { const b = new Build(); for (let i = 0; i < n; i++) { const a = i * Math.PI / n + .3; b.card(V(Math.sin(i * 5) * .05, ht / 2 + y0, Math.cos(i * 5) * .05), V(Math.cos(a), 0, Math.sin(a)), V(0, 1, 0), wd, ht, Array.isArray(tile) ? tile[i % tile.length] : tile, V(0, -ht * .7, 0), p => { const v = .6 + .85 * clamp(p.y / ht, 0, 1); return new THREE.Color(v * hue[0], v * hue[1], v * hue[2]); }, wd * .05); } return b; };
    kinds.sapling = { r: 120, nd: 30, big: 1, near: [[cross(['pac1', 'pac2'], 4, 1.9, 1.9, -.06, [1, 1.05, .85]).geo(), cards]], far: [[cross(['pac1', 'pac2'], 2, 1.9, 1.9, -.06, [.95, 1, .8]).geo(), cards]] };
    const sc3 = (g, k) => { g.scale(k, k, k); return g; }, topped = (tile, t2, wd, ht, hue) => { const b = cross(tile, 2, wd, ht, -.04, hue); if (t2) b.card(V(0, ht * .32, 0), V(1, 0, 0), V(0, .12, -1).normalize(), wd * 1.05, wd * 1.05, t2, V(0, -1, 0), new THREE.Color(...hue)); return b.geo(); };
    kinds.anth = { r: 85, nd: opt.mobile ? 5 : 11, near: [[sc3(scan('anthurium0'), 1.9), plants]], far: [[topped('anth', null, 1.75, 1.75, [1, 1.05, .85]), cards]] };
    kinds.cala = { r: 70, nd: opt.mobile ? 5 : 10, near: [[sc3(scan('calathea0'), 1.9), plants]], far: [[topped('cala', null, 1.25, 1.25, [1, 1.05, .9]), cards]] };
    kinds.fern = { r: 85, nd: opt.mobile ? 5 : 11, near: [[sc3(scan('fern0', [.92, .95, .72]), 1.55), plants]], far: [[topped('fern', 'fernt', 1.55, 1.55, [.9, .95, .7]), cards]] };
    kinds.grass = { r: 52, nd: 14, near: [[cross('grass', 3, .8, .62, -.05, [1.0, 1.05, .72]).geo(), cards]], far: [[cross('grass', 2, .95, .62, -.05, [1.0, 1.05, .72]).geo(), cards]] };
    ['rock0', 'rock2', 'rock3', 'rock4'].forEach((n, k) => { const [ext, cut, top] = ROCKS.ext[k], fix = g => { g.translate(0, -cut, 0); g.scale(1 / ext, 1 / top, 1 / ext); g.computeVertexNormals(); return g; }; kinds['stone' + k] = { r: 150, nd: 40, big: 1, near: [[fix(scan(n, G, false)), rockM]], far: [[fix(scan(n + '_low', G, false)), rockM]] }; });

    const cells = new Map(), BIG = 48, SMALL = 20, tiny = new Set(['fern', 'anth', 'cala', 'grass', 'pebble', 'fall1', 'fall2', 'twig']), E = new THREE.Euler(), Q = new THREE.Quaternion(), put = (kind, x, y, z, sx, sy, sz, turn, tilt, tint) => { const BL = tiny.has(kind) ? SMALL : BIG, k = kind + '|' + Math.floor(x / BL) + '|' + Math.floor(z / BL); if (!cells.has(k)) cells.set(k, []); cells.get(k).push([new THREE.Matrix4().compose(V(x, y, z), Q.setFromEuler(E.set((tint - .5) * tilt, turn, ((tint * 7) % 1 - .5) * tilt)).clone(), V(sx, sy, sz)), x, z, tint]); };
    for (const [kind, x, z, s, turn, tint] of w.plants) { if (opt.mobile && ['grass', 'fern', 'bush', 'sapling', 'anth', 'cala'].includes(kind) && (tint * 97) % 1 < .38) continue; const y = w.height(x, z); if (kind === 'rock') put('stone' + (tint * 4 | 0), x, y - .1, z, s * 1.05, s * .75, s * 1.05, turn, .3, tint); else put(kind, x, y - .04, z, s, s * (.88 + tint * .28), s, turn, kind === 'palm' ? .22 : .12, tint); }
    for (const o of w.stones) put('stone' + o.kind, o.x, w.height(o.x, o.z) + w.micro(o.s, o.lat, true) - o.h * .03 - .02, o.z, o.r, o.h * 1.04, o.r, o.turn, 0, .5);
    // Pebbles, fallen leaves and twigs: the small things that make ground look like ground
    { const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, uv = [], cc = []; for (let i = 0; i < p.count; i++) { const v = V(p.getX(i), p.getY(i), p.getZ(i)), k = 1 + .5 * World.noise(v.x * 2 + 5, v.y * 2 + v.z * 3); uv.push(.75 + v.x * .12, .25 + v.z * .12); cc.push(1, 1, 1); p.setXYZ(i, v.x * k, v.y * k * .62, v.z * k); } g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3)); kinds.pebble = { r: 30, nd: 40, near: [[g, rockM]], far: [] };
      const lf = (tile, w1, h1) => { const b = new Build(); b.blade(V(0, .012, -h1 / 2), 0, .22, h1, w1, .5, tile, new THREE.Color(1.25, .82, .42), 3, .16); return b.geo(); }; kinds.fall1 = { r: 30, nd: 40, near: [[lf('banana', .11, .24), cards]], far: [] }; kinds.fall2 = { r: 30, nd: 40, near: [[lf('pac2', .3, .3), cards]], far: [] };
      const tw = new Build(); tw.trunk([V(-.5, .02, 0), V(-.1, .035, .05), V(.3, .02, -.02), V(.6, .025, .06)], [.014, .017, .012, .006], 5); tw.trunk([V(.05, .03, .02), V(.22, .05, .2)], [.009, .004], 4); kinds.twig = { r: 34, nd: 44, near: [[tw.geo(), bark]], far: [] };
      const Rr = rng(77), n = Math.round(w.LEN * (opt.mobile ? 3.2 : 8)); for (let i = 0; i < n; i++) { const s = Rr() * w.LEN, t = Rr(), kind = t < .62 ? 'pebble' : t < .78 ? 'fall1' : t < .93 ? 'fall2' : 'twig', lat = (Rr() < .5 ? -1 : 1) * (kind === 'pebble' ? 5.4 * Math.sqrt(Rr()) : 1.4 + 6 * Rr()), p = w.at(s), x = p.x + Math.cos(p.t) * lat, z = p.z - Math.sin(p.t) * lat; if (w.fords.some(f => Math.abs(f.s - s) < 9)) continue; const k = kind === 'pebble' ? .014 + .055 * Rr() ** 3 : .7 + .8 * Rr(); put(kind, x, w.ground(x, z, s) + (kind === 'pebble' ? k * .2 : .006), z, k, k, k, Rr() * 6.283, .35, Rr()); } }
    // Fallen logs across the trail
    for (const o of w.logs) { const b = new Build(), n = 9, P = [], Q2 = []; for (let i = 0; i <= n; i++) { P.push(V((i / n - .5) * 11.6, .02 * Math.sin(i * 2.1), .03 * Math.sin(i * 1.3))); Q2.push(o.r * (1.02 + .05 * Math.sin(i * 1.7))); } let prev; P.forEach((p, i) => { const row = []; for (let j = 0; j <= 16; j++) { const a = j / 16 * 6.2832, nn = V(0, Math.cos(a), Math.sin(a)); row.push(b.v(p.clone().addScaledVector(nn, Q2[i]), nn, j / 16, i * .8, new THREE.Color(.9, .88, .84))); } if (prev) for (let j = 0; j < 16; j++) b.i.push(prev[j], prev[j + 1], row[j + 1], prev[j], row[j + 1], row[j]); prev = row; }); const m = new THREE.Mesh(b.geo(), bark.m); m.position.set(o.x, w.height(o.x, o.z) + o.r * .75, o.z); m.rotation.y = o.t; m.castShadow = m.receiveShadow = true; scene.add(m); }
    const flora = []; for (const [k, list] of cells) {
      const kind = k.split('|')[0], K = kinds[kind], n = list.length, mats = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16), cols = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); let cx = 0, cz = 0; const c = new THREE.Color();
      list.forEach(([m, x, z, t], i) => { m.toArray(mats.array, i * 16); cx += x; cz += z; if (kind.startsWith('stone')) c.setScalar(.85 + t * .3); else if (kind === 'pebble') c.setRGB(.95 + .3 * t, .62 + .3 * t, .48 + .3 * t); else c.setRGB(.82 + .36 * ((t * 13) % 1), .86 + .24 * ((t * 7) % 1), .8 + .3 * ((t * 3) % 1)).multiplyScalar(.82 + .3 * t); c.toArray(cols.array, i * 3); });
      const mk = L => L.map(([g, mt]) => { const im = new THREE.InstancedMesh(g, mt.m, n); im.instanceMatrix = mats; im.instanceColor = cols; if (mt.d) im.customDepthMaterial = mt.d; im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im); return im; }); flora.push({ near: mk(K.near), far: mk(K.far), x: cx / n, z: cz / n, K, tiny: tiny.has(kind) });
    }

    // ---------- Streams: depth decides colour, banks get foam, the car leaves a wake ----------
    const waterMat = new THREE.MeshStandardMaterial({ color: '#2b2a17', roughness: .06, transparent: true, envMap: env, envMapIntensity: 1.25, depthWrite: false });
    waterMat.onBeforeCompile = s => { Object.assign(s.uniforms, { nz: { value: noiseT }, time, carAt }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float deep;varying float vDeep;varying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDeep=deep;vW=(modelMatrix*vec4(position,1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vDeep;varying vec3 vW;uniform sampler2D nz;uniform float time;uniform vec4 carAt;float gF;
        float wv(vec2 p){float d=length(p-carAt.xy);float ring=sin(d*5.-time*9.)*exp(-d*.42)*carAt.w*1.4;return texture2D(nz,p*.06+vec2(time*.03,time*.012)).g*1.1+texture2D(nz,p*.17+vec2(time*.06,.3)).b*.55+texture2D(nz,p*.42-vec2(time*.05,.1)).a*.16+ring*.22;}`)
        .replace('#include <color_fragment>', 'float edge=texture2D(nz,vW.xz*.7+time*.03).a;float d0=length(vW.xz-carAt.xy);gF=smoothstep(.10,.0,vDeep+(edge-.5)*.1)*.5+smoothstep(2.9,1.2,d0+(edge-.5)*2.)*carAt.w*.75*smoothstep(.45,.62,edge);diffuseColor.rgb=mix(vec3(.16,.085,.035),vec3(.045,.05,.022),smoothstep(.05,.55,vDeep));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.58,.5),clamp(gF,0.,.85));diffuseColor.a=clamp(smoothstep(-.01,.09,vDeep)*(.5+.42*smoothstep(.1,.6,vDeep))+gF*.4,0.,.96);')
        .replace('#include <normal_fragment_maps>', 'float a0=wv(vW.xz);normal=normalize(normal+(viewMatrix*vec4(a0-wv(vW.xz+vec2(.16,0.)),0.,a0-wv(vW.xz+vec2(0.,.16)),0.)).xyz*1.15);').replace('#include <opaque_fragment>', 'float fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),4.);diffuseColor.a=max(diffuseColor.a,fr*step(.0,vDeep));\n#include <opaque_fragment>'); };
    for (const f of w.fords) { const g = new THREE.PlaneGeometry(150, 26, 150, 52); g.rotateX(-Math.PI / 2); const p = g.attributes.position, d = new Float32Array(p.count), c = Math.cos(f.t), n = Math.sin(f.t); for (let i = 0; i < p.count; i++) { const x = f.x + p.getX(i) * c + p.getZ(i) * n, z = f.z - p.getX(i) * n + p.getZ(i) * c; d[i] = f.level - w.ground(x, z, f.s); } g.setAttribute('deep', new THREE.BufferAttribute(d, 1)); const m = new THREE.Mesh(g, waterMat); m.position.set(f.x, f.level, f.z); m.rotation.y = f.t; m.receiveShadow = true; m.renderOrder = 1; scene.add(m); }

    // ---------- Gates and corner boards ----------
    const props = [], bake = g => { g.updateMatrixWorld(true); const by = new Map(); g.traverse(m => { if (m.isMesh) { const q = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrixWorld); if (!by.has(m.material)) by.set(m.material, []); by.get(m.material).push(q); } }); for (const [mt, L] of by) { const o = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2]]) { const a = []; for (const q of L) for (const v of q.attributes[k].array) a.push(v); o.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); } const m = new THREE.Mesh(o, mt); m.castShadow = m.receiveShadow = true; scene.add(m); props.push({ m, x: g.position.x, z: g.position.z }); } };
    const wood = new THREE.MeshStandardMaterial({ color: '#a58a58', roughness: .7, envMap: env, envMapIntensity: .5, bumpMap: noiseT, bumpScale: 2 }), rope = new THREE.MeshStandardMaterial({ color: '#4a3a22', roughness: 1 });
    const cloth = (txt, bg, ink) => { const c = document.createElement('canvas'); c.width = 1024; c.height = 144; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 1024, 144); g.fillStyle = ink; g.font = '400 96px "Saira Stencil One","Saira Condensed",Impact,sans-serif'; g.textAlign = 'center'; g.fillText(txt, 512, 106); for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(110,60,30,${Math.random() * .1})`; g.beginPath(); g.arc(Math.random() * 1024, 144 - Math.random() ** 2 * 144, Math.random() * 22, 0, 7); g.fill(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.MeshStandardMaterial({ map: t, roughness: .95, side: THREE.DoubleSide, envMap: env, envMapIntensity: .3 }); };
    const gate = (s, txt, bg, ink) => {
      const p = w.at(s), g = new THREE.Group(), y0 = w.height(p.x, p.z), mk = (h, r, m) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.12, h, 12), m); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
      for (const e of [-1, 1]) { const gy = w.height(p.x + Math.cos(p.t) * 6 * e, p.z - Math.sin(p.t) * 6 * e) - y0; for (const d of [-.16, .16]) { mk(7.4, .075, wood).position.set(6 * e + d, gy + 3.2, 0); for (let y = .4; y < 6.6; y += .72) mk(.03, .086, rope).position.set(6 * e + d, gy + y, 0); } for (const y of [1.2, 3.3, 5.35, 6.5]) mk(.2, .27, rope).position.set(6 * e, y, 0); }
      for (const y of [5.2, 6.45]) { const o = mk(13, .062, wood); o.rotation.z = Math.PI / 2; o.position.y = y; }
      const b = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 1.12, 40, 6), cloth(txt, bg, ink)), q = b.geometry.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i); q.setZ(i, Math.sin(x * 1.9 + y) * .06 + Math.sin(x * 5 + y * 3) * .015); q.setY(i, y - .05 * Math.abs(Math.sin(x * 1.31))); } b.geometry.computeVertexNormals(); b.position.set(0, 5.83, .09); b.castShadow = true; g.add(b); g.position.set(p.x, y0, p.z); g.rotation.y = p.t; bake(g);
    };
    gate(w.START + 6, 'START', '#d9cfb2', '#1c2a1e'); w.gates.forEach((s, i) => gate(s, i === w.gates.length - 1 ? 'FINISH' : 'CHECKPOINT ' + (i + 1), i === w.gates.length - 1 ? '#20382a' : '#c98a1c', i === w.gates.length - 1 ? '#e6dcc0' : '#17190f'));
    const bc = document.createElement('canvas'); bc.width = 256; bc.height = 128; { const g = bc.getContext('2d'); g.fillStyle = '#d8d0b8'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#93261a'; for (const x of [18, 98, 178]) { g.beginPath(); g.moveTo(x + 44, 16); g.lineTo(x + 66, 16); g.lineTo(x + 26, 64); g.lineTo(x + 66, 112); g.lineTo(x + 44, 112); g.lineTo(x + 2, 64); g.fill(); } for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(95,55,30,${Math.random() * .16})`; g.beginPath(); g.arc(Math.random() * 256, Math.random() * 128, Math.random() * 14, 0, 7); g.fill(); } }
    const bt = new THREE.CanvasTexture(bc); bt.colorSpace = THREE.SRGBColorSpace; const bm = new THREE.MeshStandardMaterial({ map: bt, roughness: .85, envMap: env, envMapIntensity: .4 });
    for (const n of w.notes) if (n.kind === 'bend' && n.grade !== 'Easy' && w.course === 'race') for (const d of [-9, 3, 15]) { const p = w.at(n.apex + d), lat = 6.9 * n.dir, x = p.x + Math.cos(p.t) * lat, z = p.z - Math.sin(p.t) * lat, g = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(2, 1, .04), bm); b.position.y = 1.55; b.castShadow = true; g.add(b); for (const e of [-.7, .7]) { const k = new THREE.Mesh(new THREE.CylinderGeometry(.045, .05, 2.3, 8), wood); k.position.set(e, .8, -.06); k.castShadow = true; g.add(k); } if (n.dir < 0) b.rotation.z = Math.PI; g.position.set(x, w.height(x, z), z); g.rotation.set(.03, p.t + n.dir * .5, .02 * n.dir); bake(g); }

    // ---------- Tyre tracks pressed into the soil ----------
    const TN = 420, tracks = [0, 1].map(k => { const g = new THREE.BufferGeometry(), P = new Float32Array(TN * 6), U = new Float32Array(TN * 4), A = new Float32Array(TN * 2), I = []; for (let i = 0; i < TN - 1; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('a', new THREE.BufferAttribute(A, 1)); g.setIndex(I); const m = new THREE.Mesh(g, trackMat()); m.frustumCulled = false; m.renderOrder = 0; scene.add(m); return { g, P, U, A, n: 0, x: 0, z: 0, len: 0, on: false }; });
    function trackMat() { return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, vertexShader: 'attribute float a;varying vec2 u;varying float k;void main(){u=uv;k=a;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;varying float k;void main(){float e=smoothstep(0.,.12,u.x)*smoothstep(1.,.88,u.x);float s=abs(u.x-.5);float t=fract(u.y*7.+step(.5,u.x)*.5+(s<.24?s*2.4:0.));float lug=smoothstep(.0,.1,t)*smoothstep(.56,.46,t);float g=s>.235&&s<.275?0.:1.;float t2=fract((u.y+.018)*7.+step(.5,u.x)*.5+(s<.24?s*2.4:0.));float l2=smoothstep(.0,.1,t2)*smoothstep(.56,.46,t2);float em=(l2-lug)*g;gl_FragColor=vec4(mix(vec3(.075,.035,.016),vec3(.42,.20,.10),clamp(em,0.,1.)),k*e*(.30+.42*max(lug*g,em)));}' }); }
    function track(c) { for (const k of [0, 1]) { const T = tracks[k], o = c.wh[2 + k], [ox, oz] = car.sp.wheels[2 + k], s = Math.sin(c.yaw), q = Math.cos(c.yaw), x = c.x + ox * q + oz * s, z = c.z - ox * s + oz * q, d = Math.hypot(x - T.x, z - T.z), on = o.on && c.surf !== 'water' && Math.abs(c.lat) < 7; if (d < .16 && on === T.on) continue; if (d > 3) T.on = false; if (T.n >= TN) { T.P.copyWithin(0, 60 * 6); T.U.copyWithin(0, 60 * 4); T.A.copyWithin(0, 60 * 2); T.n -= 60; } const i = T.n++, a = on ? clamp(.42 + Math.abs(o.slip) * .12 + Math.abs(o.side) * .15, 0, .95) : 0; T.len += Math.min(d, 1); for (const e of [0, 1]) { const px = x + (e - .5) * .27 * q, pz = z - (e - .5) * .27 * s; T.P.set([px, w.ground(px, pz, c.s) + .012, pz], i * 6 + e * 3); T.U.set([e, T.len], i * 4 + e * 2); T.A[i * 2 + e] = d > 3 ? 0 : a; } T.x = x; T.z = z; T.on = on; T.g.setDrawRange(0, Math.max(0, (T.n - 1) * 6)); T.g.attributes.position.needsUpdate = T.g.attributes.uv.needsUpdate = T.g.attributes.a.needsUpdate = true; } }

    // ---------- Dust, mud and spray ----------
    const PN = opt.mobile ? 260 : 460, pp = new Float32Array(PN * 3), pc = new Float32Array(PN * 4), ps = new Float32Array(PN * 2), parts = Array.from({ length: PN }, () => ({ life: 0 })); let pi = 0;
    const pgeo = new THREE.BufferGeometry(); pgeo.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pgeo.setAttribute('tint', new THREE.BufferAttribute(pc, 4)); pgeo.setAttribute('size', new THREE.BufferAttribute(ps, 2));
    const pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { px: { value: 800 }, nz: { value: noiseT } }, vertexShader: 'attribute vec4 tint;attribute vec2 size;varying vec4 c;varying float r;uniform float px;void main(){c=tint;r=size.y;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(size.x*px/max(.4,-m.z),700.);c.a*=smoothstep(.6,2.6,-m.z);}', fragmentShader: 'varying vec4 c;varying float r;uniform sampler2D nz;void main(){vec2 p=gl_PointCoord-.5;float d=length(p)*2.;float s=sin(r),k=cos(r);vec2 q=mat2(k,s,-s,k)*p;float a;vec3 l=c.rgb;if(r<0.){a=smoothstep(1.,.7,d)*c.a;l*=.6+.8*(.5-p.y);}else{float n=texture2D(nz,q*.42+r*3.1).g*.65+texture2D(nz,q*1.1+r).b*.35;a=smoothstep(1.,.0,d)*smoothstep(.28,.72,n+.28*(1.-d))*c.a;l*=.72+.5*n+.35*(.5-p.y);}if(a<.004)discard;gl_FragColor=vec4(l,a);}' });
    const pts = new THREE.Points(pgeo, pm); pts.frustumCulled = false; pts.renderOrder = 5; scene.add(pts);
    const puff = (x, y, z, vx, vy, vz, size, grow, life, c, a, grav, solidP) => { Object.assign(parts[pi], { x, y, z, vx, vy, vz, size, grow, life, max: life, c, a, grav, r: solidP ? -1 : Math.random() * 6.28 }); pi = (pi + 1) % PN; };
    const DUST = [.62, .33, .19], MUD = [.085, .038, .018], SPRAY = [.62, .60, .53], LEAFC = [.12, .15, .05], ROOSTER = [.30, .14, .07];

    let car = null; const garage = {};
    function setCar(sp, colour) { if (car) scene.remove(car.root); car = garage[sp.id] ||= CarModel.build(sp, env, noiseT); if (!hi) car.mats.glass.clearcoat = 0; if (colour) car.paint(colour); scene.add(car.root); for (const T of tracks) { T.n = 0; T.on = false; T.g.setDrawRange(0, 0); } api.car = car; }
    let budget = 0; const view = { p: V(0, 0, 0), l: V(0, 0, 0), yaw: 0, shake: 0, ready: false, mode: 0 };
    function particles(c, dt) {
      const v = Math.abs(c.vf), rnd = () => Math.random() - .5;
      for (let i = 0; i < 4 && dt; i++) { const o = c.wh[i]; if (!o.on) continue; const spin = Math.abs(o.slip), side = Math.abs(o.side), rate = (c.surf === 'water' ? 26 * clamp(v / 7, 0, 1.4) : (i > 1 ? 13 : 7) * clamp((v - 2.5) / 12, 0, 1) + 9 * clamp(spin - .5, 0, 5) + 7 * clamp(side - .6, 0, 4)) * (hi ? 1 : .55); budget = rate * dt; if (Math.random() > budget % 1 && budget < 1) continue;
        const [ox, oz] = car.sp.wheels[i], s = Math.sin(c.yaw), k = Math.cos(c.yaw), x = c.x + ox * k + oz * s, z = c.z - ox * s + oz * k, y = w.ground(x, z, c.s), wet = o.srf ? o.srf.wet : 0, thr = clamp(o.slip, -3, 7), bx = s, bz = k;
        if (c.surf === 'water') { puff(x + rnd() * .3, y + .35, z + rnd() * .3, c.vx * .45 + k * Math.sign(ox) * 2.4 + rnd() * 2, 1.4 + Math.random() * v * .3, c.vz * .45 - s * Math.sign(ox) * 2.4 + rnd() * 2, .35, 1.3, .7, SPRAY, .3, 9); if (Math.random() < .5) puff(x, y + .3, z, c.vx * .5 + k * Math.sign(ox) * 3 + rnd() * 3, 2 + Math.random() * 3, c.vz * .5 - s * Math.sign(ox) * 3 + rnd() * 3, .035, 0, .7, SPRAY, .8, 9.8, true); }
        else if (wet > .35) for (let j = 0; j < 2; j++) puff(x + rnd() * .2, y + .12, z + rnd() * .2, c.vx * .35 + bx * thr * .7 + rnd() * 2, 1.2 + Math.random() * (2 + thr * .5), c.vz * .35 + bz * thr * .7 + rnd() * 2, .03 + Math.random() * .06, 0, .9, MUD, 1, 9.8, true);
        else { const dry = c.surf === 'rough' ? LEAFC : DUST; puff(x + rnd() * .4, y + .12, z + rnd() * .4, c.vx * .22 + rnd() * .9 + bx * thr * .25, .35 + Math.random() * .7, c.vz * .22 + rnd() * .9 + bz * thr * .25, .5, 1.9 + Math.random(), 1.6 + Math.random() * 1.2, dry, c.surf === 'rough' ? .06 : .13 + .03 * Math.min(4, spin + side), -.12); if (spin > 1 && Math.random() < .7) puff(x, y + .08, z, c.vx * .4 + bx * thr * .8 + rnd() * 1.5, 1 + Math.random() * 2.6, c.vz * .4 + bz * thr * .8 + rnd() * 1.5, .02 + Math.random() * .035, 0, .8, ROOSTER, 1, 9.8, true); } }
      for (let i = 0; i < PN; i++) { const p = parts[i]; if (p.life > 0) { p.life -= dt; p.vy -= p.grav * dt; const dr = p.r < 0 ? 1 : Math.exp(-1.5 * dt); p.vx = p.vx * dr + (p.r < 0 ? 0 : .5 * dt); p.vz *= dr; if (p.r >= 0) p.vy *= dr; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.size += p.grow * dt; const t = Math.max(0, p.life / p.max); pp[i * 3] = p.x; pp[i * 3 + 1] = p.y; pp[i * 3 + 2] = p.z; pc[i * 4] = p.c[0]; pc[i * 4 + 1] = p.c[1]; pc[i * 4 + 2] = p.c[2]; pc[i * 4 + 3] = p.r < 0 ? p.a * Math.min(1, t * 4) : p.a * t * Math.min(1, (1 - t) * 9 + .25); ps[i * 2] = p.size; ps[i * 2 + 1] = p.r; } else ps[i * 2] = 0; }
      pgeo.attributes.position.needsUpdate = pgeo.attributes.tint.needsUpdate = pgeo.attributes.size.needsUpdate = true;
      // Mud cakes on while you drive through it, dust settles slowly, streams rinse it
      const D = car.dirt, W = car.wet; D.value = clamp(D.value + dt * v * (c.surf === 'mud' ? .012 : c.surf === 'water' ? -.012 : .0007), .16, 1); W.value = clamp(W.value + dt * (c.surf === 'mud' || c.surf === 'water' ? .9 : -.035), 0, 1);
    }
    function burst(c, kind, v) { const s = Math.sin(c.yaw), k = Math.cos(c.yaw), rnd = () => Math.random() - .5; if (kind === 'splash') for (let i = 0; i < 64; i++) { const e = i % 2 ? 1 : -1, drop = i % 3; puff(c.x - s * 1.7 + k * e, c.y - .4, c.z - k * 1.7 - s * e, c.vx * .55 + k * e * (1 + Math.random() * v * .5), 1.2 + Math.random() * v * .42, c.vz * .55 - s * e * (1 + Math.random() * v * .5), drop ? .03 + Math.random() * .04 : .45, drop ? 0 : 1.8, .95, SPRAY, drop ? .85 : .34, 9.8, !!drop); } else if (kind === 'land') for (let i = 0; i < 16; i++) puff(c.x + rnd() * 2.4, c.y - .6, c.z + rnd() * 3, c.vx * .3 + rnd() * 4, .6, c.vz * .3 + rnd() * 4, .6, 2.4, 1.6, DUST, .2, 0); else if (kind === 'hit') for (let i = 0; i < 22; i++) puff(c.x - s * 2, c.y + Math.random() * 2, c.z - k * 2, rnd() * 5, Math.random() * 3, rnd() * 5, .05 + Math.random() * .07, 0, 1.4, LEAFC, 1, 4, true); if (!opt.calm && kind !== 'shift') view.shake = Math.max(view.shake, kind === 'hit' ? clamp(v / 16, .1, .5) : kind === 'land' ? .14 : .07); }

    // ---------- Camera ----------
    function camera(c, dt, mode, t) {
      const portrait = cam.aspect < 1;
      if (mode === 'title') { const a = c.yaw - .62 + Math.sin(t * .1) * .14, r = (portrait ? 9.4 : 7.1) + (car.sp.half[2] - 2.25) * 1.15, x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r, sh = portrait ? .15 : 1.35; view.p.set(x, Math.max(c.y + .75, w.height(x, z) + .7), z); view.l.set(c.x - Math.sin(c.yaw) * 1.4 - Math.cos(a) * sh, c.y + (portrait ? -1.5 : .5), c.z - Math.cos(c.yaw) * 1.4 + Math.sin(a) * sh); cam.fov = portrait ? 56 : 44; view.yaw = c.yaw; view.ready = false; }
      else {
        const long = car.sp.half[2] - 2.25, slow = w.course === 'trail'; if (view.mode === 2 || view.mode === 3) { const f = view.mode === 2 ? [[-2.5, .35, -c.sp.Lf - 1.5], [.1, -.35, -c.sp.Lf + .5], 54] : [[c.sp.id === 'ridge' ? -.38 : -.36, c.sp.id === 'ridge' ? .92 : 1.2, -.62], [-.3, .35, -6], 66], q = new THREE.Quaternion(c.q[0], c.q[1], c.q[2], c.q[3]); const p = V(...f[0]), l = V(...f[1]); if (view.mode === 2) { q.setFromAxisAngle(V(0, 1, 0), c.yaw); } p.applyQuaternion(q); l.applyQuaternion(q); view.p.set(c.x + p.x, c.y + p.y, c.z + p.z); if (view.mode === 2) view.p.y = Math.max(view.p.y, w.height(view.p.x, view.p.z) + .55); view.l.set(c.x + l.x, c.y + l.y, c.z + l.z); cam.fov = f[2]; view.yaw = c.yaw; view.ready = false; cam.up.set(0, 1, 0); if (view.mode === 3) cam.up.applyQuaternion(q); cam.position.copy(view.p); cam.lookAt(view.l); if (api.look) api.look(cam, c); const lift = mode !== 'title' && view.mode < 2 ? view.lift || 0 : 0; if (lift) cam.setViewOffset(1000 * cam.aspect, 1000, 0, 1000 * lift, 1000 * cam.aspect, 1000); else if (cam.view) cam.clearViewOffset(); cam.updateProjectionMatrix(); /* lifted, so the gauges do not cover the truck */ return; }
        cam.up.set(0, 1, 0); const wide = view.mode === 1 ? 1 : 0, sp = Math.hypot(c.vx, c.vz), up = c.upright > .4, dir = sp > 3 && c.vf > 0 ? Math.atan2(-c.vx, -c.vz) : c.yaw, off = Math.atan2(Math.sin(dir - c.yaw), Math.cos(dir - c.yaw)); let d = (up ? c.yaw + off * .4 : view.yaw) - view.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
        view.yaw += d * (view.ready ? 1 - Math.exp(-4.2 * dt) : 1); const back = (portrait ? 8.4 : 6.5) + sp * .05 + long * .85 + wide * 2.6, x = c.x + Math.sin(view.yaw) * back, z = c.z + Math.cos(view.yaw) * back, y = Math.max(c.y + 1.85 + (slow ? .55 : 0) + wide * 1.5, w.height(x, z) + 1.3), k = view.ready ? 1 - Math.exp(-7 * dt) : 1;
        view.p.x = x; view.p.z = z; view.p.y = view.ready ? view.p.y + (y - view.p.y) * k : y; const ly = c.y + (slow ? .35 : .75) - wide * .3; view.l.set(c.x - Math.sin(view.yaw) * 5, view.ready ? view.l.y + (ly - view.l.y) * k : ly, c.z - Math.cos(view.yaw) * 5); view.ready = true; cam.fov = (portrait ? 68 : 50) + sp * .5;
      }
      view.shake *= Math.exp(-6 * dt); const buzz = opt.calm ? 0 : view.shake; cam.position.copy(view.p).add(V((Math.random() - .5) * buzz, (Math.random() - .5) * buzz, 0)); cam.lookAt(view.l); if (api.look) api.look(cam, c); const lift = mode !== 'title' && view.mode < 2 ? view.lift || 0 : 0; if (lift) cam.setViewOffset(1000 * cam.aspect, 1000, 0, 1000 * lift, 1000 * cam.aspect, 1000); else if (cam.view) cam.clearViewOffset(); cam.updateProjectionMatrix(); /* lifted, so the gauges do not cover the truck */
    }

    // ---------- Final pass: contact shading, bloom, film curve, grain ----------
    let rt, ao, b1, b2, post = 2; const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), fs = new THREE.Mesh(tri); fs.frustumCulled = false; const fsS = new THREE.Scene(); fsS.add(fs);
    const VS = 'varying vec2 u;void main(){u=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', pass = (uniforms, f) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader: 'varying vec2 u;' + f, depthTest: false, depthWrite: false });
    const mAO = pass({ d: { value: null }, pinv: { value: new THREE.Matrix4() }, proj: { value: new THREE.Matrix4() }, res: { value: new THREE.Vector2() } }, `uniform sampler2D d;uniform mat4 pinv,proj;uniform vec2 res;
      vec3 P(vec2 q){vec4 p=pinv*vec4(q*2.-1.,texture2D(d,q).r*2.-1.,1.);return p.xyz/p.w;}
      void main(){vec3 p=P(u);if(-p.z>70.){gl_FragColor=vec4(1.);return;}vec2 e=1./res;vec3 a=P(u+vec2(e.x,0.))-p,b=p-P(u-vec2(e.x,0.)),c=P(u+vec2(0.,e.y))-p,g=p-P(u-vec2(0.,e.y));vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(g.z)?c:g));
      vec2 px=floor(mod(gl_FragCoord.xy,4.));float r0=(px.x+px.y*4.)*.3927;float o=0.;float rad=.62;float s=rad*proj[1][1]*.5/-p.z;s=min(s,.12);
      for(int i=0;i<9;i++){float f=float(i);float an=r0+f*2.4;float r=s*sqrt((f+.6)/9.);vec2 q=u+vec2(cos(an)*res.y/res.x,sin(an))*r;vec3 v=P(q)-p;float l=length(v);o+=max(0.,dot(v/l,n)-.12)*smoothstep(rad*1.9,rad*.3,l);}
      gl_FragColor=vec4(vec3(clamp(1.-o/9.*2.1,0.,1.)),1.);}`);
    // Sunlight caught in the damp air: march along each view ray and ask the shadow map whether the sun reaches that spot
    const mRay = pass({ d: { value: null }, sm: { value: null }, sv: { value: new THREE.Matrix4() }, inv: { value: new THREE.Matrix4() }, eye: { value: new THREE.Vector3() } }, `uniform sampler2D d,sm;uniform mat4 sv,inv;uniform vec3 eye;
      float un2(vec4 v){return dot(v,vec4(1./16777216.,1./65536.,1./256.,1.)*(255./256.));}
      void main(){vec4 q=inv*vec4(u*2.-1.,texture2D(d,u).r*2.-1.,1.);vec3 p=q.xyz/q.w-eye;float l=length(p);vec3 v=p/l;l=min(l,${opt.mobile ? '32.' : '46.'});float j=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));float o=0.;const int N=${opt.mobile ? 10 : 18};
      for(int i=0;i<N;i++){float t=l*(float(i)+j)/float(N);vec4 s=sv*vec4(eye+v*t,1.);vec3 c=s.xyz/s.w;float lit=1.;if(c.x>0.&&c.x<1.&&c.y>0.&&c.y<1.&&c.z<1.)lit=step(c.z,un2(texture2D(sm,c.xy))+.0015);o+=lit*exp(-t*.02);}
      float ph=.35+1.5*pow(max(dot(v,${glsl(SUN)}),0.),3.);gl_FragColor=vec4(vec3(o/float(N)*l*.0052*ph),1.);}`);
    const mEye = pass({ t: { value: null }, p: { value: null }, k: { value: 1 } }, 'uniform sampler2D t,p;uniform float k;void main(){float s=0.;for(int y=0;y<5;y++)for(int x=0;x<7;x++){vec2 q=(vec2(x,y)+.5)/vec2(7.,5.);s+=log(max(dot(texture2D(t,q).rgb,vec3(.21,.72,.07)),.01));}float e=clamp(.30/exp(s/35.),.62,1.75);gl_FragColor=vec4(mix(texture2D(p,vec2(.5)).r,e,k),0.,0.,1.);}');
    let ray, eyeA, eyeB, fresh = true;
    const mDown = pass({ t: { value: null }, e: { value: new THREE.Vector2() }, k: { value: 1 } }, 'uniform sampler2D t;uniform vec2 e;uniform float k;void main(){vec3 c=vec3(0.);for(int y=-1;y<=2;y++)for(int x=-1;x<=2;x++)c+=min(texture2D(t,u+(vec2(x,y)-.5)*e*1.5).rgb,vec3(12.));c/=16.;if(k>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.75,2.2,l);}gl_FragColor=vec4(c,1.);}');
    const mOut = pass({ t: { value: null }, a: { value: null }, b: { value: null }, c: { value: null }, e: { value: new THREE.Vector2() }, k: { value: new THREE.Vector2(1, 1) }, tm: time, sp: { value: 0 }, r: { value: null }, ex: { value: null }, re: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() } }, `uniform sampler2D t,a,b,c,r,ex;uniform vec2 e,k,re,px;uniform float tm,sp;
      vec3 film(vec3 x){x*=1.18;mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=A*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081);return clamp(B*x,0.,1.);}
      void main(){vec2 v=u-.5;vec3 x=texture2D(t,u).rgb;vec3 nb=texture2D(t,u+vec2(px.x,0.)).rgb+texture2D(t,u-vec2(px.x,0.)).rgb+texture2D(t,u+vec2(0.,px.y)).rgb+texture2D(t,u-vec2(0.,px.y)).rgb;x=clamp(x+(x-nb*.25)*.45,min(x,nb*.25)*.6,max(x,nb*.25)*1.5);float blur=sp*smoothstep(.22,.75,length(v*vec2(1.,.8)));if(blur>.001){for(int i=1;i<5;i++)x+=texture2D(t,u-v*blur*float(i)*.012).rgb;x/=5.;}
      if(k.x>.5){float o=0.;for(int j=0;j<2;j++)for(int i=0;i<2;i++)o+=texture2D(a,u+(vec2(i,j)*2.-1.)*e).r;x*=mix(1.,o*.25,.85);}
      if(re.x>0.){float g=0.;for(int j=0;j<2;j++)for(int i=0;i<2;i++)g+=texture2D(r,u+(vec2(i,j)*2.-1.)*re).r;x+=vec3(1.,.86,.62)*g*.25;}
      if(k.y>.5){x+=texture2D(b,u).rgb*.05+texture2D(c,u).rgb*.07;}
      x*=texture2D(ex,vec2(.5)).r;x*=1.-.34*dot(v,v)*1.7;x=film(x);float l=dot(x,vec3(.2126,.7152,.0722));x=mix(vec3(l),x,.9);x=mix(x,x*vec3(1.04,1.,.93),l);x=pow(x,vec3(1./2.2));
      float g=fract(sin(dot(gl_FragCoord.xy+mod(tm,7.)*61.,vec2(12.9898,78.233)))*43758.5453)-.5;x+=g*.018*(1.-l*.6);gl_FragColor=vec4(x,1.);}`);
    const run = (m, to) => { fs.material = m; renderer.setRenderTarget(to); renderer.render(fsS, flat); };
    function targets(W, H) {
      for (const o of [rt, ao, b1, b2, ray]) if (o) { o.depthTexture?.dispose(); o.dispose(); } const T = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
      rt = new THREE.WebGLRenderTarget(W, H, { ...T, samples: 4 }); ray = null; if (post > 1) { rt.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); const q = hi ? 2 : 4; ray = new THREE.WebGLRenderTarget(Math.ceil(W / q), Math.ceil(H / q), { ...T, depthBuffer: false }); } if (!eyeA) { const E = { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }; eyeA = new THREE.WebGLRenderTarget(1, 1, E); eyeB = new THREE.WebGLRenderTarget(1, 1, E); fresh = true; } if (hi && post > 1) { ao = new THREE.WebGLRenderTarget(W >> 1, H >> 1, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }); } else ao = null;
      b1 = new THREE.WebGLRenderTarget(Math.max(2, W >> 2), Math.max(2, H >> 2), { ...T, depthBuffer: false }); b2 = new THREE.WebGLRenderTarget(Math.max(2, W >> 4), Math.max(2, H >> 4), { ...T, depthBuffer: false });
    }
    function draw(c, dt, mode, t) {
      time.value = t; car.pose(c); if (dt) track(c); particles(c, dt); camera(c, dt, mode, t); sky.position.copy(cam.position); road(c.x, c.z, !strips.warm); strips.warm = true;
      carAt.value.set(c.x, c.z, 0, c.surf === 'water' ? clamp(Math.abs(c.vf) / 6, .15, 1) : Math.max(0, carAt.value.w - dt * .8));
      const fx = -Math.sin(view.yaw), fz = -Math.cos(view.yaw), k = SR * 2 / sun.shadow.mapSize.x * 4, ah = SR * .55, cx = Math.round((c.x + fx * ah) / k) * k, cz = Math.round((c.z + fz * ah) / k) * k, cy = Math.round(c.y / k) * k; sun.target.position.set(cx, cy, cz); sun.position.copy(sun.target.position).addScaledVector(SUN, 110); shade.value.set(cx, cz, 0);
      const px = cam.position.x, pz = cam.position.z, q = opt.mobile ? .72 : 1; for (const o of flora) { const d = Math.hypot(o.x - px, o.z - pz), pad = o.tiny ? 10 : 24, vis = d < o.K.r * q + pad, nr = d < o.K.nd * q + pad, cs = !!o.K.big && Math.hypot(o.x - cx, o.z - cz) < SR + 40 || d < 20 && hi; for (const m of o.near) { m.visible = vis && (nr || !o.far.length); m.castShadow = cs; } for (const m of o.far) { m.visible = vis && !nr; m.castShadow = cs; } }
      for (const o of props) { const d = Math.hypot(o.x - px, o.z - pz); o.m.visible = d < 230; o.m.castShadow = d < 80; }
      pm.uniforms.px.value = rt.height / (2 * Math.tan(cam.fov * Math.PI / 360));
      renderer.setRenderTarget(rt); renderer.render(scene, cam);
      const U = mOut.uniforms; if (ao) { mAO.uniforms.d.value = rt.depthTexture; mAO.uniforms.pinv.value.copy(cam.projectionMatrixInverse); mAO.uniforms.proj.value.copy(cam.projectionMatrix); mAO.uniforms.res.value.set(ao.width, ao.height); run(mAO, ao); }
      if (ray && sun.shadow.map && sun.castShadow) { const m = mRay.uniforms; m.d.value = rt.depthTexture; m.sm.value = sun.shadow.map.texture; m.sv.value.copy(sun.shadow.matrix); m.inv.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); m.eye.value.copy(cam.position); run(mRay, ray); U.r.value = ray.texture; U.re.value.set(1 / ray.width, 1 / ray.height); } else U.re.value.set(0, 0);
      { mDown.uniforms.t.value = rt.texture; mDown.uniforms.e.value.set(1 / rt.width, 1 / rt.height); mDown.uniforms.k.value = 1; run(mDown, b1); mDown.uniforms.t.value = b1.texture; mDown.uniforms.e.value.set(1 / b1.width, 1 / b1.height); mDown.uniforms.k.value = 0; run(mDown, b2); }
      { mDown.uniforms.t.value = rt.texture; mDown.uniforms.e.value.set(4 / rt.width, 4 / rt.height); mEye.uniforms.t.value = rt.texture; mEye.uniforms.p.value = eyeA.texture; mEye.uniforms.k.value = fresh ? 1 : 1 - Math.exp(-1.3 * Math.max(dt, .001)); run(mEye, eyeB); [eyeA, eyeB] = [eyeB, eyeA]; fresh = false; U.ex.value = eyeA.texture; U.px.value.set(1 / rt.width, 1 / rt.height); }
      U.t.value = rt.texture; U.a.value = ao ? ao.texture : null; U.b.value = b1.texture; U.c.value = b2.texture; U.e.value.set(1 / (rt.width >> 1), 1 / (rt.height >> 1)); U.k.value.set(ao ? 1 : 0, post > 0 ? 1 : 0); U.sp.value = opt.calm || mode === 'title' ? 0 : clamp((Math.hypot(c.vx, c.vz) - 9) / 16, 0, 1); run(mOut, null);
    }
    const api = { draw, burst, renderer, scene, cam, view, setCar, get rays() { return !!ray; }, resize(W, H, pr) { renderer.setPixelRatio(pr); renderer.setSize(W, H, false); cam.aspect = W / H; targets(Math.max(2, Math.floor(W * pr)), Math.max(2, Math.floor(H * pr))); }, snap() { view.ready = false; strips.warm = false; fresh = true; }, dispose() { scene.traverse(m => { m.geometry?.dispose(); }); for (const m of [mAO, mRay, mEye, mDown, mOut]) m.dispose(); for (const o of [rt, ao, b1, b2, ray, eyeA, eyeB]) o?.dispose(); sun.shadow.map?.dispose(); env.dispose(); noiseT.dispose(); }, quality(n) { post = n >= 3 ? 0 : n >= 2 ? 1 : 2; }, shadows(on) { sun.castShadow = on; } }; return api;
  }
  window.Stage = { create, load };
})();
