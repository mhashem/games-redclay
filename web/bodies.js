// The bodywork of each truck, drawn from measurements with the tools in car3d.js. Metres; x right, y up, z towards the back.
(function () {
  const { smooth } = World, G = GEO, V = G.V, HP = G.HP;
  function body(K, sp) {
  const { add, box, cyl, rod, tube, slab, sheet, quad, loft, flap, label, wheel, driver, hook, shackle } = K;
  function wagon() {
  const tum = (y) => 1 - .15 * Math.max(0, y - .93); // cabin leans in towards the roof
  slab(s => { const r = .6, cy = -.06, a = Math.asin((.13 - cy) / r); s.moveTo(-2.03, .2); s.lineTo(-2.06, .9); s.lineTo(.8, .93); s.quadraticCurveTo(1.6, .92, 2.02, .82); s.lineTo(2.08, .66); s.lineTo(2.06, .13); s.lineTo(1.4 + r * Math.cos(a), .13); s.absarc(1.4, cy, r, a, Math.PI - a, false); s.lineTo(-1.4 + r * Math.cos(a), .13); s.absarc(-1.4, cy, r, a, Math.PI - a, false); s.lineTo(-2.03, .2); }, 1.74, 'paint', .05, y => 1 - .035 * smooth(.55, .1, y) - .02 * smooth(.8, .95, y));
  // Cabin: pillars, header and gutter around open windows, so the interior shows
  const pil = (z0, y0, z1, y1, w, d) => { for (const e of [-1, 1]) { const x0 = .81 * tum(y0), x1 = .81 * tum(y1), dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, l = Math.hypot(dx, dy, dz), g = G.box(w, l, d), q = new G.Quaternion().setFromUnitVectors(V(0, 1, 0), V(dx * e, dy, dz).normalize()); g.turn(q); add(g, 'paint', e * (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); } };
  pil(-.72, .92, -.2, 1.62, .06, .08); pil(.38, .92, .4, 1.62, .06, .1); pil(1.16, .92, 1.16, 1.62, .06, .1); pil(1.96, .92, 1.9, 1.62, .07, .16);
  for (const e of [-1, 1]) { box(.05, .07, 2.14, 'paint', e * .735, 1.6, .85); box(.03, .05, 2.75, 'paint', e * .818, .925, .62); }
  box(1.5, .07, .1, 'paint', 0, 1.6, 1.9); box(1.5, .07, .08, 'paint', 0, 1.6, -.2); box(1.62, .1, .08, 'paint', 0, .94, 1.99); box(1.6, .05, .1, 'trim', 0, .94, -.72);
  slab(s => { s.moveTo(-2.02, 1.62); s.quadraticCurveTo(-2.03, 1.7, -1.9, 1.715); s.lineTo(.05, 1.72); s.quadraticCurveTo(.2, 1.71, .24, 1.62); }, 1.55, 'roof', .045);
  for (let i = -2; i <= 2; i++) box(.05, .012, 1.9, 'roof', i * .25, 1.728, .9);
  // Glass
  for (const e of [-1, 1]) { const g = (z0, z1, zt0, zt1) => { const x0 = .812 * tum(.95), x1 = .812 * tum(1.57); quad([[e * x0, .95, z0], [e * x0, .95, z1], [e * x1, 1.57, zt1], [e * x1, 1.57, zt0]], 'glass', e > 0); }; g(-.68, .34, -.2, .36); g(.42, 1.12, .44, 1.12); g(1.2, 1.88, 1.2, 1.84); }
  { const pane = (w0, w1, y0, y1, z0, z1, back) => quad([[-w0, y0, z0], [w0, y0, z0], [w1, y1, z1], [-w1, y1, z1]], 'glass', !back); pane(.75, .69, .96, 1.57, 2.0, 1.94, true); pane(.77, .7, .94, 1.58, -.74, -.24, false); }
  // Rubber seals, shut lines, handles
  for (const e of [-1, 1]) {
    for (const [z, y0, y1] of [[-.62, .2, .92], [.4, .16, .92], [1.0, .62, .92]]) box(.008, y1 - y0, .012, 'seam', e * .866, (y0 + y1) / 2, z, 0, 0, 0, 0);
    box(.008, .012, 1.4, 'seam', e * .86, .17, .1, 0, 0, 0, 0); box(.014, .05, 3.9, 'trim', e * .87, .52, 0);
    for (const z of [.22, .86]) { box(.02, .05, .19, 'seam', e * .866, .76, z); box(.035, .026, .17, 'trim', e * .885, .765, z); }
    for (const z of [-1.4, 1.4]) { const g = G.torus(.635, .075, 8, 26, Math.PI * .96); g.scale(1, 1, 1.35); add(g, 'trim', e * .895, -.05, z, 0, HP, .06 * (e > 0 ? 1 : 1)); const l = G.cylinder(.62, .62, .5, 24, 1, true, 0, Math.PI); l.scale(-1, 1, 1); add(l, 'seam', e * .66, -.06, z, 0, 0, HP); }
    rod([e * .97, -.1, -.72], [e * .97, -.1, .72], .035, 'trim', 12); for (const z of [-.55, 0, .55]) rod([e * .97, -.1, z], [e * .5, .02, z], .022, 'trim');
    box(.05, .13, .2, 'trim', e * 1.02, 1.08, -.55, 0, e * -.12, 0, .03); rod([e * .84, .98, -.58], [e * .98, 1.04, -.56], .016, 'trim'); box(.012, .1, .16, 'chrome', e * 1.02, 1.08, -.447, 0, e * -.12, 0, .004);
    flap(e * .85, -.08, 1.99, .3, .3);
    // Tail lamps in round-cornered housings
    box(.15, .4, .05, 'trim', e * .765, .66, 2.055, 0, 0, 0, .02); box(.12, .15, .05, 'red', e * .765, .76, 2.068, 0, 0, 0, .02); box(.12, .09, .05, 'amber', e * .765, .635, 2.068, 0, 0, 0, .015); box(.12, .07, .05, 'lamp', e * .765, .545, 2.068, 0, 0, 0, .015);
    cyl(.125, .125, .06, 'trim', e * .6, .62, -2.08, HP); cyl(.105, .09, .05, 'lamp', e * .6, .62, -2.1, HP); box(.1, .1, .04, 'amber', e * .79, .62, -2.06); box(.05, .06, .03, 'red', e * .62, .2, 2.24);
    // Roof rack side rails
    tube([[e * .7, 1.8, -.12], [e * .72, 1.93, -.02], [e * .72, 1.93, 1.0], [e * .72, 1.93, 1.9], [e * .7, 1.8, 1.98]], .016, 'trim', 30); rod([e * .72, 1.8, -.1], [e * .72, 1.8, 1.96], .016, 'trim'); for (let i = 0; i < 6; i++) rod([e * .72, 1.8, i * .37], [e * .72, 1.93, i * .37], .01, 'trim'); for (const z of [.1, .9, 1.7]) box(.05, .1, .06, 'trim', e * .7, 1.755, z);
  }
  for (let i = 0; i < 13; i++) box(1.44, .014, .05, 'trim', 0, 1.8, -.06 + i * .165, 0, 0, 0, .004); for (const z of [-.12, 1.98]) { rod([-.7, 1.93, z + (z < 0 ? .1 : -.08)], [.7, 1.93, z + (z < 0 ? .1 : -.08)], .016, 'trim'); }
  // Grille, bonnet, bumpers, winch
  box(1.02, .3, .05, 'trim', 0, .6, -2.075); for (let i = -4; i <= 4; i++) box(.025, .24, .03, 'steel', i * .1, .6, -2.1); box(1.1, .03, .9, 'paint', 0, .915, -1.35, -.085);
  box(1.78, .2, .2, 'frame', 0, .22, -2.2, 0, 0, 0, .03); cyl(.07, .07, .5, 'steel', 0, .36, -2.2, 0, 0, HP); rod([-.42, .34, -2.28], [-.42, .62, -2.24], .026, 'frame'); rod([.42, .34, -2.28], [.42, .62, -2.24], .026, 'frame'); rod([-.42, .62, -2.24], [.42, .62, -2.24], .026, 'frame');
  // Tailgate, rear bar, recovery points, tow hitch
  box(.012, .72, .01, 'seam', -.66, .55, 2.06, 0, 0, 0, 0); box(.012, .72, .01, 'seam', .66, .55, 2.06, 0, 0, 0, 0); box(1.32, .012, .01, 'seam', 0, .2, 2.05, 0, 0, 0, 0); box(1.32, .012, .01, 'seam', 0, .905, 2.062, 0, 0, 0, 0);
  box(1.04, .1, .022, 'paint', .06, .81, 2.066, 0, 0, 0, .01); box(1.04, .16, .022, 'paint', .06, .33, 2.052, 0, 0, 0, .01); box(.2, .07, .03, 'trim', .3, .7, 2.075, 0, 0, 0, .012); box(.17, .03, .05, 'chrome', .3, .7, 2.09, 0, 0, 0, .01); for (const y of [.35, .78]) box(.05, .09, .05, 'trim', -.71, y, 2.08, 0, 0, 0, .012);
  box(1.44, .02, 2.0, 'seat', 0, 1.6, .86, 0, 0, 0, 0); box(.02, .52, 2.9, 'seat', .79, .66, .5, 0, 0, 0, 0); box(.02, .52, 2.9, 'seat', -.79, .66, .5, 0, 0, 0, 0); box(1.5, .4, .02, 'seat', 0, .72, 1.98, 0, 0, 0, 0);
  box(1.8, .15, .17, 'frame', 0, .13, 2.15, 0, 0, 0, .025); box(1.5, .012, .12, 'steel', 0, .21, 2.15, 0, 0, 0, .004); box(.09, .09, .16, 'frame', 0, .03, 2.2); for (const x of [-.55, .55]) { const g = G.torus(.045, .014, 8, 16); add(g, 'coil', x, .09, 2.27, 0, HP); box(.05, .07, .05, 'frame', x, .12, 2.24); }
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
  driver(-.38, .66, .26, -.38, .98, -.26);
  // Ladder frame, gearbox, tank
  for (const e of [-1, 1]) box(.08, .13, 4.0, 'frame', e * .42, .08, 0, 0, 0, 0, .01); for (const z of [-1.95, -.9, 0, .9, 1.95]) box(.84, .08, .1, 'frame', 0, .07, z); box(.42, .3, .6, 'frame', 0, .1, -.9, 0, 0, 0, .06); box(.34, .26, .5, 'frame', .04, .06, -.2, 0, 0, 0, .06); box(.5, .24, .62, 'frame', .12, .08, 1.0, 0, 0, 0, .05);
  label('plate', .18, .13, 2.243, .44, .12);

  }

  // ---- Double-cab pickup, our own design to the published size of a mid-size truck ----
  function pickup() {
    // A sheet of bodywork from a formula: f(u, v) gives the point
    const FW = -1.675, RW = 1.675, YC = -.10, RA = .515, SILL = .0, NOSE = -2.56, TAIL = 2.76;
    const top = z => z < -1.22 ? .735 - .085 * smooth(-1.22, -2.56, z) - .03 * smooth(-2.2, -2.56, z) : .755;
    const arch = z => { let y = SILL + .02 * smooth(-1.1, -2.5, z) + .05 * smooth(2.1, 2.7, z); for (const c of [FW, RW]) { const d = z - c; if (Math.abs(d) < RA) y = Math.max(y, YC + Math.sqrt(RA * RA - d * d)); } return y; };
    const wide = (z, y) => {
      let x = .925 - .16 * smooth(-1.95, -2.66, z) ** 1.4 - .012 * smooth(1.8, 2.8, z);
      x -= .075 * smooth(.16, -.06, y) + .05 * smooth(.6, .80, y); x += .014 * smooth(.40, .56, y) * (1 - smooth(.585, .60, y)); x -= .012 * smooth(.16, .30, y) * (1 - smooth(.30, .46, y));
      for (const c of [FW, RW]) { const d = Math.hypot(z - c, (y - YC) * 1.02), k = 1 - smooth(RA + .055, RA + .15, d); x += .046 * k * (1 - .55 * smooth(-.1, .75, y)); }
      return x;
    };
    const groove = z => { let g = 0; for (const s of [-1.03, .17, 1.03]) g = Math.max(g, 1 - smooth(.0022, .0058, Math.abs(z - s))); return g; };
    const zs = []; { let z = NOSE; while (z < TAIL) { zs.push(z); const n = Math.min(Math.abs(Math.abs(z - FW) - RA), Math.abs(Math.abs(z - RW) - RA)); z += n < .1 ? .012 : .035; } zs.push(TAIL); for (const s of [-1.03, .17, 1.03]) zs.push(s - .0062, s - .0024, s, s + .0024, s + .0062); zs.sort((a, b) => a - b); }
    const side = (e, za, zb, up) => { const L = [za, ...zs.filter(z => z > za + .004 && z < zb - .004), zb]; sheet((u, v) => { const z = L[Math.round(u * (L.length - 1))], a = arch(z), t = v < 1 ? v : 1, y = a + (up(z) - a) * t; return [e * (wide(z, y) - .011 * groove(z)), y, z]; }, L.length - 1, 22, 'paint', e > 0, u => 1 - .9 * groove(L[Math.round(u * (L.length - 1))])); };
    const rail = () => .805, BOW = .17, Z0 = NOSE + BOW + .012;
    for (const e of [-1, 1]) {
      side(e, Z0, 1.13, top); side(e, 1.165, TAIL, rail);
      // black arch mouldings and inner wells
      for (const c of [FW, RW]) { sheet((u, v) => { const a = Math.PI * (1.09 - 1.18 * u), r = RA + .008 + .058 * v, y = YC + Math.sin(a) * r, z = c + Math.cos(a) * r; return [e * (wide(z, Math.max(y, .0)) + .016 - .012 * Math.abs(v - .5) * 2), y, z]; }, 34, 3, 'trim', e > 0); sheet((u, v) => { const a = Math.PI * u, r = RA + .008; return [e * (.95 - .5 * v), YC + Math.sin(a) * r, c - Math.cos(a) * r]; }, 24, 2, 'seam', e < 0); sheet((u, v) => { const a = Math.PI * (1.09 - 1.18 * u), r = RA - .004; return [e * (.955 - .07 * v), YC + Math.sin(a) * r, c + Math.cos(a) * r]; }, 34, 1, 'trim', e < 0); }
      box(.05, .10, 2.02, 'trim', e * .905, -.01, .0, 0, 0, 0, .02); rod([e * .93, -.10, -.98], [e * .93, -.10, .98], .036, 'trim', 12); for (const z of [-.75, 0, .75]) rod([e * .93, -.10, z], [e * .5, .0, z], .022, 'trim');
      for (const z of [.02, .88]) { const x = wide(z, .62); box(.018, .05, .2, 'seam', e * (x - .002), .625, z); box(.034, .026, .19, 'paint', e * (x + .02), .632, z, 0, 0, 0, .012); }
      // mirrors
      box(.16, .17, .11, 'trim', e * 1.03, .86, -.9, 0, e * -.12, 0, .04); rod([e * .84, .78, -.93], [e * .98, .82, -.91], .022, 'trim'); box(.14, .14, .01, 'chrome', e * 1.03, .86, -.842, 0, e * -.12, 0, .004);
    }
    // Bonnet with a raised centre, cowl, front end
    sheet((u, v) => { const x = (u * 2 - 1), z = NOSE + .015 + 1.36 * v + BOW * .92 * Math.abs(x) ** 3.2 * (1 - v) ** 2, w = wide(z, top(z)) - .002; return [x * w, top(z) + .055 * (1 - Math.abs(x) ** 3) * smooth(0, .12, v) + .022 * smooth(.62, .5, Math.abs(x)) * smooth(.02, .16, v) - .05 * (1 - smooth(0, .05, v)), z]; }, 40, 26, 'paint', true);
    box(1.62, .05, .2, 'trim', 0, .765, -1.14); face({ id: 'ridge', big: false, NOSE, HOOD: .665, bow: BOW, noseLow: .20, grille: [1.02, .33, .60], bars: 4, lampY: .515, lampH: .13 }, wide, Z0);
    for (const e of [-1, 1]) box(.13, .06, .04, 'amber', e * .70, .24, -2.60, 0, e * -.24, 0, .02);
    box(1.72, .22, .16, 'trim', 0, .22, -2.56, 0, 0, 0, .05); box(1.2, .012, .34, 'frame', 0, .03, -2.44, .5, 0, 0, .004); for (const x of [-.5, .5]) { const g = G.torus(.05, .016, 8, 16); add(g, 'coil', x, .1, -2.66, 0, HP); }
    // Cab: pillars follow the glass, roof is one curved sheet
    const TW = y => .862 - .30 * Math.max(0, y - .755) - .12 * Math.max(0, y - .755) ** 2, RY = 1.305;
    const pil = (z0, z1, d, w = .05) => { for (const e of [-1, 1]) { const y0 = .75, y1 = RY, n = 5; for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, p = t => V(e * TW(y0 + (y1 - y0) * t), y0 + (y1 - y0) * t, z0 + (z1 - z0) * t), A = p(a), B = p(b), D = B.clone().sub(A), l = D.length(), g = G.box(w, l * 1.04, d); g.turn(new G.Quaternion().setFromUnitVectors(V(0, 1, 0), D.normalize())); add(g, 'paint', (A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); } } };
    pil(-1.19, -.38, .07); pil(.17, .19, .085, .045); pil(1.06, .98, .15);
    sheet((u, v) => { const x = u * 2 - 1, z = -.42 + 1.5 * v, w = TW(RY) + .012, ed = Math.max(Math.abs(x) ** 6, Math.abs(v * 2 - 1) ** 10); return [x * w, RY + .012 + .062 * (1 - Math.abs(x) ** 2.6) * (1 - .55 * Math.abs(v * 2 - 1) ** 3) - .03 * ed, z]; }, 30, 20, 'paint', true);
    for (const e of [-1, 1]) { box(.045, .055, 1.42, 'paint', e * (TW(RY) - .008), RY - .005, .3, 0, 0, 0, .015); rod([e * .6, RY + .075, -.2], [e * .6, RY + .075, .92], .014, 'trim'); box(.03, .03, 2.2, 'trim', e * .872, .758, -.02, 0, 0, 0, .006); }
    box(1.34, .06, .06, 'paint', 0, RY - .005, -.4); box(1.34, .06, .07, 'paint', 0, RY - .01, 1.0); box(1.62, .47, .035, 'paint', 0, .53, 1.1); box(1.5, .05, .1, 'seat', 0, .775, 1.04);
    const pane = (v, out) => quad(v, 'glass', out);
    const GW = [TW(.77) + .006, TW(1.29) + .006]; for (const e of [-1, 1]) for (const [a, b, c, d] of [[-1.13, .13, -.36, .15], [.21, 1.0, .23, .92]]) pane([[e * GW[0], .77, a], [e * GW[0], .77, b], [e * GW[1], 1.29, d], [e * GW[1], 1.29, c]], e > 0);
    pane([[-.82, .775, -1.2], [.82, .775, -1.2], [.665, 1.3, -.42], [-.665, 1.3, -.42]], true); pane([[-.76, .80, 1.085], [.76, .80, 1.085], [.64, 1.28, 1.03], [-.64, 1.28, 1.03]], false); box(.012, .5, .02, 'trim', -.25, 1.04, 1.06, -.1); box(.012, .5, .02, 'trim', .25, 1.04, 1.06, -.1); box(.34, .028, .03, 'red', 0, RY + .035, 1.075);
    // Interior
    box(1.64, .66, .03, 'dash', 0, .43, -1.14, 0, 0, 0, .006); box(1.5, .06, 2.3, 'seam', 0, .1, -.05); box(1.52, .26, .34, 'seat', 0, .68, -1.0, 0, 0, 0, .06); box(1.3, .02, 1.3, 'seat', 0, RY - .03, .3, 0, 0, 0, 0); for (const e of [-1, 1]) box(.02, .6, 2.1, 'seat', e * .83, .42, 0, 0, 0, 0, 0);
    for (const x of [-.4, .4]) { box(.48, .15, .5, 'seat', x, .33, -.28, 0, 0, 0, .05); box(.47, .64, .14, 'seat', x, .67, .0, .16, 0, 0, .05); box(.27, .17, .09, 'seat', x, 1.09, .07, .1, 0, 0, .04); } box(1.34, .58, .14, 'seat', 0, .62, .84, .16, 0, 0, .05); for (const x of [-.42, .42]) box(.25, .15, .08, 'seat', x, 1.0, .92, .1, 0, 0, .035);
    driver(-.4, .40, -.12, -.4, .72, -.6);
    // Bed: liner, wheel boxes, rail caps
    const BF = .262, bz0 = 1.18, bz1 = 2.71; sheet((u, v) => { const x = (u * 2 - 1) * .70; return [x, BF + .008 * Math.sign(Math.sin(u * 62)), bz0 + (bz1 - bz0) * v]; }, 90, 2, 'trim', true); for (const e of [-1, 1]) { sheet((u, v) => [e * .705, BF + (.80 - BF) * v, bz0 + (bz1 - bz0) * u], 2, 2, 'trim', e < 0); box(.2, .25, .86, 'trim', e * .61, BF + .11, RW, 0, 0, 0, .06); box(.20, .03, bz1 - bz0 + .07, 'trim', e * .79, .815, (bz0 + bz1) / 2 + .01, 0, 0, 0, .012); box(.03, .035, bz1 - bz0 - .1, 'steel', e * .68, .78, (bz0 + bz1) / 2, 0, 0, 0, .008); } box(1.42, .55, .04, 'trim', 0, .54, bz0, 0, 0, 0, .01);
    // Tailgate: pressed panel, handle, lamps
    sheet((u, v) => { const x = (u * 2 - 1), y = .235 + .575 * v, inn = smooth(.86, .82, Math.abs(x)) * smooth(.1, .15, v) * (1 - smooth(.62, .67, v)); return [x * .765, y, TAIL + .012 + .02 * smooth(.88, .94, v) * (1 - smooth(.97, 1, v)) - .016 * inn - .02 * smooth(.97, 1, Math.abs(x))]; }, 60, 34, 'paint', false); box(1.5, .54, .035, 'trim', 0, .53, TAIL - .035); box(1.52, .025, .07, 'trim', 0, .818, TAIL - .02, 0, 0, 0, .01); box(.26, .075, .02, 'trim', 0, .70, TAIL + .022, 0, 0, 0, .015); box(.2, .035, .025, 'seam', 0, .70, TAIL + .03, 0, 0, 0, .01);
    for (const e of [-1, 1]) { box(.135, .40, .10, 'trim', e * .85, .575, TAIL - .025, 0, 0, 0, .025); box(.112, .17, .09, 'red', e * .855, .67, TAIL - .008, 0, 0, 0, .022); box(.112, .075, .09, 'lamp', e * .855, .535, TAIL - .008, 0, 0, 0, .015); box(.112, .085, .09, 'red', e * .855, .445, TAIL - .008, 0, 0, 0, .018); box(.012, .42, .012, 'seam', e * .775, .55, TAIL + .006, 0, 0, 0, 0); flap(e * .84, -.05, 2.26, .29, .27); }
    label('ridge', 0, .43, TAIL + .0012, 1.0, .125);
    // Rear bar with steps, hitch, plate
    box(1.70, .17, .20, 'frame', 0, .10, TAIL + .03, 0, 0, 0, .04); for (const e of [-1, 1]) box(.42, .02, .2, 'trim', e * .6, .19, TAIL + .04, 0, 0, 0, .006); box(.1, .1, .24, 'frame', 0, -.03, TAIL); box(.062, .062, .02, 'seam', 0, -.03, TAIL + .125); for (const x of [-.42, .42]) { const g = G.torus(.045, .014, 8, 16); add(g, 'coil', x, .0, TAIL + .12, 0, HP); box(.05, .08, .06, 'frame', x, .03, TAIL + .09); }
    label('plate', .28, .10, TAIL + .1335, .29, .145);
    // Trail kit in the bed: sports bar, boards, cans, box
    for (const e of [-1, 1]) tube([[e * .74, .82, 1.95], [e * .70, 1.02, 1.62], [e * .62, 1.17, 1.38], [e * .4, 1.20, 1.36]], .032, 'trim', 24); rod([-.42, 1.20, 1.36], [.42, 1.20, 1.36], .032, 'trim', 12); box(.92, .06, .055, 'trim', 0, 1.255, 1.35, 0, 0, 0, .02); box(.86, .038, .015, 'lamp', 0, 1.255, 1.318, 0, 0, 0, .004);
    box(.66, .32, .48, 'trim', .3, .43, 1.46, 0, 0, 0, .03); box(.68, .06, .5, 'trim', .3, .61, 1.46, 0, 0, 0, .02); for (const x of [-.52, -.33]) { box(.16, .42, .33, 'green', x, .48, 1.42, 0, 0, 0, .035); cyl(.03, .03, .05, 'trim', x, .71, 1.5); box(.03, .025, .2, 'green', x, .715, 1.38); } for (const y of [0, .045]) box(.3, .035, 1.12, 'amber', -.12, .31 + y, 2.12, 0, .06, 0, .012);
    wheel(1, .26, .40, 2.2, 0, 0, HP);
    rod([.8, .74, -1.5], [.86, 1.45, -1.32], .004, 'trim', 5);
    // Frame, engine sump, gearbox, transfer case, tank, exhaust
    for (const e of [-1, 1]) box(.075, .13, 4.9, 'frame', e * .40, .03, .15, 0, 0, 0, .01); for (const z of [-2.2, -1.0, 0, 1.0, 2.1]) box(.8, .07, .1, 'frame', 0, .02, z); box(.44, .3, .7, 'frame', 0, .06, -1.5, 0, 0, 0, .06); box(.34, .26, .8, 'frame', 0, .06, -.6, 0, 0, 0, .06); box(.42, .2, .34, 'frame', .08, .02, .0, 0, 0, 0, .05); box(.42, .22, .95, 'frame', -.12, .05, .75, 0, 0, 0, .05); box(.9, .015, .7, 'frame', 0, -.12, -1.95, .16, 0, 0, .004);
    tube([[.34, .0, -.6], [.52, .0, .4], [.5, .02, 1.1], [.62, .12, 1.7], [.6, .02, 2.35], [.7, .0, 2.62]], .032, 'steel', 40); cyl(.1, .1, .55, 'steel', .5, .0, .72, HP);
    }
  // The nose: a curved panel, the grille set into it, lamps at the corners
  function face(p, skin, Z0) {
    const { NOSE, HOOD, big } = p;
    const nz = (xn, y) => NOSE + .008 + p.bow * Math.abs(xn) ** 3.2 + .035 * smooth(.35, HOOD, y) * (1 - Math.abs(xn) ** 6), wn = skin(Z0, .5), y0 = p.noseLow;
    sheet((u, v) => { const x = u * 2 - 1, y = y0 + (HOOD - .05 - y0) * v; return [x * skin(Z0, y), y, nz(x, y)]; }, 48, 14, 'paint', false === true);
    { const [gw, ga, gb] = p.grille, m = (ga + gb) / 2, h = gb - ga; box(gw, h, .05, 'gloss', 0, m, NOSE - .005, -.03, 0, 0, .03); box(gw - .08, h - .07, .03, 'seam', 0, m, NOSE - .024, -.03, 0, 0, .008); for (let k = 0; k < p.bars; k++) box(gw - .09, .022, .026, big ? 'satin' : 'trim', 0, ga + .055 + (h - .11) * k / (p.bars - 1), NOSE - .038, -.03, 0, 0, .008); for (let k = -4; k <= 4; k++) box(.008, h - .08, .012, 'trim', k * gw / 10, m, NOSE - .032, -.03); label(p.id, 0, m + .002, NOSE - .054, big ? .46 : .36, big ? .075 : .06, Math.PI);
      for (const e of [-1, 1]) { const x = e * (gw / 2 + (wn - gw / 2) / 2), w = wn - gw / 2 - .03, y = p.lampY, a = e * -.26, z = nz(.86, y) - .012, hh = p.lampH; box(w, hh, .07, 'gloss', x, y, z, 0, a, 0, .02); const n = big ? 3 : 2; for (let k = 0; k < n; k++) { const xx = x + (k - (n - 1) / 2) * w / (n + .15), zz = z - .034 + (k - (n - 1) / 2) * e * .26 * w / n; cyl(hh * .30, hh * .26, .03, 'satin', xx, y + .008, zz, HP, 0, 0, 20); { const g = G.sphere(hh * .25, 16, 10); g.scale(1, 1, .5); add(g, 'lamp', xx, y + .008, zz - .008); } } box(w * .92, .008, .012, 'drl', x, y - hh / 2 + .010, z - .036, 0, a, 0, .004); box(.010, hh * .7, .012, 'drl', x + e * w * .46, y, z + .004, 0, a, 0, .004); box(.05, hh * .5, .05, 'amber', e * (wn - .002), y, z + .075, 0, e * -.9, 0, .012); } }
  }
  // ---- The two built wagons: one set of drawing rules, two sets of measurements. Our own shapes, no maker's badge. ----
  function suv(p) {
    const { FW, RW, YC, RA, SILL, NOSE, TAIL, BELT, HOOD, ROOF, HW, WS, HD, big } = p, WB = p.WB, WT = p.WT, RB = p.RB, DOORS = p.doors;
    const top = z => z < WB ? HOOD + (BELT - HOOD) * smooth(NOSE + .5, WB, z) - .05 * smooth(NOSE + .28, NOSE, z) : BELT + p.rise * smooth(WB, TAIL, z);
    const arch = z => { let y = SILL + p.chin * smooth(FW - .35, NOSE, z) + p.kick * smooth(RW + .4, TAIL, z); for (const c of [FW, RW]) { const d = z - c; if (Math.abs(d) < RA) y = Math.max(y, YC + Math.sqrt(RA * RA - d * d)); } return y; };
    const groove = z => { let g = 0; for (const s of DOORS) g = Math.max(g, 1 - smooth(.0022, .0058, Math.abs(z - s))); return g; };
    const skin = (z, y) => {
      let x = HW - .13 * smooth(NOSE + .62, NOSE, z) ** 1.6 - .045 * smooth(TAIL - .5, TAIL, z) ** 2;
      x -= .085 * smooth(.12, -.12, y) + .05 * smooth(BELT - .17, BELT + .02, y); x += .012 * smooth(p.crease - .09, p.crease, y) * (1 - smooth(p.crease, p.crease + .025, y)) - .016 * smooth(.10, .22, y) * (1 - smooth(.24, p.crease - .05, y));
      for (const c of [FW, RW]) { const d = Math.hypot(z - c, (y - YC) * 1.02), k = 1 - smooth(RA + .06, RA + .19, d); x += p.bulge * k * (1 - .6 * smooth(YC + RA, BELT, y)); } return x;
    };
    const Z0 = NOSE + p.bow + .012, zs = []; for (let z = Z0; z < TAIL;) { zs.push(z); const n = Math.min(Math.abs(Math.abs(z - FW) - RA), Math.abs(Math.abs(z - RW) - RA)); z += n < .1 ? .012 : .035; } for (const s of DOORS) zs.push(s - .0062, s - .0024, s, s + .0024, s + .0062); zs.push(TAIL); zs.sort((a, b) => a - b);
    const ROWS = 26; for (const e of [-1, 1]) {
      sheet((u, v) => { const z = zs[Math.round(u * (zs.length - 1))], a = arch(z), y = a + (top(z) - a) * v; return [e * (skin(z, y) - .011 * groove(z)), y, z]; }, zs.length - 1, ROWS, 'paint', e > 0, (u) => 1 - .9 * groove(zs[Math.round(u * (zs.length - 1))]));
      box(.03, .028, TAIL - WB - .12, 'gloss', e * (skin(.5, BELT) - .012), BELT + p.rise * .5 + .012, (WB + TAIL) / 2, -Math.atan(p.rise / (TAIL - WB)), 0, 0, .01);
      // Wide black arches, bolted on, that cover the big tyres; dark liners inside
      for (const c of [FW, RW]) {
        const prof = [[.105, -.004], [.085, .022], [.05, p.flare - .012], [.022, p.flare], [.002, p.flare - .004], [-.004, p.flare - .03], [.004, -.09]], A = a => Math.PI * (1.10 - 1.20 * a);
        sheet((u, v) => { const [dr, out] = prof[Math.round(v * 6)], a = A(u), r = RA + dr, y = YC + Math.sin(a) * r, z = c + Math.cos(a) * r, lim = Math.max(SILL - .03, y); return [e * (skin(z, Math.max(SILL + .02, Math.min(y, top(z) - .02))) + out), lim, z]; }, 44, 6, 'trim', e > 0);
        for (let k = 1; k < 12; k++) { const a = A(k / 12), r = RA + .066, y = YC + Math.sin(a) * r, z = c + Math.cos(a) * r; cyl(.0085, .0085, .012, 'steel', e * (skin(z, Math.min(y, top(z) - .02)) + p.flare * .55 + .004), y, z, 0, 0, HP, 6); }
        sheet((u, v) => { const a = Math.PI * (1.04 - 1.08 * u), r = RA + .006; return [e * (HW + .01 - .52 * v), Math.max(SILL - .02, YC + Math.sin(a) * r), c + Math.cos(a) * r]; }, 24, 2, 'seam', e > 0);
      }
      sheet((u, v) => { const a = FW + RA + .10, z = a + (RW - RA - .10 - a) * u, y = SILL - .02 + .15 * v; return [e * (skin(z, y) + .012 * Math.sin(Math.PI * Math.min(1, v * 1.02)) ** .5 - .001), y, z]; }, 30, 6, 'trim', e > 0);
      if (e < 0) { const z = RW + .30, y = BELT - .17, x = skin(z, y); box(.006, .15, .16, 'seam', e * (x + .0), y, z, 0, 0, 0, .03); box(.010, .142, .152, 'paint', e * (x + .001), y, z, 0, 0, 0, .03); }
      // Handles, mirrors, rock sliders with a kicked-out step tube
      for (const z of p.handles) { const x = skin(z, BELT - .13); box(.012, .052, .2, 'seam', e * (x + .001), BELT - .13, z, 0, 0, 0, .012); box(.03, .028, .19, 'paint', e * (x + .022), BELT - .125, z, 0, 0, 0, .012); }
      { const x = HW + .11, z = WB + .28, y = BELT + .15; loft([[-.095, .07, .045], [-.07, .098, .062], [.02, .105, .066], [.085, .098, .058], [.105, .06, .035]].map(r => [y + r[0], r[1], r[2], e * (x + .02), z, 3]), 20, 'gloss'); box(.17, .15, .008, 'mirror', e * (x + .02), y + .004, z + .072, 0, e * -.14, 0, .003); rod([e * (HW - .09), BELT + .05, z - .02], [e * (x - .02), y - .06, z], .024, 'trim'); box(.09, .014, .012, 'amber', e * (x + .06), y + .02, z - .064, 0, e * .3, 0, .004); }
      { const x = HW + .015, y = SILL - .055, a = FW + RA + .05, b = RW - RA - .05; box(.10, .09, b - a, 'frame', e * (x - .03), y, (a + b) / 2, 0, 0, 0, .016); tube([[x - .02, y, a + .03], [x + .075, y + .012, a + .14], [x + .085, y + .016, (a + b) / 2], [x + .075, y + .012, b - .14], [x - .02, y, b - .03]].map(q => [e * q[0], q[1], q[2]]), .024, 'frame', 40); for (let k = 0; k < 6; k++) { const z = a + .2 + (b - a - .4) * k / 5; rod([e * (x + .02), y, z], [e * (x + .08), y + .014, z], .013, 'frame'); rod([e * (x - .05), y, z], [e * .46, .0, z], .02, 'frame'); } }
    }
    // Bonnet: its own panel, standing a hair above the wings, with a pressed centre
    { const L = WB - NOSE - .07, w = z => skin(z, top(z)) - .055; sheet((u, v) => { const x = u * 2 - 1, a = Math.abs(x), z = NOSE + .045 + L * v + p.bow * .92 * a ** 3.2 * (1 - v) ** 2, edge = 1 - smooth(.955, 1, a), f = smooth(0, .1, v); return [x * w(z), top(z) + .004 + .006 * edge + p.crown * (1 - a ** 3) * f + p.press * smooth(.60, .50, a) * smooth(.04, .2, v) * (1 - smooth(.92, 1, v)) - .055 * (1 - smooth(0, .07, v)) ** 2, z]; }, 56, 30, 'paint', true); for (const e of [-1, 1]) tube([0, .25, .5, .75, 1].map(t => { const z = Z0 + .03 + (WB - .07 - Z0) * t; return [e * (w(z) + .002), top(z) + .001, z]; }), .0045, 'seam', 20);
      if (p.scoop) { box(.40, .035, .34, 'paint', 0, HOOD + p.crown + p.press + .018, WB - .55, .05, 0, 0, .016); box(.35, .022, .012, 'seam', 0, HOOD + p.crown + p.press + .02, WB - .722); } for (const e of [-1, 1]) sheet((u, v) => { const z = Z0 + (WB - Z0) * v, a = w(z), b = skin(z, top(z)); return [e * (a - .006 + (b - a + .006) * u), top(z) + .002 * (1 - u), z]; }, 3, 26, 'paint', e < 0); }
    box(1.56, .05, .16, 'trim', 0, BELT + .012, WB - .05, .1); for (const e of [-1, 1]) rod([e * .06, BELT + .045, WB - .02], [e * .06 + .52 * (e > 0 ? 1 : .9), BELT + .055, WB + .012], .008, 'seam', 6);
    face(p, skin, Z0);
    // Steel bumper: winch between two wings, lamps, shackles, hoop
    { const z = NOSE - .13, y = p.bumpY, c = big ? .70 : .50; box(c * 2, .19, .20, 'frame', 0, y, z, 0, 0, 0, .018); if (big) for (const e of [-1, 1]) { box(.36, .20, .17, 'frame', e * .83, y + .035, z + .085, 0, e * -.42, .10 * e, .02); box(.17, .11, .02, 'seam', e * .83, y + .035, z - .005, 0, e * -.42, .1 * e, .006); cyl(.042, .042, .016, 'lamp', e * .80, y + .035, z - .022, HP, 0, e * .42, 18); cyl(.042, .042, .016, 'amber', e * .885, y + .04, z + .014, HP, 0, e * .42, 18); }
      box(c * 1.7, .012, .19, 'steel', 0, y + .1, z, 0, 0, 0, .004); cyl(.055, .055, .30, 'rope', 0, y + .165, z + .01, 0, 0, HP, 20); for (let k = 0; k < 11; k++) add(G.torus(.056, .008, 6, 20), 'rope', -.14 + k * .028, y + .165, z + .01, 0, HP); for (const e of [-1, 1]) { cyl(.075, .075, .02, 'satin', e * .165, y + .165, z + .01, 0, 0, HP, 20); cyl(.062, .062, e > 0 ? .20 : .13, 'trim', e * (e > 0 ? .275 : .24), y + .165, z + .01, 0, 0, HP, 20); }
      box(.30, .075, .022, 'satin', 0, y + .02, z - .112, 0, 0, 0, .012); box(.2, .03, .012, 'seam', 0, y + .02, z - .122, 0, 0, 0, .01); rod([0, y + .02, z - .12], [.05, y - .03, z - .17], .009, 'rope', 6); hook(.06, y - .055, z - .175); for (const x of [-c + .13, c - .13]) shackle(x, y - .02, z - .13, 1);
      const hz = z - .035; tube([[-.34, y + .08, hz], [-.33, y + .27, hz - .015], [-.24, y + .36, hz], [.24, y + .36, hz], [.33, y + .27, hz - .015], [.34, y + .08, hz]], .023, 'frame', 40); for (const x of [-.155, .155]) { cyl(.088, .062, .075, 'trim', x, y + .275, hz - .035, HP, 0, 0, 26); cyl(.08, .08, .012, 'lamp', x, y + .275, hz - .074, HP, 0, 0, 26); add(G.torus(.084, .007, 6, 26), 'satin', x, y + .275, hz - .076); }
      box(.84, .012, .60, 'frame', 0, y - .19, z + .36, .30, 0, 0, .004); for (const x of [-.3, 0, .3]) box(.03, .02, .5, 'frame', x, y - .20, z + .36, .30, 0, 0, .004); }
    // ---- Glasshouse ----
    const Yb = z => BELT + p.rise * smooth(WB, TAIL, z), RT = ROOF - .045, gx = y => WS - (WS - HD) * Math.max(0, (y - BELT) / (RT - BELT)) ** 1.12;
    const pil = (z0, z1, d, w, mat) => { for (const e of [-1, 1]) { const a = Yb(z0) - .02; sheet((u, v) => { const y = a + (RT - a) * v, z = z0 + (z1 - z0) * v, k = u * 4, q = [[-.5, -.7], [-.5, .5], [.5, .5], [.5, -.7], [-.5, -.7]][Math.round(k)]; return [e * (gx(y) + q[1] * w), y, z + q[0] * d]; }, 4, 10, mat, e > 0); } };
    const qz = (z0, z1, y) => z0 + (z1 - z0) * (y - BELT) / (RT - BELT);
    pil(WB, WT, .075, .05, 'paint'); pil(p.B[0], p.B[1], .10, .035, 'gloss'); pil(p.C[0], p.C[1], .10, .035, 'gloss'); pil(p.D[0], p.D[1], p.D[2], .055, 'paint');
    const pane = (za, zb, ta, tb) => { for (const e of [-1, 1]) sheet((u, v) => { const y = Yb(za) + .012 + (RT - .01 - Yb(za)) * v, a = za + (ta - za) * v, b = zb + (tb - zb) * v; return [e * (gx(y) + .004), y, a + (b - a) * u]; }, 1, 8, 'glass', e > 0); };
    pane(WB + .05, p.B[0] - .03, WT + .05, p.B[1] - .03); pane(p.B[0] + .03, p.C[0] - .03, p.B[1] + .03, p.C[1] - .03); pane(p.C[0] + .03, p.D[0] - p.D[2] / 2, p.C[1] + .03, p.D[1] - p.D[2] / 2); if (p.D[0] + p.D[2] / 2 < TAIL - .12) pane(p.D[0] + p.D[2] / 2, TAIL - .06, p.D[1] + p.D[2] / 2, RB - .05);
    // Windscreen and roof are curved in both directions
    sheet((u, v) => { const x = u * 2 - 1, y = BELT + .01 + (RT + .015 - BELT) * v, z = WB + (WT - WB) * v; return [x * (gx(y) - .012), y, z - .07 * (1 - x * x)]; }, 20, 8, 'screen', false === true);
    sheet((u, v) => { const x = u * 2 - 1, a = Math.abs(x), w = gx(RT) + .028, z0 = WT - .10, z = z0 + (RB + .03 - z0) * v, f = 1 - smooth(.05, 0, v), b = 1 - smooth(.94, 1, v), rib = (a < .82 ? .5 + .5 * Math.cos(a * 27) : 0) * smooth(.08, .13, v) * (1 - smooth(.86, .91, v)); return [x * w, RT + .012 + (.062 * (1 - a ** 2.4) + .007 * rib) * Math.min(f + .2, 1) * (.45 + .55 * b) - .042 * smooth(.93, 1, a) - .03 * (1 - f), z - .07 * (1 - x * x) * (1 - smooth(0, .3, v))]; }, 72, 40, 'paint', true);
    for (const e of [-1, 1]) { tube([[e * (gx(RT) + .012), RT + .0, WT - .02], [e * (gx(RT) + .014), RT + .012, (WT + RB) / 2], [e * (gx(RT) + .012), RT + .002, RB - .02]], .014, 'gloss', 24); }
    box(1.3, .06, .06, 'seat', 0, RT - .02, WT + .05); sheet((u, v) => [(u * 2 - 1) * (gx(RT) - .02), RT - .018, WT + .06 + (RB - WT - .1) * v], 6, 6, 'seat', false);
    // ---- Tail: one pressed gate, glass above, lamps at the corners ----
    const tw = skin(TAIL, .5) - .004, T0 = p.tailLow, YB = Yb(TAIL), tz = (x, y) => TAIL + .004 + .018 * (1 - x ** 4) - .06 * Math.max(0, Math.abs(x) - .9) / .1 + .012 * smooth(YB - .06, YB, y);
    sheet((u, v) => { const x = u * 2 - 1, y = T0 + (YB - T0) * v, a = Math.abs(x), gate = p.gate, cut = Math.max(1 - smooth(.003, .008, Math.abs(a - gate)), 1 - smooth(.003, .008, Math.abs(y - T0 - .05)) * 1) * (a < gate + .01 ? 1 : 0), dish = smooth(gate - .03, gate - .12, a) * smooth(T0 + .10, T0 + .15, y) * (1 - smooth(YB - .23, YB - .18, y)); return [x * tw, y, tz(x, y) - .012 * cut - .014 * dish]; }, 90, 40, 'paint', false);
    sheet((u, v) => { const x = u * 2 - 1, y = YB + .012 + (RT - .05 - YB) * v; return [x * (gx(y) - .075), y, TAIL + .012 + (RB - TAIL) * v + .025 * (1 - x * x)]; }, 12, 6, 'glass', false); sheet((u, v) => { const x = u * 2 - 1, y = YB - .004 + (RT + .0 - YB) * v; return [x * (gx(y) + .02), y, TAIL - .004 + (RB - TAIL) * v + .025 * (1 - x * x) - .012]; }, 12, 6, 'glassback', false);
    { const L = 1.02 * p.HD; box(L * 1.9, .03, .2, 'paint', 0, RT + .028, RB + .06, .12, 0, 0, .012); box(.42, .016, .02, 'red', 0, RT + .012, RB + .152, .12, 0, 0, .005); rod([.02, YB + .045, TAIL + .045], [-.33, YB + .10, TAIL + .03], .007, 'seam', 6); cyl(.022, .022, .03, 'trim', .02, YB + .045, TAIL + .035, HP); }
    box(p.gate * 1.02, .055, .03, 'gloss', 0, YB - .075, TAIL + .026, 0, 0, 0, .012); label(p.id, 0, YB - .073, TAIL + .0425, .5, .082 * .9); box(.24, .03, .02, 'seam', 0, YB - .115, TAIL + .026, 0, 0, 0, .008);
    for (const e of [-1, 1]) { const x = e * (tw - .085), y = YB - .02 - p.tl / 2, L = p.tl; box(.19, L, .085, 'gloss', x, y, TAIL - .012, 0, e * .13, 0, .02); box(.165, L * .40, .03, 'red', x, y + L * .26, TAIL + .026, 0, e * .13, 0, .012); box(.05, L * .24, .03, 'red', x + e * .055, y - L * .10, TAIL + .020, 0, e * .13, 0, .010); box(.10, L * .20, .03, 'reverse', x - e * .028, y - L * .08, TAIL + .026, 0, e * .13, 0, .010); box(.165, L * .16, .03, 'amber', x, y - L * .33, TAIL + .025, 0, e * .13, 0, .010); }
    // Rear bar
    { const z = TAIL + .10, y = p.rearY; box(big ? 1.66 : 1.36, .17, .17, 'frame', 0, y, z, 0, 0, 0, .02); for (const e of [-1, 1]) { box(.22, .17, .32, 'frame', e * (big ? .90 : .76), y + .01, z - .11, 0, e * .5, 0, .02); box(.11, .035, .012, 'red', e * .62, y + .03, z + .088, 0, 0, 0, .006); box(.06, .035, .012, 'reverse', e * .52, y + .03, z + .088, 0, 0, 0, .006); shackle(e * .40, y - .03, z + .105, -1); } box(1.2, .012, .13, 'steel', 0, y + .09, z + .01, 0, 0, 0, .004); box(.11, .11, .2, 'frame', 0, y - .06, z + .03); box(.064, .064, .012, 'seam', 0, y - .06, z + .132); label('plate2', big ? .30 : 0, y + .01, z + .0885, .28, .14); }
    // ---- Cabin ----
    { const f = p.floor, d = WB + .10; box(1.6, .05, TAIL - WB - .3, 'seam', 0, f, (WB + TAIL) / 2 + .1); loft([[f + .34, .74, .16], [f + .46, .78, .20], [f + .56, .77, .19], [f + .605, .72, .13]].map(r => [r[0], r[1], r[2], 0, d + .06, 4]), 36, 'dash'); box(.30, .16, .03, 'seam', .0, f + .60, d + .20, -.2, 0, 0, .01); box(.28, .14, .004, 'screenOn', .0, f + .60, d + .217, -.2, 0, 0, 0); loft([[f + .56, .18, .09], [f + .62, .175, .085], [f + .645, .15, .05]].map(r => [r[0], r[1], r[2], p.seat[0], d + .1, 3]), 20, 'dash'); box(.24, .24, 1.0, 'dash', 0, f + .16, d + .62, 0, 0, 0, .05);
      for (const e of [-1, 1]) box(.025, .52, 2.3, 'dash', e * (HW - .11), f + .30, d + 1.1, 0, 0, 0, .008); const [sx, sz] = p.seat, chair = (x, z, w) => { box(w, .16, .50, 'seat', x, f + .28, z - .06, -.08, 0, 0, .06); for (const e of [-1, 1]) box(.09, .13, .46, 'seat', x + e * (w / 2 - .03), f + .335, z - .06, -.08, 0, 0, .04); loft([[0, w * .42, .055], [.12, w * .5, .075], [.42, w * .5, .07], [.58, w * .40, .055], [.62, w * .30, .03]].map(r => [f + .34 + r[0], r[1], r[2], x, z + .20 + r[0] * .2, 3.4]), 24, 'seat'); for (const e of [-1, 1]) rod([x + e * .05, f + .92, z + .315], [x + e * .05, f + 1.0, z + .325], .007, 'steel', 6); loft([[0, .11, .04], [.05, .135, .055], [.13, .125, .05], [.17, .08, .03]].map(r => [f + .97 + r[0], r[1], r[2], x, z + .325, 3]), 20, 'seat'); };
      chair(sx, sz, .52); chair(-sx, sz, .52); box(1.36, .16, .48, 'seat', 0, f + .28, sz + .86, -.06, 0, 0, .05); for (const x of [-.44, 0, .44]) { box(.42, .56, .13, 'seat', x, f + .60, sz + 1.14, .2, 0, 0, .05); box(.24, .13, .08, 'seat', x, f + .97, sz + 1.21, .1, 0, 0, .035); }
      for (const e of [-1, 1]) { tube([[e * .66, f + .1, sz + .42], [e * .68, RT - .30, sz + .42], [e * .60, RT - .075, sz + .42], [0, RT - .05, sz + .42]], .023, 'frame', 30); } // roll hoop
      driver(sx, f + .37, sz + .06, sx, f + .60, d + .235); }
    // ---- Snorkel, aerials, roof ----
    { const e = 1, y = BELT; tube([[e * (HW - .015), y - .16, WB - .30], [e * (HW + .035), y - .02, WB - .16], [e * (WS + .055), y + .10, WB - .0], [e * (HD + .085), RT - .02, WT - .05], [e * (HD + .085), RT + .09, WT - .045]], .037, 'trim', 40); loft([[0, .045, .045], [.02, .062, .072], [.15, .064, .078], [.18, .04, .05]].map(r => [RT + .08 + r[0], r[1], r[2], e * (HD + .085), WT - .05, 3]), 20, 'trim'); for (const t of [.35, .75]) box(.03, .02, .10, 'trim', e * (WS + .02 - t * (WS - HD) + .02), y + .1 + t * (RT - y - .14), WB + (WT - WB) * t); tube([[-(HW - .10), BELT + .0, NOSE + .5], [-(HW - .08), BELT + .5, NOSE + .53], [-(HW - .02), BELT + 1.05, NOSE + .62]], t => .007 - .005 * t, 'trim', 12); }
    box(WS * 1.9, BELT - .10, .03, 'dash', 0, (BELT + .10) / 2 - .01, WB + .03, 0, 0, 0, .006); // the wall between engine and cabin
    p.load();
    // ---- Frame and what hangs from it ----
    for (const e of [-1, 1]) tube([[e * .43, -.02, NOSE - .05], [e * .43, .02, FW - .3], [e * .43, .03, FW + .35], [e * .45, -.03, 0], [e * .45, .03, RW - .3], [e * .45, .06, RW + .3], [e * .45, .0, TAIL]], .058, 'frame', 40); for (const z of [NOSE + .1, FW + .45, .1, RW - .55, RW + .45, TAIL - .08]) box(.86, .07, .09, 'frame', 0, .0, z); box(.52, .34, .72, 'castiron', 0, .10, FW + .10, 0, 0, 0, .07); box(.36, .28, .8, 'castiron', 0, .06, FW + .85, 0, 0, 0, .07); box(.44, .24, .34, 'castiron', .10, .02, .12, 0, 0, 0, .06); box(.70, .018, 1.1, 'frame', 0, -.125, .05, 0, 0, 0, .004); box(.62, .24, .85, 'frame', -.05, .04, RW - .85, 0, 0, 0, .05);
    tube([[.30, .04, FW + .5], [.33, -.02, -.1], [.33, .0, RW - .95], [.36, .12, RW - .3], [.38, .14, RW + .25], [.60, .02, RW + .62], [.70, .02, TAIL - .02]], .034, 'steel', 50); cyl(.10, .10, .50, 'steel', .33, .0, RW - 1.0, HP);
  }
  function atlas() {
    const p = { id: 'atlas', big: true, FW: -1.425, RW: 1.425, YC: -.15, RA: .535, SILL: -.05, NOSE: -2.23, TAIL: 2.47, BELT: .80, HOOD: .745, ROOF: 1.475, HW: .945, WS: .885, HD: .705, WB: -.98, WT: -.30, RB: 2.22, rise: .03, chin: .16, kick: .16, crease: .56, bulge: .03, flare: .115, crown: .028, press: .022, bow: .13, noseLow: .30, tailLow: .20, gate: .80, doors: [-.90, .16, 1.10], handles: [.0, .95], B: [.16, .20], C: [1.10, 1.10], D: [2.33, 2.12, .24], grille: [1.06, .40, .69], bars: 4, lampY: .60, lampH: .16, bumpY: .20, rearY: .10, tl: .34, floor: .10, seat: [-.40, -.12] };
    p.load = () => {
      const y = p.ROOF + .075, x = .66, z0 = -.18, z1 = 2.2; for (const e of [-1, 1]) { box(.035, .06, z1 - z0, 'trim', e * x, y, (z0 + z1) / 2, 0, 0, 0, .01); for (const z of [.0, .75, 1.5, 2.05]) box(.05, .09, .07, 'trim', e * (x - .0), y - .055, z, 0, 0, 0, .01); } for (let k = 0; k < 12; k++) box(x * 2, .02, .06, 'trim', 0, y - .005, z0 + .06 + k * .205, 0, 0, 0, .006); box(1.24, .075, .07, 'trim', 0, y + .06, z0 - .03, 0, 0, 0, .02); for (let k = -5; k <= 5; k++) cyl(.029, .029, .012, 'lamp', k * .108, y + .06, z0 - .068, HP, 0, 0, 14);
      // Hard-shell tent, awning along the side, recovery boards
      loft([[0, .56, .66], [.02, .60, .70], [.085, .60, .70], [.10, .585, .685]].map(r => [y + .03 + r[0], r[1], r[2], .02, 1.38, 9]), 60, 'shell'); loft([[.112, .59, .69], [.17, .575, .675], [.20, .50, .60], [.205, .3, .4], [.206, .02, .02]].map(r => [y + .03 + r[0], r[1], r[2], .02, 1.38, 9]), 60, 'shell'); for (const q of [[-.3, .70], [.3, .70]]) box(.035, .11, .015, 'steel', q[0], y + .14, 1.38 + q[1]); box(.10, .11, 2.0, 'canvas', -(x + .075), y + .03, 1.02, 0, 0, 0, .03); for (const y2 of [0, .035]) box(1.12, .028, .30, 'orange', .0, y + .035 + y2, .30, 0, .0, 0, .010);
      // Ladder at the back, spare on a swing arm, two cans on the other side
      for (const s of [-.70, -.56]) tube([[s, .62, p.TAIL + .06], [s, .90, p.TAIL + .075], [s, 1.42, p.RB + .10], [s, p.ROOF + .09, p.RB + .02]], .012, 'trim', 24); for (let k = 0; k < 5; k++) { const t = k / 4, yy = .66 + .72 * t, z = p.TAIL + .07 - .20 * Math.max(0, t - .3) / .7; rod([-.70, yy, z], [-.56, yy, z], .010, 'trim'); }
      const z = p.TAIL + .30, y0 = p.rearY + .10; rod([.80, y0, z - .16], [.80, y0 + .26, z - .16], .028, 'frame'); box(.86, .06, .06, 'frame', .40, y0 + .03, z - .16, 0, 0, 0, .01); box(.07, .46, .06, 'frame', .27, y0 + .25, z - .16, 0, 0, 0, .01); wheel(1, .27, .57, z, 0, -HP, 0, .985);
      box(.40, .03, .22, 'frame', -.44, y0 + .015, z - .03, 0, 0, 0, .006); for (const xx of [-.545, -.345]) { box(.165, .43, .19, 'green', xx, y0 + .25, z - .03, 0, 0, 0, .03); for (const s of [-1, 1]) box(.12, .010, .008, 'green', xx, y0 + .25, z + .066, 0, 0, s * .95, .003); cyl(.028, .028, .035, 'trim', xx - .03, y0 + .48, z - .03); box(.10, .016, .022, 'green', xx + .02, y0 + .485, z - .03, 0, 0, 0, .006); } box(.42, .022, .22, 'canvas', -.44, y0 + .28, z - .03, 0, 0, 0, .004);
    }; suv(p);
  }
  function mesa() {
    const p = { id: 'mesa', big: false, FW: -1.524, RW: 1.524, YC: -.17, RA: .575, SILL: -.03, NOSE: -2.20, TAIL: 2.37, BELT: .755, HOOD: .715, ROOF: 1.375, HW: .925, WS: .855, HD: .665, WB: -1.02, WT: -.28, RB: 2.12, rise: .06, chin: .30, kick: .26, crease: .50, bulge: .034, flare: .06, crown: .034, press: .026, bow: .20, noseLow: .36, tailLow: .27, gate: .78, scoop: true, doors: [-.93, .12, 1.00], handles: [-.03, .86], B: [.12, .17], C: [1.00, .98], D: [2.17, 1.90, .36], grille: [.86, .42, .655], bars: 3, lampY: .585, lampH: .145, bumpY: .24, rearY: .20, tl: .30, floor: .10, seat: [-.39, -.14] };
    p.load = () => {
      const y = p.ROOF + .05; for (const e of [-1, 1]) { tube([[e * .60, y - .03, .0], [e * .61, y + .03, .08], [e * .61, y + .035, 1.0], [e * .61, y + .03, 1.82], [e * .60, y - .03, 1.92]], .015, 'trim', 30); for (const z of [.35, 1.0, 1.6]) box(.03, .05, .06, 'trim', e * .61, y + .0, z, 0, 0, 0, .008); } for (const z of [.35, 1.0, 1.6]) box(1.2, .02, .05, 'trim', 0, y + .035, z, 0, 0, 0, .008);
      box(1.16, .07, .065, 'trim', 0, y + .055, p.WT - .02, 0, 0, 0, .02); for (let k = -5; k <= 5; k++) cyl(.027, .027, .012, 'lamp', k * .10, y + .055, p.WT - .055, HP, 0, 0, 14); for (const s of [0, .035]) box(.28, .028, 1.1, 'orange', -.25, y + .065 + s, 1.0, 0, 0, 0, .01); loft([[0, .20, .30], [.02, .22, .32], [.20, .22, .32], [.23, .20, .30], [.232, .02, .02]].map(r => [y + .05 + r[0], r[1], r[2], .30, 1.05, 7]), 40, 'trim'); for (const z of [.9, 1.2]) box(.455, .19, .03, 'orange', .30, y + .155, z, 0, 0, 0, .004);
      // Hoops over the open front wheels, tow hooks, a high lift jack on the back
      rod([-.55, .60, p.TAIL + .10], [.55, .60, p.TAIL + .10], .022, 'steel', 10); box(.05, .10, .10, 'orange', .30, .60, p.TAIL + .10, 0, 0, 0, .01); box(.08, .14, .06, 'orange', -.46, .60, p.TAIL + .10, 0, 0, 0, .01); for (const x of [-.36, .16]) box(.04, .10, .08, 'frame', x, .60, p.TAIL + .06, 0, 0, 0, .008);
    }; suv(p);
  }
  ({ clay: wagon, ridge: pickup, atlas, mesa })[sp.id]();
  }
  window.Bodies = { body };
})();
