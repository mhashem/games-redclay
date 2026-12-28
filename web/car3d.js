// The trucks' looks: one shader for everything on a truck, the tools the bodies are drawn with, tyres and wheels, and the
// running gear that moves with the simulation (axles, coils, dampers, links, steering, the driver's arms).
(function () {
  const { clamp } = World, G = GEO, V = G.V, HP = G.HP, B = BABYLON;
  // name: [colour, roughness, metal, clear coat, how much mud sticks, kind]. Kinds: 1 paint, 2 brake lamp, 3 reversing lamp,
  // 4 headlamp, 5 amber, 6 rubber, 7 inside the cabin, 8 bare or cast metal, 9 cloth, 10 lit screen
  const MATS = {
    paint: ['#ffffff', .46, .1, .9, 1, 1], roof: ['#d9d2bd', .46, 0, .8, .55, 0], trim: ['#1a1b1a', .74, 0, 0, .85, 0], gloss: ['#0b0c0c', .22, 0, .5, .8, 0], rubber: ['#151514', .92, 0, 0, 1.2, 6], frame: ['#1c1c1a', .58, .25, 0, 1.05, 8], castiron: ['#3a3835', .72, .6, 0, 1.05, 8],
    steel: ['#8d8f8c', .40, .9, 0, .8, 8], satin: ['#55585a', .36, .85, 0, .75, 8], rim: ['#3a3c3e', .38, .75, .15, 1.15, 8], alloy: ['#a9aaa5', .36, .85, .1, 1.15, 8], bead: ['#9a9c98', .34, .92, 0, 1.15, 8], coil: ['#a3271a', .5, .1, .3, .5, 0], damper: ['#c2c4c4', .28, .9, 0, .5, 8], chrome: ['#d0d2d0', .10, 1, 0, .25, 0], mirror: ['#dfe4e6', .04, 1, 0, .1, 0],
    red: ['#6a0a06', .16, 0, .9, .4, 2], reverse: ['#c9cccb', .14, .1, .9, .4, 3], lamp: ['#c9d0d2', .10, .9, .9, .35, 4], drl: ['#e8eef0', .2, 0, .5, .2, 11], amber: ['#b04a0a', .16, 0, .9, .4, 5], orange: ['#c4470d', .55, 0, 0, .7, 0], rope: ['#b9772a', .9, 0, 0, .6, 9], hook: ['#8c1a12', .45, .2, .3, .6, 8],
    seam: ['#050505', .95, 0, 0, .3, 0], seat: ['#2c2a27', .82, 0, 0, 0, 7], dash: ['#1d1d1c', .80, 0, 0, 0, 7], skin: ['#a0694a', .52, 0, 0, 0, 7], shirt: ['#55654c', .92, 0, 0, 0, 9], jeans: ['#26313f', .95, 0, 0, 0, 9], hair: ['#1c130d', .8, 0, 0, 0, 7], belt: ['#17181a', .6, 0, 0, 0, 7], screenOn: ['#0a1c26', .2, 0, .4, 0, 10], green: ['#3d4a2b', .7, 0, 0, .5, 0], canvas: ['#7d6d4a', .98, 0, 0, .4, 9], canvasM: ['#7d6d4a', .98, 0, 0, .4, 9], shell: ['#1f2122', .42, 0, .3, .35, 0],
    glass: ['#0a1210', .045, 0, 0, .55, 0], screen: ['#0a1210', .045, 0, 0, .55, 0], glassback: ['#070808', .25, 0, .4, .4, 0]
  };
  const OPAQUE = { glass: .62, screen: .20 }; // how dark each kind of window is tinted

  function materials(make, tex) {
    const attr = { hue: 'vec4', feel: 'vec4' }, vary = 'varying vec3 vP,vL;varying vec4 vH,vF;';
    // Where a tyre meets the ground it goes flat and bulges sideways. sq: which way is up and how far down the ground is
    const flat = 'uniform vec4 sq,sqAt,sqAx;', press = 'if(sq.w<8.){vec3 r=w.xyz-sqAt.xyz;float b=-dot(r,sq.xyz),o=b-sq.w,x=dot(r,sqAx.xyz);float near=smoothstep(-.16,0.,o)*sqAt.w;w.xyz+=sqAx.xyz*sign(x)*near*.55*smoothstep(.05,.12,abs(x));if(o>0.)w.xyz+=sq.xyz*o;}';
    const vert = '\n#ifndef SHADOW\nvP=p;vL=n;vH=hue;vF=feel;\n#endif\n';
    // Clay cakes on from the sills up, behind the wheels and by chance; it has thickness, dries pale and hides what is under it
    const DIRT = `uniform vec2 mudK;vec3 dirtC;float dirt(vec3 P,vec3 L,float stick,float up){vec4 a=TRI(nz,P,.31),b=TRI(nz,P,1.7),d=TRI(nz,P,5.3);float wheel=step(1.05,stick),D=mudK.x;
      vec4 e=TRI(nz,P,11.);float grain=clamp((d.a*.40+e.a*.22+d.b*.22+b.a*.16-.5)*2.3+.5,0.,1.),line=P.y+(a.g-.5)*.55+(b.g-.5)*.16;
      // how likely each spot is to have been hit: thick at the sills and behind the wheels, thinning out upwards
      float body=smoothstep(.85,-.25,line)*(.34+.95*D)+smoothstep(1.6,2.4,P.z)*(.10+.35*D)-.10,rr=length(P.yz),tread=.34+.62*D-.20*smoothstep(.0,.012,rr-mudR.x)*(1.-D)+(a.r-.5)*.30+(b.g-.5)*.22;float p=clamp(mix(body,tread,wheel),0.,1.);
      float k=smoothstep(1.-p-.18,1.-p+.18,grain)*smoothstep(.02,.12,p);k=mix(k,clamp(tread*(.75+.5*grain)+smoothstep(.75,1.,D)*.3,0.,1.),wheel);float film=(D*.55+.10)*(.45+.55*max(smoothstep(.4,1.,up),smoothstep(1.3,.0,P.y)))*(.55+.6*a.r);k=max(k,film*mix(1.,1.5,wheel));
      vec3 m=TRI(tMud,P,.9).rgb;dirtC=mix(vec3(.33,.175,.095),m*vec3(1.25,.78,.55),.45)*(.80+.4*d.g)*(1.-.5*mudK.y);return clamp(k*min(stick,1.),0.,1.);}`;
    const TRI = 'uniform vec2 mudR;\n#define TRI(t,p,s) (texture2D(t,(p).zy*(s))*gW.x+texture2D(t,(p).xz*(s))*gW.y+texture2D(t,(p).xy*(s))*gW.z)\nvec3 gW;';
    const RELIEF = 'vec3 relief(vec3 n,float h){vec3 a=dFdx(vW),b=dFdy(vW);vec3 r=cross(b,n),s=cross(n,a);float d=dot(a,r);return normalize(abs(d)*n-sign(d)*(dFdx(h)*r+dFdy(h)*s));}';
    const kit = { attr, vary, vert, vhead: flat, vend: press, car: true, wheel: true, tex: { tMud: tex.mud_c } };
    const solid = make.material('truck', { ...kit, two: true, head: 'uniform vec3 paint;uniform vec4 lamps;' + TRI + '\n' + DIRT + RELIEF, surf: `
      gW=pow(abs(vL),vec3(4.));gW/=gW.x+gW.y+gW.z;int kd=int(vH.a+.5);gA=vH.rgb;gR=vF.x;gM=vF.y;gC=vF.z;float rel=0.;vec4 fine=TRI(nz,vP,11.);
      if(kd==1){float fr=pow(1.-max(dot(n,v),0.),2.);gA*=paint*(1.-.25*fr);gM=.18;gR=.42;gE=.8;g=normalize(g+(TRI(nz,vP,4.).rgb-.5)*.0035);}
      else if(kd==6){rel=(fine.g+fine.a*.6)*.0009;gA*=.8+.5*fine.b;}
      else if(kd==8){gR=clamp(gR+(fine.g-.5)*.30,.06,1.);gA*=.82+.36*fine.b;rel=fine.a*.0002;}
      else if(kd==9){float t=sin(vP.x*1500.)*sin(vP.y*1500.+vP.z*1500.);rel=t*.0002+fine.g*.0012;gA*=.85+.3*fine.b;gO=.55;}
      else if(kd==7){gO=.34;rel=fine.g*.0004;}
      else if(kd==2){gGlow=vec3(1.,.045,.012)*(.10+lamps.x*(4.+3.*max(dot(n,v),0.)));n=normalize(n+.12*vec3(sin(vP.x*420.),sin(vP.y*420.),0.));}
      else if(kd==3){gGlow=vec3(1.,.95,.86)*lamps.y*5.;n=normalize(n+.1*vec3(sin(vP.x*300.),0.,0.));}
      else if(kd==4){gGlow=vec3(1.,.97,.9)*lamps.z*3.;n=normalize(n+.22*vec3(sin(vP.x*260.),sin(vP.y*260.),0.));gE=1.;}else if(kd==11)gGlow=vec3(.9,.96,1.)*(.32+lamps.z*3.);else if(kd==5)gGlow=vec3(1.,.35,.03)*(.05+lamps.w*3.);else if(kd==10)gGlow=mix(vec3(.02,.10,.16),vec3(.5,.62,.6),smoothstep(.62,.7,texture2D(nz,vP.xy*3.).g))*.5;
      float up=normalize(vN).y,k=dirt(vP,vL,vF.w,up);if(vF.w>.05){rel+=k*.0035+k*fine.a*.0016;gA=mix(gA,dirtC,k*.95);gR=mix(gR,mix(.93,.34,mudK.y*(.4+.6*fine.g)),k);gM*=1.-k;gC*=1.-smoothstep(.1,.5,k);gGlow*=1.-k*.75;}
      gO*=mix(.42,1.,smoothstep(-.75,.35,up));n=relief(n,rel);` });
    const glass = make.material('glass', { ...kit, blend: 1, noShadow: true, two: true, head: TRI + '\n' + DIRT, surf: `gW=pow(abs(vL),vec3(4.));gW/=gW.x+gW.y+gW.z;gA=vH.rgb;gR=vF.x;gO=1.;gE=.62;float k=dirt(vP,vL,.62,0.)*.75;
      if(vH.a<.4){vec2 c=vec2(abs(vP.x)-.02,vP.y);float wipe=0.;for(int i=0;i<2;i++){vec2 q=vec2(vP.x-(i==0?.02:-.50),vP.y-.74);wipe=max(wipe,smoothstep(.56,.53,length(q))*smoothstep(-.02,.02,q.y));}k*=1.-.92*wipe;k+=.10*mudK.x*(1.-wipe);}
      gA=mix(gA,dirtC,k);gR=mix(gR,.9,k);gS=1.-k;al=mix(vH.a,1.,k*.8);`, lit: '(lit(n,g,v,sun)-gA*0.)', end: 'float fz=.04+.96*pow(1.-max(dot(n,v),0.),5.);c*=mix(al,1.,.75);al=max(al,fz);' });
    glass.m.alphaMode = B.Constants.ALPHA_PREMULTIPLIED; glass.m.backFaceCulling = true;
    const ink = decals(), print = make.material('print', { attr: { ...attr, uv: 'vec2' }, vary: vary + 'varying vec2 vU;', vert: vert + '\n#ifndef SHADOW\nvU=uv;\n#endif\n', vhead: flat, vend: press, car: true, wheel: true, noShadow: true, blend: 2, lift: 1, tex: { tMud: tex.mud_c, tInk: ink }, head: TRI + '\n' + DIRT, surf: 'gW=pow(abs(vL),vec3(4.));gW/=gW.x+gW.y+gW.z;vec4 t=texture2D(tInk,vU);gA=t.rgb;gR=.6;al=t.a;float k=dirt(vP,vL,vF.w,0.);gA=mix(gA,dirtC,k);al*=1.-smoothstep(.3,.8,k)*.8;' });
    print.m.backFaceCulling = true;
    return { solid, glass, print };
  }

  // Lettering: our own names, number plates and the writing on the tyres, all on one sheet
  let sheetT = null; const SPOT = { plate: [0, 0, 512, 128], plate2: [512, 0, 512, 256], ridge: [0, 128, 512, 64], atlas: [0, 192, 512, 80], mesa: [0, 272, 512, 80], tyre: [0, 384, 2048, 72] }, SIZES = ['ridge', 'atlas', 'mesa', 'clay'];
  function decals() {
    if (sheetT) return sheetT; const t = sheetT = new B.DynamicTexture('ink', { width: 2048, height: 1024 }, GPU.noise().getScene(), true), g = t.getContext(); g.clearRect(0, 0, 2048, 1024); const f = (s, w = 700) => `${w} ${s}px "Saira Condensed","Arial Narrow",sans-serif`;
    const plate = (x, y, w, h, s, z) => { g.fillStyle = '#e6e3d8'; g.fillRect(x, y, w, h); g.strokeStyle = '#23231f'; g.lineWidth = 8; g.strokeRect(x + 10, y + 10, w - 20, h - 20); g.fillStyle = '#23231f'; g.font = f(z); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x + w / 2, y + h / 2 + z * .04); }; plate(0, 0, 512, 128, 'RED CLAY', 88); plate(512, 0, 512, 256, 'RCR 24', 150);
    g.textAlign = 'center'; g.textBaseline = 'middle'; for (const [n, y, h] of [['RIDGE', 128, 64], ['ATLAS', 192, 80], ['MESA', 272, 80]]) { g.font = f(h * .92); if ('letterSpacing' in g) g.letterSpacing = h * .32 + 'px'; g.fillStyle = '#c9cbc8'; g.fillText(n, 256 + h * .16, y + h * .53); } if ('letterSpacing' in g) g.letterSpacing = '6px';
    g.fillStyle = '#bdbbb2'; SIZES.forEach((id, k) => { const y = 422 + k * 80; g.font = f(60); g.fillText('RED CLAY  M/T', 512, y); g.font = f(40, 600); g.fillText(Vehicles[id].tyre.size, 1076, y); g.font = f(60); g.fillText('RED CLAY  M/T', 1640, y); }); t.update(true); t.anisotropicFilteringLevel = 8; return t;
  }

  function build(sp, scene, M) {
    const root = new B.TransformNode(sp.id, scene), node = (parent, x = 0, y = 0, z = 0) => { const n = new B.TransformNode('part', scene); n.parent = parent; n.position.set(x, y, z); return n; }, body = node(root), bins = { solid: [], glass: [], print: [] }, meshes = [], q = new G.Quaternion(), e3 = {};
    root.rotationQuaternion = new B.Quaternion(); let half = null; // geometry waiting to be joined
    const add = (g, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
      const [col, rough, metal, coat, mud, kind] = MATS[mat], c = new G.Color(col), clear = OPAQUE[mat], bin = bins[clear ? 'glass' : 'solid']; g = g.flat(); e3.x = rx; e3.y = ry; e3.z = rz; if (rx || ry || rz) g.turn(q.setFromEuler(e3)); if (half) g.scale(half, half, half); g.translate(x, y, z); if (half?.after) half.after(g);
      const n = g.count, hue = [], feel = []; for (let i = 0; i < n; i++) { const t = g.c.length ? g.c[i * 3] : 1; hue.push(c.r * t, c.g * t, c.b * t, clear || kind); feel.push(rough, metal, coat * (t < .5 ? 0 : 1), mud); } bin.push({ g, hue, feel });
    };
    const flush = (to, wheel) => { const out = []; for (const k in bins) { if (!bins[k].length) continue; const P = { p: [], n: [], u: [] }, hue = [], feel = []; for (const b of bins[k]) { for (const v of b.g.p) P.p.push(v); for (const v of b.g.n) P.n.push(v); if (k === 'print') for (const v of b.g.u) P.u.push(v); for (const v of b.hue) hue.push(v); for (const v of b.feel) feel.push(v); } const m = GPU.mesh(scene, sp.id + '-' + k, P, M[k], { hue: [hue, 4], feel: [feel, 4] }); m.parent = to; if (k === 'glass') m.alphaIndex = 20; if (k === 'print') m.alphaIndex = 10; if (wheel) m.metadata.sq = wheel; meshes.push(m); out.push(m); bins[k] = []; } return out; };

    // ---------- Drawing tools ----------
    const box = (w, h, d, mat, x, y, z, rx, ry, rz, r) => add(G.box(w, h, d, r ?? .018), mat, x, y, z, rx, ry, rz), cyl = (r1, r2, h, mat, x, y, z, rx, ry, rz, n = 18) => add(G.cylinder(r1, r2, h, n), mat, x, y, z, rx, ry, rz);
    const rod = (a, b, r, mat, n = 8) => { const d = V(...b).sub(V(...a)), l = d.length(); add(G.cylinder(r, r, l, n).turn(new G.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())), mat, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); };
    const tube = (pts, r, mat, n = 24) => add(G.tube(G.curve(pts), n, r, 10, true), mat);
    const sheet = (f, nu, nv, mat, flip, tone) => { const g = G.sheet(f, nu, nv, flip); if (tone) for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const t = tone(i / nu, j / nv); g.c.push(t, t, t); } add(g, mat); };
    const quad = (v, mat, out) => { const g = new G.Mesh3((out ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]).flatMap(i => v[i])); add(g.normals(), mat); };
    const flap = (x, y, z, w, h) => { const f = (u, v) => [(u - .5) * w, (v - .5) * h, (h / 2 - (v - .5) * h) ** 2 * .35]; add(G.sheet(f, 1, 4), 'rubber', x, y, z); add(G.sheet(f, 1, 4, true), 'rubber', x, y, z - .004); };
    // A body from rings stacked upwards: [height, half width, half depth, x, z, how square]
    const loft = (R, seg, mat) => { const g = G.sheet((u, v) => { const r = R[Math.round(v * (R.length - 1))], a = -u * G.TAU, c = Math.cos(a), s = Math.sin(a), k = 2 / (r[5] || 2); return [(r[3] || 0) + Math.sign(c) * Math.abs(c) ** k * r[1], r[0], (r[4] || 0) + Math.sign(s) * Math.abs(s) ** k * r[2]]; }, seg, R.length - 1); const cap = (r, up) => { const c = g.p.length / 3, s = up ? (R.length - 1) * (seg + 1) : 0; g.p.push(r[3] || 0, r[0], r[4] || 0); g.n.push(0, up ? 1 : -1, 0); for (let i = 0; i < seg; i++) g.i.push(...(up ? [c, s + i, s + i + 1] : [c, s + i + 1, s + i])); }; cap(R[0], false); cap(R[R.length - 1], true); add(g.soft(38), mat); };
    class Path { constructor() { this.p = []; } moveTo(x, y) { this.lineTo(x, y); } lineTo(x, y) { const l = this.p[this.p.length - 1]; if (!l || Math.hypot(l[0] - x, l[1] - y) > .003) this.p.push([x, y]); } quadraticCurveTo(a, b, x, y) { const [s, t] = this.p[this.p.length - 1]; for (let k = 1; k <= 14; k++) { const u = k / 14, w = 1 - u; this.lineTo(w * w * s + 2 * w * u * a + u * u * x, w * w * t + 2 * w * u * b + u * u * y); } } absarc(x, y, r, a, b) { for (let k = 0; k <= 26; k++) { const t = a + (b - a) * k / 26; this.lineTo(x + Math.cos(t) * r, y + Math.sin(t) * r); } } }
    const slab = (draw, w, mat, bevel, bend) => { const s = new Path(); draw(s); const l = s.p, a = l[0], b = l[l.length - 1]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < .004) l.pop(); const g = G.slab(l, w, bevel).rotateY(HP); if (bend) g.each((x, y, z) => [x * bend(y, z), y, z]); add(g.soft(34), mat); };
    const label = (name, x, y, z, w, h, ry = 0) => { const [a, b, c, d] = SPOT[name], g = G.plane(w, h); g.u = [0, 0, 1, 0, 0, 1, 1, 1].map((v, i) => i % 2 ? 1 - (b + (1 - v) * d) / 1024 : (a + v * c) / 2048); const f = g.flat(); if (ry) f.rotateY(ry); f.translate(x, y, z); const n = f.count; bins.print.push({ g: f, hue: new Array(n * 4).fill(1), feel: Array.from({ length: n * 4 }, (_, i) => i % 4 === 3 ? .6 : .5) }); };
    const shackle = (x, y, z, s) => { box(.03, .09, .06, 'frame', x, y, z + s * .025, 0, 0, 0, .006); add(G.torus(.034, .0105, 8, 20, Math.PI * 1.25), 'hook', x, y - .012, z - s * .028, 0, HP, 0); cyl(.011, .011, .085, 'satin', x, y, z, 0, 0, HP, 8); };
    const hook = (x, y, z) => { add(G.torus(.034, .012, 8, 20, Math.PI * 1.45), 'hook', x, y, z, 0, 0, -2.2); cyl(.014, .012, .05, 'hook', x + .002, y + .048, z); };

    // A person at the wheel: hips at (x, y, z), hands on a rim centred at (wx, wy, wz)
    let crew = null;
    const driver = (x, y, z, wx, wy, wz) => {
      loft([[0, .165, .115, 0, 0], [.07, .17, .125, 0, .0], [.17, .152, .112, 0, .035], [.28, .165, .118, 0, .07], [.38, .186, .118, 0, .10], [.45, .19, .102, 0, .115], [.495, .13, .082, 0, .12], [.52, .062, .062, 0, .12]].map(r => [y + r[0], r[1], r[2], x, z + r[4], 2.7]), 28, 'shirt');
      const hy = y + .50, hz = z + .115; loft([[0, .056, .058, 0], [.05, .054, .058, -.006], [.085, .058, .066, -.012]].map(r => [hy + r[0], r[1], r[2], x, hz + r[3]]), 18, 'skin');
      loft([[0, .026, .030, -.066], [.014, .046, .054, -.048], [.045, .060, .076, -.028], [.085, .069, .090, -.016], [.13, .073, .097, -.008], [.175, .074, .099, -.004], [.215, .067, .090, 0], [.245, .046, .062, .002], [.255, .012, .016, .002]].map(r => [hy + .055 + r[0], r[1], r[2], x, hz + r[3], 2.3]), 26, 'skin');
      loft([[0, .010, .012, -.108], [.022, .014, .016, -.112], [.05, .008, .008, -.104]].map(r => [hy + .125 + r[0], r[1], r[2], x, hz + r[3]]), 10, 'skin'); for (const s of [-1, 1]) { const g = G.sphere(.021, 10, 8); g.scale(.4, 1.3, .9); add(g, 'skin', x + s * .074, hy + .165, hz + .004); } add(G.sphere(.078, 18, 12).scale(1, .95, 1.12), 'hair', x, hy + .215, hz + .022);
      box(.135, .030, .022, 'gloss', x, hy + .195, hz - .098, 0, 0, 0, .010); for (const s of [-1, 1]) box(.006, .012, .10, 'gloss', x + s * .072, hy + .197, hz - .05, 0, 0, 0, .002); // sunglasses
      loft([[0, .081, .105, 0], [.03, .083, .106, 0], [.075, .070, .090, .004], [.098, .038, .052, .004], [.102, .008, .01, .004]].map(r => [hy + .232 + r[0], r[1], r[2], x, hz + r[3] + .006, 2.2]), 26, 'canvas'); loft([[0, .068, .058], [.010, .066, .055]].map(r => [hy + .236 + r[0], r[1], r[2], x, hz - .125, 2.6]), 20, 'canvas');
      tube([[x - .15, y + .47, z + .02], [x - .02, y + .26, z - .055], [x + .14, y + .06, z - .06]], .013, 'belt', 14); for (const s of [-1, 1]) { tube([[x + s * .085, y + .05, z - .02], [x + s * .12, y + .11, z - .24], [x + s * .125, y + .09, z - .42]], t => .078 - .022 * t, 'jeans', 14); tube([[x + s * .125, y + .09, z - .42], [x + s * .12, y - .10, z - .52], [x + s * .11, y - .28, z - .60]], t => .056 - .016 * t, 'jeans', 12); box(.09, .07, .24, 'gloss', x + s * .11, y - .29, z - .66, 0, 0, 0, .025); }
      crew = { x, y, z, wx, wy, wz };
    };

    // ---------- Tyres and wheels, from the tyre's own size ----------
    const T = sp.tyre, Ro = T.od / 2000, Ws = T.foot / 1000 + .055, r0 = T.rim / 2000, Rb = Ro - .017;
    const chunk = (w, h, d, x, a, tw, mat, r = Rb, lean = 0, tp = .86) => { const g = new G.Mesh3(), t = tp, c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([i, k]) => [[i * w / 2, 0, k * d / 2], [i * w / 2 * t, h, k * d / 2 * t]]), f = (p, q, r, s) => g.p.push(...c[p], ...c[r], ...c[q], ...c[p], ...c[s], ...c[r]); f(1, 3, 5, 7); f(0, 2, 3, 1); f(2, 4, 5, 3); f(4, 6, 7, 5); f(6, 0, 1, 7); g.normals(); if (tw) g.rotateY(tw); if (lean) g.rotateZ(lean); g.translate(x, r, 0).rotateX(a); add(g, mat); };
    function tyre(side) {
      const w = Ws / 2, H = Ro - r0, prof = [[r0 + .004, -.80], [r0 + H * .10, -.86], [r0 + H * .28, -.955], [r0 + H * .48, -1], [r0 + H * .66, -.985], [r0 + H * .82, -.93], [Rb - .016, -.885], [Rb - .002, -.82], [Rb, -.70], [Rb + .003, -.3]]; const all = [...prof, ...prof.slice().reverse().map(([r, x]) => [r, -x])].map(([r, x]) => [r, x * w]); add(G.lathe(all, 72), 'rubber', 0, 0, 0, 0, 0, HP);
      const n = Math.round(Ro * G.TAU / (T.bead ? .128 : .108)), p = G.TAU / n, dc = Ro * p, h = Ro - Rb; for (let i = 0; i < n; i++) { const a = i * p, L = i % 2; for (const e of [-1, 1]) { const b = a + (e > 0 ? p * .5 : 0); chunk(w * .40, h, dc * .60, e * w * .20, b, e * .42, 'rubber'); chunk(w * .20, h * .95, dc * .34, e * w * .50, b + p * .42, e * -.25, 'rubber'); chunk(w * (L ? .40 : .33), h + .002, dc * .62, e * w * (L ? .775 : .74), b, e * .06, 'rubber', Rb - .003, e * -.04); chunk(.016, H * (L ? .30 : .20), dc * .50, e * w * .925, b, 0, 'rubber', Rb - H * (L ? .30 : .22), e * -.16, .8); } }
      for (const r of [r0 + H * .16, r0 + H * .62]) add(G.torus(r, .0045, 6, 72), 'rubber', side * w * (r > r0 + H * .4 ? .985 : .90), 0, 0, 0, HP); { const f = G.sheet((u, v) => { const a = u * G.TAU, r = r0 + H * (.24 + .34 * v); return [side * (w * (.945 + .062 * Math.sin(v * 2.4)) + .003), Math.cos(a) * r, -side * Math.sin(a) * r]; }, 72, 3, false); f.u = f.u.map((v, i) => i % 2 ? 1 - (386 + SIZES.indexOf(sp.id) * 80 + (1 - v) * 72) / 1024 : (v * 1.0)); const g = f.flat(), m = g.count; bins.print.push({ g, hue: new Array(m * 4).fill(1), feel: Array.from({ length: m * 4 }, (_, i) => i % 4 === 3 ? 1.2 : .8) }); }
    }
    function rim(o) { // o: which side faces out
      const w = Ws / 2 * .80, R = r0; if (sp.id === 'ridge') {
        add(G.lathe([[R * .926, .05], [R * 1.028, .075], [R * 1.125, .108], [R * 1.10, .122], [R * 1.046, .114], [R * .99, .06], [R * .95, -.1], [R * 1.11, -.108]], 48).soft(50), 'alloy', 0, 0, 0, 0, 0, o > 0 ? -HP : HP); for (let i = 0; i < 6; i++) { const a = i / 6 * G.TAU; for (const k of [-.13, .13]) { const b = G.box(.034, .17, .03, .008); b.translate(o * .052, .135, 0).rotateX(a + k); add(b, 'alloy'); } cyl(.011, .011, .02, 'steel', o * .062, Math.cos(a + .5) * .055, Math.sin(a + .5) * .055, 0, 0, HP, 6); } cyl(.075, .08, .05, 'alloy', o * .045, 0, 0, 0, 0, HP, 24); cyl(.034, .036, .03, 'trim', o * .072, 0, 0, 0, 0, HP, 16);
      } else if (T.bead) { // a wheel with a bolted ring that keeps the tyre on at very low pressure
        const f = o * w; add(G.lathe([[R * 1.09, -w], [R * 1.10, -w + .012], [R * .97, -w + .03], [R * .93, -w + .07], [R * .90, 0], [R * .93, w * .5], [R * .975, w - .012], [R * 1.05, w - .004]], 56), 'rim', 0, 0, 0, 0, 0, o > 0 ? -HP : HP); add(G.lathe([[R * .93, w - .014], [R * .955, w + .006], [R * 1.10, w + .008], [R * 1.125, w - .006], [R * 1.12, w - .022]].map(q => [q[0], q[1]]), 56).soft(30), 'bead', 0, 0, 0, 0, 0, o > 0 ? -HP : HP);
        for (let i = 0; i < 24; i++) { const a = i / 24 * G.TAU; cyl(.0078, .0078, .012, 'satin', f + o * .012, Math.cos(a) * R * 1.04, Math.sin(a) * R * 1.04, 0, 0, HP, 6); } const n = sp.id === 'atlas' ? 8 : 5, d = o * .035; for (let i = 0; i < n; i++) { const a = i / n * G.TAU, k = n === 8 ? .045 : .085, b = G.sheet((u, v) => { const t = u * G.TAU, c = Math.cos(t), s = Math.sin(t), y = .072 + (R * .95 - .072) * v, kk = k * (n === 8 ? 1 - .15 * Math.sin(v * 3.1) : .62 + .6 * (v - .45) ** 2 * 3); return [d + o * .028 * (1 - v) ** 2 + o * Math.sign(c) * Math.abs(c) ** .5 * .017, y, Math.sign(s) * Math.abs(s) ** .5 * kk / 2]; }, 12, 7, o < 0); b.rotateX(a); add(b.soft(40), 'rim'); if (n === 8) cyl(.006, .006, .01, 'satin', d + o * .02, Math.cos(a) * R * .84, Math.sin(a) * R * .84, 0, 0, HP, 6); }
        cyl(.092, .10, .06, 'rim', d, 0, 0, 0, 0, HP, 32); const nuts = sp.id === 'atlas' ? 6 : 8; for (let i = 0; i < nuts; i++) { const a = (i + .5) / nuts * G.TAU; cyl(.0115, .0115, .026, 'steel', d + o * .036, Math.cos(a) * .071, Math.sin(a) * .071, 0, 0, HP, 6); } cyl(.046, .050, .055, 'satin', d + o * .045, 0, 0, 0, 0, HP, 24); cyl(.030, .040, .02, 'hook', d + o * .08, 0, 0, 0, 0, HP, 20);
      } else { add(G.lathe([[0, .045], [.075, .05], [.1, .035], [.17, .02], [.2, .05], [.205, .085], [R * 1.12, .105], [R * 1.10, .118], [R * 1.02, .11], [R * .98, .06], [R * .95, -.1], [R * 1.12, -.108]], 44).soft(45), 'alloy', 0, 0, 0, 0, 0, o > 0 ? -HP : HP); for (let i = 0; i < 8; i++) { const a = i / 8 * G.TAU; cyl(.026, .026, .012, 'seam', o * .034, Math.cos(a) * .142, Math.sin(a) * .142, 0, 0, HP, 12); } for (let i = 0; i < 6; i++) { const a = i / 6 * G.TAU; cyl(.012, .012, .03, 'steel', o * .055, Math.cos(a) * .068, Math.sin(a) * .068, 0, 0, HP, 6); } cyl(.045, .05, .07, 'trim', o * .075, 0, 0, 0, 0, HP, 16); }
      cyl(r0 * .80, r0 * .80, .026, 'steel', o * -.035, 0, 0, 0, 0, HP, 40); cyl(r0 * .45, r0 * .45, .05, 'castiron', o * -.03, 0, 0, 0, 0, HP, 24);
    }
    // A spare: the same tyre and rim, set down anywhere on the body
    const wheel = (o, x, y, z, rx, ry, rz, k = .872) => { const keep = bins.solid, pk = bins.print; bins.solid = []; bins.print = []; tyre(o); rim(o); e3.x = rx; e3.y = ry; e3.z = rz; const t = new G.Quaternion().setFromEuler(e3); for (const [src, to] of [[bins.solid, keep], [bins.print, pk]]) for (const b of src) { b.g.turn(t).scale(k, k, k).translate(x, y, z); for (let i = 3; i < b.feel.length; i += 4) b.feel[i] = Math.min(b.feel[i], .8); to.push(b); } bins.solid = keep; bins.print = pk; };

    Bodies.body({ add, box, cyl, rod, tube, slab, sheet, quad, loft, flap, label, wheel, driver, hook, shackle }, sp); flush(body);

    // ---------- Running gear. A live axle is one beam; independent wheels each hang on their own pair of arms ----------
    const zW = [-sp.wheelbase / 2, sp.wheelbase / 2], heavy = sp.id === 'mesa', port = sp.portal || 0;
    const axles = [0, 1].map(k => {
      const z = zW[k], S = k ? sp.rear : sp.front, ifs = S.ifs, g = node(body, 0, sp.axleY, z), up = ifs ? 0 : S.diff?.up || 0, off = ifs ? 0 : S.diff?.x || 0, r = ifs ? .145 : S.diff?.r || .15, s = k ? 1 : -1;
      const diff = () => { const d = G.sphere(r, 26, 18); d.scale(.92, 1, 1); add(d, 'castiron', off, up, 0); cyl(r * .86, r * .86, .045, heavy ? 'hook' : 'castiron', off, up, s * r * .80, HP, 0, 0, 26); for (let i = 0; i < 10; i++) cyl(.009, .009, .016, 'steel', off + Math.cos(i * .628) * r * .74, up + Math.sin(i * .628) * r * .74, s * (r * .80 + .028), HP, 0, 0, 6); rod([off, up + .015, -s * r * .6], [off, up + .05, -s * (r + .16)], r * .42, 'castiron', 14); cyl(.05, .05, .03, 'steel', off, up + .05, -s * (r + .17), HP, 0, 0, 14); };
      if (ifs) { diff(); const m = node(body, 0, sp.axleY + .06 + port, z); flush(m); }
      else { const t = heavy ? .060 : .050; rod([-sp.track + .16, up, 0], [sp.track - .16, up, 0], t, 'castiron', 18); diff(); for (const e of [-1, 1]) { const b = S.base; box(.10, .02, .14, 'frame', e * b, up + .085, 0, 0, 0, 0, .004); box(.05, .14, .10, 'frame', e * (b + .06), up - .05, s * -.02, 0, 0, 0, .008); cyl(.085, .085, .03, 'castiron', e * (sp.track - .17), up, 0, 0, 0, HP, 22); if (port) loft([[-.085, .055, .075], [-.05, .066, .098], [.08, .066, .10], [.15, .06, .085], [.175, .035, .05]].map(q => [q[0], q[1], q[2], e * (sp.track - .13), 0, 3]), 24, 'bead'); if (!k) { add(G.sphere(.085, 18, 14), 'castiron', e * (sp.track - .19), up, 0); } } if (heavy) { rod([-sp.track + .25, .07, s * .20], [sp.track - .25, .07, s * .20], .019, 'steel', 12); if (!k) { cyl(.034, .034, .42, 'satin', .05, .10, -.24, 0, 0, HP, 18); rod([-.16, .10, -.24], [.36, .10, -.24], .012, 'chrome', 10); } } flush(g); }
      return { g, k, ifs, up };
    });
    const mark = [{ up: [0, 1, 0, 9], at: [0, 0, 0, 0], ax: [1, 0, 0, 0] }], geo = {}; // each side's wheel is drawn once and copied
    const wheels = sp.wheels.map(([x], i) => {
      const k = i >> 1, e = Math.sign(x), h = axles[k].ifs ? node(body, x, sp.axleY, zW[k]) : node(axles[k].g, x, 0, 0), s = node(h), sq = { up: [0, 1, 0, 9], at: [0, 0, 0, 0], ax: [1, 0, 0, 0] };
      if (!geo[e]) { tyre(e); rim(e); geo[e] = flush(s, sq); } else for (const m of geo[e]) { const c = m.clone(m.name, s); c.parent = s; c.metadata = { mat: m.metadata.mat, sq }; meshes.push(c); }
      if (axles[k].ifs) { if (port) loft([[-.09, .055, .08], [-.05, .068, .10], [.09, .068, .102], [.16, .06, .085], [.19, .035, .05]].map(q => [q[0], q[1], q[2], -e * .12, 0, 3]), 24, 'bead'); box(.075, .24, .09, 'castiron', -e * .15, .05, 0, 0, 0, 0, .02); box(.08, .10, .15, 'hook', -e * .045, .13, .02, 0, 0, 0, .02); flush(h); } else if (!k) { box(.09, .20, .11, 'castiron', -e * .14, .0, 0, 0, 0, 0, .03); box(.08, .10, .15, 'hook', -e * .045, .13, .02, 0, 0, 0, .02); flush(h); }
      return { h, s, sq };
    }); void mark;

    // Parts that stretch between the moving end and the body: coils, dampers, arms, shafts. One unit tall, scaled into place.
    const span = [], stock = {}, up = V(0, 1, 0), A = V(), D = V(), Q = new G.Quaternion();
    const link = (key, make, mat, a, b, on) => { const id = key + mat; let m; if (stock[id]) { m = stock[id].clone(id, body); m.parent = body; m.metadata = { ...stock[id].metadata }; meshes.push(m); } else { add(make(), mat); m = stock[id] = flush(body)[0]; } m.rotationQuaternion = new B.Quaternion(); const o = { m, a: typeof a === 'function' ? a : V(...a), b: typeof b === 'function' ? b : V(...b), on }; span.push(o); return o; };
    const pipe = r => ['pipe' + r, () => G.cylinder(r, r, 1, 14).translate(0, .5, 0)], part = (r, y0, y1) => ['part' + r + y0, () => G.cylinder(r, r, y1 - y0, 18).translate(0, (y0 + y1) / 2, 0)], coil = (r, n, w) => ['coil' + r, () => G.tube(t => { const e = Math.min(1, t * 8, (1 - t) * 8); void e; return V(Math.cos(t * n * G.TAU) * r, t, Math.sin(t * n * G.TAU) * r); }, n * 18, w, 7)];
    for (const k of [0, 1]) {
      const z = zW[k], s = k ? 1 : -1, S = k ? sp.rear : sp.front, u = axles[k].up; if (axles[k].ifs) {
        const w = sp.track - .15, y = sp.axleY + port; for (const i of [0, 1]) { const e = i ? 1 : -1, on = wheels[i].h; for (const d of [-1, 1]) { link(...pipe(.027), port ? 'satin' : 'frame', [-e * .15, port - .10, d * .02], [e * .32, y + .06, z + d * .24], on); link(...pipe(.019), port ? 'satin' : 'frame', [-e * .15, port + .14, 0], [e * .42, y + .33, z + d * .12], on); } link(...coil(.062, 7, .0095), 'coil', [-e * .32, port - .03, 0], [e * .46, y + .53, z], on); link(...part(.036, 0, .5), 'damper', [-e * .32, port - .08, 0], [e * .46, y + .55, z], on); link(...part(.015, .45, 1), 'chrome', [-e * .32, port - .08, 0], [e * .46, y + .55, z], on); link(...pipe(.021), 'steel', [-e * .08, port, 0], [e * .15, y + .06, z], on); link(...pipe(.014), 'steel', [-e * .14, port - .05, -.14], [e * .34, y + .07, z - .16], on); void w; } continue; }
      const on = axles[k].g, b = S.base, high = heavy ? .62 : .36, y = sp.axleY; for (const e of [-1, 1]) {
        if (heavy) { link(...coil(.066, 11, .0085), 'coil', [e * b, .13, 0], [e * (b - .06), y + .70, z + .02 * s], on); link(...part(.036, 0, .52), 'damper', [e * b, .06, 0], [e * (b - .06), y + .74, z + .02 * s], on); link(...part(.016, .48, 1), 'chrome', [e * b, .06, 0], [e * (b - .06), y + .74, z + .02 * s], on); link(...pipe(.028), 'frame', [e * (b + .06), -.09, -.06 * s], [e * .44, y + .30, z - 1.02 * s], on); if (k) link(...pipe(.022), 'frame', [e * .10, .17, 0], [e * .36, y + .42, z - .88], on); }
        else { link(...coil(.062, 7, .0095), 'coil', [e * b, u + .08, 0], [e * (b - .02), y + high + .02, z], on); link(...part(.034, 0, .56), 'damper', [e * (b + .07), u - .04, .11 * s], [e * (b - .01), y + high + .14, z + .2 * s], on); link(...part(.015, .5, 1), 'chrome', [e * (b + .07), u - .04, .11 * s], [e * (b - .01), y + high + .14, z + .2 * s], on); link(...pipe(.025), 'frame', [e * (b - .02), u - .07, 0], [e * .43, y + .13, z - .95 * s], on); link(...pipe(.02), 'frame', [e * .24, u + .12, 0], [e * .36, y + .24, z - .7 * s], on); }
      }
      link(...pipe(.019), heavy ? 'satin' : 'frame', [b, u + .07, .14 * s], [-.42, y + (heavy ? .32 : .22), z + .14 * s], on); const o = S.diff?.x || 0; link(...pipe(heavy ? .038 : .032), 'steel', [o, u + .05, -s * ((S.diff?.r || .15) + .18)], [.06, Math.max(y + .1, -.10) + .06, k ? .22 : -.25], on);
    }
    // Steering wheel, and arms that follow it hand over hand
    let helm = null; if (crew) {
      const c = crew; helm = node(body, c.wx, c.wy, c.wz); helm.rotationQuaternion = new B.Quaternion(); add(G.torus(.185, .0145, 10, 44), 'gloss'); for (const a of [HP * 3, .25, Math.PI - .25]) rod([0, 0, -.02], [Math.cos(a) * .18, Math.sin(a) * .18, 0], .013, 'dash'); cyl(.062, .058, .04, 'dash', 0, 0, -.015, HP, 0, 0, 24); flush(helm); rod([c.wx, c.wy, c.wz - .02], [c.wx, c.wy - .10, c.wz - .30], .022, 'dash'); flush(body);
      const tilt = new G.Quaternion().setFromEuler({ x: -.42, y: 0, z: 0 }); c.tilt = tilt; for (const e of [-1, 1]) { const hand = () => { const t = c.turn || 0, a = (e < 0 ? Math.PI - .45 : .45) + Math.asin(Math.sin(t * .8)) * .62; return V(Math.cos(a) * .185, Math.sin(a) * .185, .012).applyQuaternion(tilt).add(V(c.wx, c.wy, c.wz)); }, sh = V(c.x + e * .185, c.y + .425, c.z + .105), elbow = () => { const h = hand(), m = sh.clone().lerp(h, .5), l = sh.distanceTo(h), k = Math.sqrt(Math.max(.0004, .30 ** 2 - (l / 2) ** 2)); return m.add(V(e * .55, -.85, .1).normalize().multiplyScalar(k)); };
        add(G.sphere(.058, 14, 10), 'shirt', sh.x, sh.y, sh.z); link('arm', () => G.lathe([[.012, -.02], [.05, 0], [.056, .2], [.05, .6], [.044, 1], [.02, 1.03]], 14), 'shirt', () => sh, elbow); link('fore', () => G.lathe([[.02, -.03], [.042, 0], [.045, .2], [.036, .6], [.027, .95], [.026, 1]], 14), 'skin', elbow, hand); link('hand', () => { const g = G.sphere(.5, 12, 9); g.scale(.082, 1, .058); return g.translate(0, .3, 0); }, 'skin', hand, () => { const h = hand(); return h.clone().add(h.clone().sub(elbow()).normalize().multiplyScalar(.095)); }); } flush(body);
    }

    const tmp = new B.Vector3(), I = [1, 0, 0]; let spin = 0;
    function pose(c) {
      root.position.set(c.x, c.y, c.z); root.rotationQuaternion.set(c.q[0], c.q[1], c.q[2], c.q[3]); body.position.set(0, -sp.cg, sp.mid);
      axles.forEach((o, k) => { const a = c.ax[k]; if (o.ifs) for (const i of [0, 1]) { const h = wheels[i].h, d = a.d + a.t * sp.wheels[i][0]; h.position.y = sp.axleY + d; h.rotation.z = -Math.sign(sp.wheels[i][0]) * d * .10; } else { o.g.position.y = sp.axleY + a.d; o.g.rotation.z = a.t; } });
      wheels.forEach((o, i) => { o.h.rotation.y = i < 2 ? c.steer : 0; o.s.rotation.x = -c.wh[i].spin; });
      if (helm) { crew.turn = c.steer / sp.steer * 4.4; Q.setFromEuler({ x: 0, y: 0, z: crew.turn }); const t = new G.Quaternion().multiplyQuaternions(crew.tilt, Q); helm.rotationQuaternion.set(t.x, t.y, t.z, t.w); }
      for (const s of span) { if (typeof s.a === 'function') { A.copy(s.a()); D.copy(s.b()).sub(A); } else { const p = s.on.position, r = s.on.rotation.z, cs = Math.cos(r), sn = Math.sin(r); A.set(s.a.x * cs - s.a.y * sn + p.x, s.a.x * sn + s.a.y * cs + p.y, s.a.z + p.z); D.copy(s.b).sub(A); } const l = D.length(); s.m.position.set(A.x, A.y, A.z); Q.setFromUnitVectors(up, D.normalize()); s.m.rotationQuaternion.set(Q.x, Q.y, Q.z, Q.w); s.m.scaling.set(1, l, 1); }
      // The ground under each tyre, for the flat spot
      root.computeWorldMatrix(true); wheels.forEach((o, i) => { const h = c.wh[i]; if (h.x === undefined) return; o.s.computeWorldMatrix(true); const m = o.h.getWorldMatrix().m, w = c.w, e = .16, gx = (w.ground(h.x + e, h.z, h.s) - w.ground(h.x - e, h.z, h.s)) / (2 * e), gz = (w.ground(h.x, h.z + e, h.s) - w.ground(h.x, h.z - e, h.s)) / (2 * e), k = clamp(1 / Math.hypot(1, gx, gz), .5, 1), ax = [m[0], m[1], m[2]], n = [-gx * k, k, -gz * k], d = n[0] * ax[0] + n[1] * ax[1] + n[2] * ax[2], l = Math.hypot(n[0] - d * ax[0], n[1] - d * ax[1], n[2] - d * ax[2]) || 1, q = o.sq; for (let j = 0; j < 3; j++) { q.up[j] = (n[j] - d * ax[j]) / l; q.ax[j] = ax[j]; q.at[j] = m[12 + j]; } const pen = h.on ? clamp((h.flat || 0) * k, 0, .11) : 0; q.up[3] = pen ? sp.R - pen : 9; q.at[3] = pen; }); void tmp; void I; void spin;
    }
    return { sp, root, body, meshes, pose, wheels, seat: crew || { x: -.38, y: .66, z: .26 }, show(on) { root.setEnabled(on); } };
  }
  window.CarModel = { build, materials };
})();
