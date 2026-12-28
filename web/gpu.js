// How things are lit and turned into a picture. Babylon.js runs the graphics card; the light itself is worked out here:
// one sun with two shadow maps, light from the whole sky, damp air that glows towards the sun, and a last pass like film.
(function () {
  const B = window.BABYLON, { clamp, smooth, lerp, rng } = World;
  const SUN = (() => { const v = [-0.60, 0.70, 0.40], l = Math.hypot(...v); return v.map(k => k / l); })(), HAZE = [.62, .71, .66], f4 = v => `vec3(${v.map(n => n.toFixed(4)).join(',')})`;

  // ---------- Pieces of shader shared by everything ----------
  const NOISY = `uniform sampler2D nz;`;
  const AIR = `
    vec3 hazeAt(vec3 d){float s=max(dot(d,${f4(SUN)}),0.);return ${f4(HAZE)}*(.86+.5*max(d.y,0.))+vec3(.85,.62,.34)*(pow(s,4.)*.45+pow(s,24.)*.5);}
    vec3 addHaze(vec3 c,vec3 ray){float l=length(ray);vec3 d=ray/max(l,.001);float dens=.0058*(1.-.55*smoothstep(-.02,.22,d.y));return mix(c,hazeAt(d),1.-exp(-pow(l*dens,1.25)));}`;
  // Tilt a direction by a picture of bumps, without needing extra data on the shape
  const BUMP = `vec3 bumpBy(vec3 n,vec3 p,vec2 uv,vec2 m){vec3 a=dFdx(p),b=dFdy(p);vec2 s=dFdx(uv),t=dFdy(uv);vec3 q=cross(b,n),r=cross(n,a);vec3 T=q*s.x+r*t.x,U=q*s.y+r*t.y;float k=inversesqrt(max(max(dot(T,T),dot(U,U)),1e-12));return normalize(T*(m.x*k)+U*(m.y*k)+n);}`;
  const SKY = [.05, .2, .4, .62, .85, 1]; // how blurred each row of the sky picture is
  const LIGHT = (soft) => `
    uniform sampler2D skyT;uniform highp sampler2DShadow shA,shB;uniform mat4 mA,mB;uniform vec4 shK;
    vec3 skyRow(vec3 d,float r){vec2 q=vec2(atan(d.z,d.x)*.1591549+.5,acos(clamp(d.y,-1.,1.))*.3183099);q.y=(clamp(q.y,.006,.994)+r)/6.;return textureLod(skyT,q,0.).rgb;}
    vec3 skyAt(vec3 d,float rough){float x=rough<.2?(rough-.05)/.15:rough<.4?1.+(rough-.2)/.2:rough<.62?2.+(rough-.4)/.22:3.+(rough-.62)/.23;x=clamp(x,0.,4.);float a=floor(x);return mix(skyRow(d,a),skyRow(d,min(a+1.,4.)),x-a);}
    float tap(highp sampler2DShadow s,vec3 c){return texture(s,c);}
    // Is this spot in the sun? The near map is sharp, the far one covers the rest
    float sunAt(vec3 w,vec3 n){
      if(shK.z<.5)return 1.;float nl=max(dot(n,${f4(SUN)}),0.);vec3 q=w+n*(.018+.03*(1.-nl));vec3 c=(mA*vec4(q,1.)).xyz*.5+.5;vec2 e=abs(c.xy-.5);float m=max(e.x,e.y),o=0.;
      if(m<.49&&c.z<1.){float j=6.2831*fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));vec2 r=vec2(cos(j),sin(j))*shK.x*1.5;c.z-=.0006;
        ${soft ? 'o=tap(shA,c)*.2+(tap(shA,vec3(c.xy+r,c.z))+tap(shA,vec3(c.xy-r,c.z))+tap(shA,vec3(c.xy+vec2(-r.y,r.x),c.z))+tap(shA,vec3(c.xy+vec2(r.y,-r.x),c.z)))*.2;' : 'o=(tap(shA,vec3(c.xy+r,c.z))+tap(shA,vec3(c.xy-r,c.z)))*.5;'}
        if(m<.44)return o;}
      q=w+n*.09;c=(mB*vec4(q,1.)).xyz*.5+.5;e=abs(c.xy-.5);float m2=max(e.x,e.y);if(m2>.495||c.z>1.)return 1.;c.z-=.0012;vec2 r=vec2(.7,.35)*shK.y;float f=(tap(shB,vec3(c.xy+r,c.z))+tap(shB,vec3(c.xy-r,c.z))+tap(shB,vec3(c.xy+vec2(-r.y,r.x),c.z))+tap(shB,vec3(c.xy+vec2(r.y,-r.x),c.z)))*.25;f=mix(f,1.,smoothstep(.44,.495,m2));
      return m<.49?mix(o,f,smoothstep(.44,.49,m)):f;}
    const vec3 SUNC=vec3(8.2,6.53,4.39);
    vec3 hemi(vec3 n){return mix(vec3(.147,.102,.03),vec3(.62,.73,.75),n.y*.5+.5)*2.5;}
    float ggx(float nl,float nv,float nh,float a){float a2=a*a,d=nh*nh*(a2-1.)+1.;float g=.5/max(nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2),1e-4);return a2/(3.14159*d*d)*g;}
    vec2 envK(float r,float nv){vec4 c=r*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);float a=min(c.x*c.x,exp2(-9.28*nv))*c.x+c.y;return vec2(-1.04,1.04)*a+c.zw;}`;
  // A solid surface: colour, roughness, metal, a clear coat, and how much sky it sees
  const SURF = `
    vec3 gA=vec3(.5),gGlow=vec3(0.);float gR=.8,gM=0.,gC=0.,gO=1.,gE=.5,gT=1.,gS=1.;
    vec3 lit(vec3 n,vec3 g,vec3 v,float sun){
      float a=max(gR*gR,.003),nv=max(dot(n,v),1e-3),nl=max(dot(n,${f4(SUN)}),0.);vec3 h=normalize(v+${f4(SUN)});float nh=max(dot(n,h),0.),vh=max(dot(v,h),0.);vec3 f0=mix(vec3(.04),gA,gM),dif=gA*(1.-gM);float fr=pow(1.-vh,5.);
      vec3 E=SUNC*nl*sun;vec3 o=E*(dif*.3183*(1.-.04)+ggx(nl,nv,nh,a)*(f0+(1.-f0)*fr)*gS);
      vec3 r=reflect(-v,n);vec2 k=envK(gR,nv);float so=clamp(pow(nv+gO,exp2(-16.*gR-1.))-1.+gO,0.,1.);
      o+=dif*(hemi(n)*.3183+skyRow(n,5.)*gE)*gO+skyAt(r,gR)*(f0*k.x+k.y)*gE*1.6*so*gS;
      if(gC>0.){float cv=max(dot(g,v),1e-3),cn=max(dot(g,h),0.),cl=max(dot(g,${f4(SUN)}),0.),F=.04+.96*pow(1.-cv,5.);o*=1.-F*gC;o+=(SUNC*cl*sun*ggx(cl,cv,cn,.006)*(.04+.96*fr)+skyAt(reflect(-v,g),.05)*F*gE*1.7*gO)*gC;}
      return o+gGlow;}`;
  const HEAD = `precision highp float;precision highp int;precision highp sampler2DShadow;uniform vec3 eye;uniform vec4 clk;uniform vec4 carAt;varying vec3 vW;varying vec3 vN;`;
  const SHARED = ['world', 'view', 'viewProjection', 'eye', 'clk', 'carAt', 'mA', 'mB', 'shK', 'shade', 'sq', 'sqAt', 'sqAx', 'paint', 'lamps', 'mudK', 'mudR'];

  // ---------- A material: my own shader code dropped into a common frame ----------
  // kind.vert may move p (place) and n (direction); kind.surf sets gA, gR, n ... ; kind.end changes the final colour c
  function maker(scene, G, opt) {
    const all = [];
    function material(name, k) {
      const at = ['position', 'normal', ...Object.keys(k.attr || {})], decl = Object.entries(k.attr || {}).map(([n, t]) => `attribute ${t} ${n};`).join(''), vary = k.vary || '', tex = k.tex || {}, uni = k.uni || {};
      const vs = (shadow) => `precision highp float;attribute vec3 position;attribute vec3 normal;${decl}
        #ifdef THIN_INSTANCES
        attribute vec4 world0,world1,world2,world3;
        #endif
        uniform mat4 world,viewProjection;uniform vec3 eye;uniform vec4 clk,carAt;${shadow ? 'varying vec2 vU;' : 'varying vec3 vW,vN;' + vary}${NOISY}${k.vhead || ''}
        void main(){mat4 M=world;
        #ifdef THIN_INSTANCES
        M=world*mat4(world0,world1,world2,world3);
        #endif
        vec3 p=position,n=normal;${shadow ? '\n#define SHADOW\n' + (k.cut ? 'vU=uv;' : 'vU=vec2(0.);') : ''}${k.vert || ''}
        vec4 w=M*vec4(p,1.);vec3 wn=normalize(mat3(M)*(n/vec3(dot(M[0].xyz,M[0].xyz),dot(M[1].xyz,M[1].xyz),dot(M[2].xyz,M[2].xyz))));${k.vend || ''}
        ${shadow ? '' : 'vW=w.xyz;vN=wn;'}gl_Position=viewProjection*w;}`;
      const fs = `${HEAD}${vary}${NOISY}${AIR}${BUMP}${LIGHT(!opt.mobile)}${SURF}${Object.keys(tex).map(t => `uniform sampler2D ${t};`).join('')}${Object.entries(uni).map(([n, v]) => `uniform ${Array.isArray(v) ? 'vec' + v.length : 'float'} ${n};`).join('')}${k.head || ''}
        void main(){vec3 n=normalize(vN),v=normalize(eye-vW);${k.two ? 'if(!gl_FrontFacing)n=-n;' : ''}vec3 g=n;float al=1.;${k.surf}
        float sun=${k.sun || 'sunAt(vW,g)'};vec3 c=${k.lit || 'lit(n,g,v,sun)'};${k.end || ''}${k.raw ? '' : 'c=addHaze(c,vW-eye);'}gl_FragColor=vec4(c,al);}`;
      const setup = (m, shadow) => { m.backFaceCulling = !(k.two || shadow); m.sideOrientation = B.Material.CounterClockWiseSideOrientation; m.onBindObservable.add(mesh => G.bind(m.getEffect(), mesh, k, shadow)); all.push(m); return m; };
      const texs = Object.keys(tex), mk = (nm, v, f, blend, tx) => new B.ShaderMaterial(nm, scene, { vertexSource: v, fragmentSource: f }, { attributes: at, uniforms: [...SHARED, ...Object.keys(uni)], samplers: tx, needAlphaBlending: blend });
      const m = setup(mk(name, vs(false), fs, !!k.blend, ['nz', 'skyT', 'shA', 'shB', ...texs]), false);
      if (k.blend) { m.disableDepthWrite = true; if (k.blend === 2) m.alphaMode = B.Constants.ALPHA_COMBINE; } if (k.lift) { m.zOffset = -k.lift; m.zOffsetUnits = -k.lift * 2; }
      const shadow = k.noShadow ? null : setup(mk(name + '-shadow', vs(true), `precision highp float;varying vec2 vU;${k.cut ? 'uniform sampler2D cutT;' : ''}void main(){${k.cut ? 'if(texture2D(cutT,vU).g<.36)discard;' : ''}gl_FragColor=vec4(1.);}`, false, k.cut ? ['cutT', 'nz'] : ['nz']), true);
      for (const t of texs) m.setTexture(t, tex[t]); m.setTexture('nz', G.noise); m.setTexture('skyT', G.sky); if (shadow) { shadow.setTexture('nz', G.noise); if (k.cut) shadow.setTexture('cutT', k.cut); }
      return { m, shadow, k };
    }
    return { material, dispose() { for (const m of all) m.dispose(true, false); } };
  }

  // ---------- Pictures ----------
  const FILES = ['cards_c', 'cards_n', 'plants_c', 'plants_n', 'clay_c', 'clay_n', 'grit_c', 'mud_c', 'mud_n', 'litter_c', 'litter_n', 'moss_c', 'bark_c', 'bark_n', 'sky'], EDGE = new Set(['cards_c', 'cards_n', 'plants_c', 'plants_n']);
  let engine = null, shelf = null; // one graphics engine for the life of the page; pictures live in a scene of their own
  function start(canvas) { if (!B) throw new Error('babylon'); if (engine) return engine; if (!B.Engine.isSupported()) throw new Error('webgl'); engine = new B.Engine(canvas, false, { powerPreference: 'high-performance', stencil: false, depth: false, alpha: false, audioEngine: false, preserveDrawingBuffer: false }, false); if (engine.webGLVersion < 2) throw new Error('webgl'); shelf = new B.Scene(engine); return engine; }
  function load(progress) {
    const out = {}; let done = 0;
    return Promise.all(FILES.map(f => new Promise((ok, no) => { const t = new B.Texture('img/' + f + '.webp', shelf, { noMipmap: false, invertY: true, samplingMode: B.Texture.TRILINEAR_SAMPLINGMODE, useSRGBBuffer: !f.endsWith('_n'), onLoad: () => { out[f] = t; progress(++done / FILES.length); ok(); }, onError: () => no(new Error('img/' + f)) }); t.anisotropicFilteringLevel = 8; if (EDGE.has(f)) t.wrapU = t.wrapV = B.Texture.CLAMP_ADDRESSMODE; if (f === 'sky') { t.wrapV = B.Texture.CLAMP_ADDRESSMODE; t.anisotropicFilteringLevel = 1; } }))).then(() => out);
  }
  const NN = 256; let noiseData = null, noiseTex = null;
  function noise() {
    if (noiseTex) return noiseTex; const n = NN, d = new Uint8Array(n * n * 4), R = rng(5);
    for (let c = 0; c < 4; c++) {
      const out = new Float32Array(n * n); let amp = 1, tot = 0;
      for (let f = [4, 8, 16, 32][c]; f <= 128; f *= 2) { const lat = Array.from({ length: f * f }, R); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n * f, v = y / n * f, i = Math.floor(u), j = Math.floor(v), a = smooth(0, 1, u - i), b = smooth(0, 1, v - j), i1 = (i + 1) % f, j1 = (j + 1) % f; out[y * n + x] += amp * lerp(lerp(lat[j * f + i], lat[j * f + i1], a), lerp(lat[j1 * f + i], lat[j1 * f + i1], a), b); } tot += amp; amp *= 0.55; }
      for (let i = 0; i < n * n; i++) d[i * 4 + c] = clamp((out[i] / tot - 0.5) * 1.9 + 0.5, 0, 1) * 255;
    }
    noiseData = d; noiseTex = B.RawTexture.CreateRGBATexture(d, n, n, shelf, true, false, B.Texture.TRILINEAR_SAMPLINGMODE); noiseTex.wrapU = noiseTex.wrapV = B.Texture.WRAP_ADDRESSMODE; noiseTex.anisotropicFilteringLevel = 4; return noiseTex;
  }
  const nAt = (u, v, c) => { const x = ((u % 1) + 1) % 1 * NN, y = ((v % 1) + 1) % 1 * NN, i = x | 0, j = y | 0, a = x - i, b = y - j, g = (p, q) => noiseData[((q % NN) * NN + p % NN) * 4 + c] / 255; return lerp(lerp(g(i, j), g(i + 1, j), a), lerp(g(i, j + 1), g(i + 1, j + 1), a), b); };

  // The sky and jungle as a truck would mirror them: one sharp row and five more, each blurred by the exact shape a rough
  // surface scatters light with. The last row is the light a matt surface gathers.
  let skyTex = null; const TURN = Math.atan2(SUN[2], SUN[0]) / 6.28318 + .5 - .5947;
  async function skyPicture() {
    if (skyTex) return skyTex; noise(); const W = 256, H = 128, LW = 64, LH = 32, im = new Image(); im.src = 'img/sky.webp'; await im.decode(); const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, 512, 256); const px = g.getImageData(0, 0, 512, 256).data;
    const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, mixv = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
    const haze = d => { const s = Math.max(0, d[0] * SUN[0] + d[1] * SUN[1] + d[2] * SUN[2]), a = s ** 4 * .45 + s ** 24 * .5, h = .86 + .5 * Math.max(d[1], 0); return [HAZE[0] * h + .85 * a, HAZE[1] * h + .62 * a, HAZE[2] * h + .34 * a]; };
    const look = d => { const el = Math.asin(clamp(d[1], -1, 1)) * 57.29578, u = ((Math.atan2(d[2], d[0]) / 6.28318 + .5 - TURN) % 1 + 1) % 1, v = clamp((90 - el) / 100.8, 0, .985), i = (Math.min(255, v * 256 | 0) * 512 + Math.min(511, u * 512 | 0)) * 4; let c = [0, 1, 2].map(k => GEO.lin(px[i + k] / 255) ** 1.12 * 1.75); const s = Math.max(0, d[0] * SUN[0] + d[1] * SUN[1] + d[2] * SUN[2]), gl = s ** 180 * 1.2; c = [c[0] + gl, c[1] + gl * .9, c[2] + gl * .7]; const az = Math.atan2(d[0], -d[2]), hz = haze(d); c = mixv(c, hz, 1 - sm(-.02, .24, d[1])); const tr = .18 + .22 * nAt(az * .6, .4, 1) + .1 * nAt(az * 3, .8, 3); c = mixv(c, [.035, .06, .02].map(k => k * (1 + 1.6 * sm(-.1, .4, d[1]))), 1 - sm(tr - .05, tr + .05, d[1])); return mixv(c, [.12, .06, .03], 1 - sm(-.2, -.02, d[1])); };
    const dir = (x, y, w, h) => { const a = ((x + .5) / w - .5) * 6.28318, b = (y + .5) / h * Math.PI; return [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)]; }, out = new Uint16Array(W * H * 6 * 4), half = B.ToHalfFloat, put = (x, y, r, c) => { const i = ((r * H + y) * W + x) * 4; for (let k = 0; k < 3; k++) out[i + k] = half(c[k]); out[i + 3] = 15360; };
    const src = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = look(dir(x, y, W, H)); put(x, y, 0, c); src.push(c); }
    const low = new Float32Array(LW * LH * 3), D = new Float32Array(LW * LH * 4); for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) { const i = y * LW + x, d = dir(x, y, LW, LH); D.set([...d, Math.sin((y + .5) / LH * Math.PI)], i * 4); for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) { const c = src[(y * 4 + b) * W + x * 4 + a]; for (let k = 0; k < 3; k++) low[i * 3 + k] += c[k] / 16; } }
    for (let r = 1; r < 6; r++) {
      const a2 = SKY[r] ** 4, L = new Float32Array(LW * LH * 3); for (let i = 0; i < LW * LH; i++) { let R = 0, Gg = 0, Bb = 0, t = 0; const nx = D[i * 4], ny = D[i * 4 + 1], nz = D[i * 4 + 2]; for (let j = 0; j < LW * LH; j++) { const nl = nx * D[j * 4] + ny * D[j * 4 + 1] + nz * D[j * 4 + 2]; if (nl <= 0) continue; let w; if (r === 5) w = nl * D[j * 4 + 3]; else { const nh2 = (1 + nl) / 2, q = nh2 * (a2 - 1) + 1; w = a2 / (q * q) * nl * D[j * 4 + 3]; } R += low[j * 3] * w; Gg += low[j * 3 + 1] * w; Bb += low[j * 3 + 2] * w; t += w; } L[i * 3] = R / t; L[i * 3 + 1] = Gg / t; L[i * 3 + 2] = Bb / t; }
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = (x + .5) / W * LW - .5, v = clamp((y + .5) / H * LH - .5, 0, LH - 1), i = Math.floor(u), j = Math.min(LH - 2, v | 0), a = u - i, b = v - j, q = (p, s) => (s * LW + (p + LW) % LW) * 3, c = [0, 1, 2].map(k => lerp(lerp(L[q(i, j) + k], L[q(i + 1, j) + k], a), lerp(L[q(i, j + 1) + k], L[q(i + 1, j + 1) + k], a), b)); put(x, y, r, c); }
    }
    skyTex = B.RawTexture.CreateRGBATexture(out, W, H * 6, shelf, false, false, B.Texture.BILINEAR_SAMPLINGMODE, B.Constants.TEXTURETYPE_HALF_FLOAT); skyTex.wrapU = B.Texture.WRAP_ADDRESSMODE; skyTex.wrapV = B.Texture.CLAMP_ADDRESSMODE; return skyTex;
  }

  // ---------- One frame ----------
  function frame(scene, opt) {
    const G = { noise: noise(), sky: skyTex, eye: [0, 0, 0], clk: [0, 0, 0, 0], carAt: [0, 0, 0, 0], shade: [0, 0], shK: [0, 0, 1, 0], paint: [.6, .3, .1], lamps: [0, 0, 0, 0], mudK: [.16, 0], mudR: [.44, 0], post: 2, shadows: true }, V3 = (a) => new B.Vector3(a[0], a[1], a[2]);
    const cam = new B.FreeCamera('eye', B.Vector3.Zero(), scene); cam.minZ = .2; cam.maxZ = 700; cam.inputs.clear(); cam.layerMask = 0x0FFFFFFF & ~(1 << 20); scene.activeCamera = cam; scene.autoClear = true; scene.clearColor = new B.Color4(0, 0, 0, 1); scene.skipPointerMovePicking = true; scene.skipPointerDownPicking = scene.skipPointerUpPicking = true; scene.blockMaterialDirtyMechanism = true; scene.autoClearDepthAndStencil = true;
    // Two views from the sun: one tight round the truck, one wide
    const RA = opt.mobile ? 9 : 11, RB = opt.mobile ? 40 : 56, size = [opt.mobile ? 1024 : 2048, opt.mobile ? 1024 : 2560];
    const maps = [RA, RB].map((r, i) => {
      const c = new B.FreeCamera('sun' + i, B.Vector3.Zero(), scene); c.mode = 1; c.orthoLeft = c.orthoBottom = -r; c.orthoRight = c.orthoTop = r; c.minZ = 1; c.maxZ = 230; c.inputs.clear();
      const t = new B.RenderTargetTexture('sun' + i, size[i], scene, { generateMipMaps: false, generateDepthBuffer: true, type: 0, samplingMode: 1, noColorAttachment: true }); t.createDepthStencilTexture(B.Constants.LESS, true); t.activeCamera = c; t.renderList = []; t.renderParticles = t.renderSprites = false; t.noPrePassRenderer = true; t.refreshRate = 0; scene.customRenderTargets.push(t); t.onClearObservable.add(e => e.clear(null, false, true, false)); return { r, c, t, M: B.Matrix.Identity(), px: size[i] };
    });
    G.shK[0] = 1 / size[0]; G.shK[1] = 1 / size[1]; const gl = engine._gl;
    G.bind = (e, mesh, k, shadow) => {
      if (k.leaf && !shadow) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); else gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      e.setFloat3('eye', ...G.eye); e.setFloat4('clk', ...G.clk); e.setFloat4('carAt', ...G.carAt); if (k.wheel) { const q = mesh?.metadata?.sq; e.setFloat4('sq', ...(q ? q.up : [0, 1, 0, 9])); e.setFloat4('sqAt', ...(q ? q.at : [0, 0, 0, 0])); e.setFloat4('sqAx', ...(q ? q.ax : [1, 0, 0, 0])); }
      if (shadow) return; e.setMatrix('mA', maps[0].M); e.setMatrix('mB', maps[1].M); e.setFloat4('shK', G.shK[0], G.shK[1], G.shadows ? 1 : 0, 0); e.setDepthStencilTexture('shA', maps[0].t); e.setDepthStencilTexture('shB', maps[1].t); if (k.ground) e.setFloat2('shade', ...G.shade); if (k.car) { e.setFloat3('paint', ...G.paint); e.setFloat4('lamps', ...G.lamps); e.setFloat2('mudK', ...G.mudK); e.setFloat2('mudR', ...G.mudR); }
    };
    function aimSun(x, y, z, fx, fz) { maps.forEach((m, i) => { const ah = i ? m.r * .55 : 1.2, k = m.r * 2 / m.px * 4, a = [x + fx * ah, y, z + fz * ah].map(v => Math.round(v / k) * k); if (i) G.shade = [a[0], a[2]]; m.c.position.set(a[0] + SUN[0] * 110, a[1] + SUN[1] * 110, a[2] + SUN[2] * 110); m.c.setTarget(V3(a)); m.c.computeWorldMatrix(true); m.c.getViewMatrix(true).multiplyToRef(m.c.getProjectionMatrix(true), m.M); m.at = a; }); }

    // ---------- The film pass ----------
    const fx = new B.EffectRenderer(engine), U = 'precision highp float;varying vec2 vUV;\n#define u vUV\n', pass = (name, uniformNames, samplerNames, f) => new B.EffectWrapper({ engine, name, useShaderStore: false, fragmentShader: U + f, uniformNames: ['scale', ...uniformNames], samplerNames });
    const pAO = pass('ao', ['pinv', 'proj', 'res'], ['d'], `uniform highp sampler2D d;uniform mat4 pinv,proj;uniform vec2 res;
      vec3 P(vec2 q){vec4 p=pinv*vec4(q*2.-1.,texture2D(d,q).r*2.-1.,1.);return p.xyz/p.w;}
      void main(){vec3 p=P(u);if(-p.z>70.){gl_FragColor=vec4(1.);return;}vec2 e=1./res;vec3 a=P(u+vec2(e.x,0.))-p,b=p-P(u-vec2(e.x,0.)),c=P(u+vec2(0.,e.y))-p,g=p-P(u-vec2(0.,e.y));vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(g.z)?c:g));
      vec2 px=floor(mod(gl_FragCoord.xy,4.));float r0=(px.x+px.y*4.)*.3927;float o=0.;float rad=.62;float s=rad*proj[1][1]*.5/-p.z;s=min(s,.12);
      for(int i=0;i<9;i++){float f=float(i);float an=r0+f*2.4;float r=s*sqrt((f+.6)/9.);vec2 q=u+vec2(cos(an)*res.y/res.x,sin(an))*r;vec3 v=P(q)-p;float l=length(v);o+=max(0.,dot(v/l,n)-.12)*smoothstep(rad*1.9,rad*.3,l);}
      gl_FragColor=vec4(vec3(clamp(1.-o/9.*2.1,0.,1.)),1.);}`);
    // Sunlight caught in the damp air: march along each view ray and ask the wide shadow map whether the sun reaches that spot
    const pRay = pass('ray', ['mB', 'inv', 'eye'], ['d', 'shB'], `precision highp sampler2DShadow;uniform highp sampler2D d;uniform highp sampler2DShadow shB;uniform mat4 mB,inv;uniform vec3 eye;
      void main(){vec4 q=inv*vec4(u*2.-1.,texture2D(d,u).r*2.-1.,1.);vec3 p=q.xyz/q.w-eye;float l=length(p);vec3 v=p/l;l=min(l,${opt.mobile ? '32.' : '46.'});float j=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));float o=0.;const int N=${opt.mobile ? 10 : 18};
      for(int i=0;i<N;i++){float t=l*(float(i)+j)/float(N);vec3 c=(mB*vec4(eye+v*t,1.)).xyz*.5+.5;float lit=1.;if(c.x>0.&&c.x<1.&&c.y>0.&&c.y<1.&&c.z<1.)lit=texture(shB,vec3(c.xy,c.z-.0015));o+=lit*exp(-t*.02);}
      float ph=.35+1.5*pow(max(dot(v,${f4(SUN)}),0.),3.);gl_FragColor=vec4(vec3(o/float(N)*l*.0052*ph),1.);}`);
    const pEye = pass('eye', ['k'], ['t', 'p'], 'uniform sampler2D t,p;uniform float k;void main(){float s=0.;for(int y=0;y<5;y++)for(int x=0;x<7;x++){vec2 q=(vec2(x,y)+.5)/vec2(7.,5.);s+=log(max(dot(texture2D(t,q).rgb,vec3(.21,.72,.07)),.01));}float e=clamp(.30/exp(s/35.),.62,1.75);gl_FragColor=vec4(mix(texture2D(p,vec2(.5)).r,e,k),0.,0.,1.);}');
    const pDown = pass('down', ['e', 'k'], ['t'], 'uniform sampler2D t;uniform vec2 e;uniform float k;void main(){vec3 c=vec3(0.);for(int y=-1;y<=2;y++)for(int x=-1;x<=2;x++)c+=min(texture2D(t,u+(vec2(x,y)-.5)*e*1.5).rgb,vec3(12.));c/=16.;if(k>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.75,2.2,l);}gl_FragColor=vec4(c,1.);}');
    const pOut = pass('out', ['e', 'k', 're', 'px', 'tm', 'sp'], ['t', 'a', 'b', 'c', 'r', 'ex'], `uniform sampler2D t,a,b,c,r,ex;uniform vec2 e,k,re,px;uniform float tm,sp;
      vec3 film(vec3 x){x*=1.18;mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),D=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=A*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081);return clamp(D*x,0.,1.);}
      void main(){vec2 v=u-.5;vec3 x=texture2D(t,u).rgb;vec3 nb=texture2D(t,u+vec2(px.x,0.)).rgb+texture2D(t,u-vec2(px.x,0.)).rgb+texture2D(t,u+vec2(0.,px.y)).rgb+texture2D(t,u-vec2(0.,px.y)).rgb;x=clamp(x+(x-nb*.25)*.45,min(x,nb*.25)*.6,max(x,nb*.25)*1.5);float blur=sp*smoothstep(.22,.75,length(v*vec2(1.,.8)));if(blur>.001){for(int i=1;i<5;i++)x+=texture2D(t,u-v*blur*float(i)*.012).rgb;x/=5.;}
      if(k.x>.5){float o=0.;for(int j=0;j<2;j++)for(int i=0;i<2;i++)o+=texture2D(a,u+(vec2(i,j)*2.-1.)*e).r;x*=mix(1.,o*.25,.85);}
      if(re.x>0.){float g=0.;for(int j=0;j<2;j++)for(int i=0;i<2;i++)g+=texture2D(r,u+(vec2(i,j)*2.-1.)*re).r;x+=vec3(1.,.86,.62)*g*.25;}
      if(k.y>.5){x+=texture2D(b,u).rgb*.05+texture2D(c,u).rgb*.07;}
      x*=texture2D(ex,vec2(.5)).r;x*=1.-.34*dot(v,v)*1.7;x=film(x);float l=dot(x,vec3(.2126,.7152,.0722));x=mix(vec3(l),x,.9);x=mix(x,x*vec3(1.04,1.,.93),l);x=pow(x,vec3(1./2.2));
      float g=fract(sin(dot(gl_FragCoord.xy+mod(tm,7.)*61.,vec2(12.9898,78.233)))*43758.5453)-.5;x+=g*.018*(1.-l*.6);gl_FragColor=vec4(x,1.);}`);
    const passes = [pAO, pRay, pEye, pDown, pOut], HF = B.Constants.TEXTURETYPE_HALF_FLOAT, tgt = (w, h, type = HF, mode = 2) => engine.createRenderTargetTexture({ width: Math.max(1, w), height: Math.max(1, h) }, { generateMipMaps: false, generateDepthBuffer: false, type, samplingMode: mode }); let T = {}, W = 1, H = 1, fresh = true; const eyes = [tgt(1, 1, HF, 1), tgt(1, 1, HF, 1)];
    function size2(w, h) {
      if (w === W && h === H && T.main && T.post === G.post) return; W = w; H = h; for (const k of ['ao', 'ray', 'b1', 'b2']) T[k]?.dispose(); T.main?.dispose(); T = { post: G.post }; const hi = !opt.mobile;
      T.main = new B.RenderTargetTexture('main', { width: W, height: H }, scene, { generateMipMaps: false, type: HF, samplingMode: 2, generateDepthBuffer: true, doNotChangeAspectRatio: true }); T.main.createDepthStencilTexture(0, false, false, 4); T.main.samples = 4; if (T.main.renderTarget) T.main.renderTarget.resolveMSAADepth = G.post > 1; cam.outputRenderTarget = T.main;
      if (G.post > 1) { const q = hi ? 2 : 4; T.ray = tgt(Math.ceil(W / q), Math.ceil(H / q)); if (hi) T.ao = tgt(W >> 1, H >> 1, 0); } T.b1 = tgt(W >> 2, H >> 2); T.b2 = tgt(W >> 4, H >> 4);
    }
    const run = (p, to, set) => { p.onApplyObservable.clear(); p.onApplyObservable.add(() => { p.effect.setFloat2('scale', 1, 1); set(p.effect); }); fx.render(p, to); }, inv = new B.Matrix(), ip = new B.Matrix();
    let lens = [.9, 1, 0]; // field of view, shape of the screen, lift
    function look(eye, at, fov, lift) { G.eye = [eye.x, eye.y, eye.z]; cam.position.set(eye.x, eye.y, eye.z); cam.setTarget(new B.Vector3(at.x, at.y, at.z)); const p = B.Matrix.PerspectiveFovRH(fov * Math.PI / 180, W / H, cam.minZ, cam.maxZ, engine.isNDCHalfZRange), m = p.asArray().slice(); m[9] -= 2 * lift; cam.freezeProjectionMatrix(B.Matrix.FromArray(m)); lens = [fov, W / H, lift]; }
    function render(dt, t, speed) {
      maps.forEach(m => { m.t.refreshRate = G.shadows ? 1 : 0; }); scene.render(false, true); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); const V = cam.getViewMatrix(), P = cam.getProjectionMatrix(), main = T.main, tx = (e, n, o) => e._bindTexture(n, o.texture); P.invertToRef(ip); V.multiplyToRef(P, inv); inv.invert();
      if (T.ao) run(pAO, T.ao, e => { e.setDepthStencilTexture('d', main); e.setMatrix('pinv', ip); e.setMatrix('proj', P); e.setFloat2('res', W >> 1, H >> 1); });
      const ray = T.ray && G.shadows; if (ray) run(pRay, T.ray, e => { e.setDepthStencilTexture('d', main); e.setDepthStencilTexture('shB', maps[1].t); e.setMatrix('mB', maps[1].M); e.setMatrix('inv', inv); e.setFloat3('eye', ...G.eye); });
      run(pDown, T.b1, e => { e.setTexture('t', main); e.setFloat2('e', 1 / W, 1 / H); e.setFloat('k', 1); }); run(pDown, T.b2, e => { tx(e, 't', T.b1); e.setFloat2('e', 4 / W, 4 / H); e.setFloat('k', 0); });
      run(pEye, eyes[1], e => { e.setTexture('t', main); tx(e, 'p', eyes[0]); e.setFloat('k', fresh ? 1 : 1 - Math.exp(-1.3 * Math.max(dt, .001))); }); eyes.reverse(); fresh = false;
      run(pOut, null, e => { e.setTexture('t', main); tx(e, 'a', T.ao || T.b1); tx(e, 'b', T.b1); tx(e, 'c', T.b2); tx(e, 'r', ray ? T.ray : T.b1); tx(e, 'ex', eyes[0]); e.setFloat2('e', 2 / W, 2 / H); e.setFloat2('k', T.ao ? 1 : 0, G.post > 0 ? 1 : 0); e.setFloat2('re', ray ? 1 / T.ray.width : 0, ray ? 1 / T.ray.height : 0); e.setFloat2('px', 1 / W, 1 / H); e.setFloat('tm', t); e.setFloat('sp', speed); });
    }
    return Object.assign(G, { cam, maps, look, render, aimSun, size: size2, passesReady: () => passes.every(p => p.effect.isReady()), snap() { fresh = true; }, get lens() { return lens; }, get rays() { return !!T.ray; }, dispose() { for (const p of passes) p.dispose(); fx.dispose(); for (const k of ['ao', 'ray', 'b1', 'b2']) T[k]?.dispose(); T.main?.dispose(); for (const e of eyes) e.dispose(); } });
  }

  // Hand a shape to the graphics card. g: {p, n, i, u, c, ...extra: [numbers, how many per corner]}
  function mesh(scene, name, g, mat, extra = {}) {
    const m = new B.Mesh(name, scene), d = new B.VertexData(); d.positions = g.p; d.normals = g.n; d.indices = g.i || Uint32Array.from({ length: g.p.length / 3 }, (_, k) => k); if (g.u && g.u.length) d.uvs = g.u; d.applyToMesh(m, false); if (g.c && g.c.length) m.setVerticesData('tone', g.c, false, 3); for (const k in extra) m.setVerticesData(k, extra[k][0], false, extra[k][1]);
    m.material = mat.m; m.isPickable = false; m.alwaysSelectAsActiveMesh = false; m.metadata = { mat }; return m;
  }
  window.GPU = { start, load, noise, skyPicture, maker, frame, mesh, SUN, HAZE, f4, AIR, get engine() { return engine; }, TURN };
})();
