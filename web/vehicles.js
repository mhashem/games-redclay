// The trucks, as numbers. Units: metres, kilograms, newtons, seconds. No graphics.
// Where each number comes from, and which ones are estimates, is in docs/VEHICLES.md.
(function (root) {
  const curve = pts => rpm => { if (rpm <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (rpm <= pts[i][0]) { const [a, x] = pts[i - 1], [b, y] = pts[i]; return x + (y - x) * (rpm - a) / (b - a); } return 0; };
  const deg = d => d * Math.PI / 180;

  // A modern mid-size double cab, 5-foot bed: independent front suspension, live rear axle on coils, 2.4 turbo, 8 gears.
  const ridge = {
    id: 'ridge', name: 'Ridge 2.4T', kind: 'Double-cab pickup', specs: [['Power', '278 hp'], ['Torque', '430 Nm'], ['Gearbox', '8-speed'], ['Weight', '2,109 kg']],
    medals: [185, 205, 240], paints: ['#7d2f1d', '#6f7462', '#c9c6bb', '#23323d'],
    mass: 2184, sprung: 1874, I: [4950, 5100, 930], Lf: 1.400, Lr: 1.950, track: 0.838, R: 0.401, cg: 0.20, axleY: -0.12,
    front: { ifs: true, m: 110, I: 110 * 0.838 ** 2, base: 0.838, spring: 36000, bump: 2400, rebound: 4300, up: 0.10, down: 0.10, stop: 160000, sway: 14000, rc: -0.30, arm: 0.09, pull: -0.24, shaft: 3700, blow: 40000 },
    rear: { m: 200, I: 200 * 0.55 ** 2, base: 0.53, spring: 39400, bump: 2200, rebound: 3900, up: 0.11, down: 0.14, stop: 160000, sway: 2500, rc: 0.08, arm: 0.44, pull: -0.24, shaft: 6000, blow: 44000 },
    tyreK: 230000, tyreC: 1700, wheelI: 2.9, bristle: 135000, bristleC: 2300, relax: 0.42,
    idle: 750, redline: 6200, engineI: 0.24, firing: 2, turbo: 0.42,
    torque: curve([[600, 150], [1000, 235], [1400, 350], [1700, 430], [3600, 430], [4400, 412], [5200, 375], [6000, 330], [6300, 290], [6600, 0]]),
    gears: [4.413, 2.808, 1.950, 1.511, 1.274, 1.000, 0.793, 0.651], reverse: 3.645, final: 3.583, low: 2.57, shiftTime: 0.2, shiftCut: 0.55, stall: 0.0072, lockup: true,
    modes: ['2H', '4H', '4L'], lowBelow: 2.4, lowTime: 0.9, locker: 'rear', swayOff: true, atrac: true, gradeHold: true,
    brakes: [4300, 2700], steer: 0.56, cda: 0.74, drag: 1,
    half: [0.96, 2.33, 3.08], // half width, nose and tail measured from the balance point
    hull: [[-.86, -.03, -2.28], [.86, -.03, -2.28], [-.7, -.18, -1.95], [.7, -.18, -1.95], [-.86, -.075, 3.03], [.86, -.075, 3.03], [-.85, -.225, .1], [.85, -.225, .1], [-.3, -.225, -.6], [.3, -.225, .8], [-.62, 1.36, -.2], [.62, 1.36, -.2], [-.62, 1.34, 1.05], [.62, 1.34, 1.05], [-.92, .62, -2.0], [.92, .62, -2.0], [-.93, .72, 2.9], [.93, .72, 2.9]]
  };

  // The truck of version 1: an old-school wagon on two live axles.
  const clay = {
    id: 'clay', name: 'Clay Classic', kind: 'Old-school wagon', specs: [['Power', '170 hp'], ['Torque', '368 Nm'], ['Gearbox', '5-speed'], ['Weight', '2,150 kg']],
    medals: [185, 205, 240], paints: ['#d08a10', '#3f5a3a', '#c9c2ac', '#5d1f18'],
    mass: 2150, sprung: 1790, I: [3300, 3700, 980], Lf: 1.4, Lr: 1.4, track: 0.86, R: 0.46, cg: 0.10, axleY: -0.12,
    front: { m: 180, I: 74, base: 0.56, spring: 28500, bump: 1900, rebound: 3500, up: 0.13, down: 0.19, stop: 150000, sway: 6000, rc: 0.1, arm: 0.44, pull: -0.24, shaft: 5200, blow: 42000 },
    rear: { m: 180, I: 74, base: 0.56, spring: 28500, bump: 1900, rebound: 3500, up: 0.13, down: 0.19, stop: 150000, sway: 500, rc: 0.1, arm: 0.44, pull: -0.24, shaft: 5200, blow: 42000 },
    tyreK: 200000, tyreC: 1700, wheelI: 5.2, bristle: 125000, bristleC: 2600, relax: 0.42,
    idle: 750, redline: 5000, engineI: 0.32, firing: 3, turbo: 0,
    torque: curve([[600, 170], [1200, 262], [1800, 350], [2600, 368], [3400, 350], [4200, 292], [5000, 215], [5300, 0]]),
    gears: [3.52, 2.04, 1.4, 1.0, 0.72], reverse: 3.3, final: 3.9, low: 2.57, shiftTime: 0.32, stall: 0.0068, lockup: false,
    modes: ['4H', '4L'], lowBelow: 14, lowTime: 0.35, locker: 'both', swayOff: false, atrac: false,
    brakes: [2500, 1500], steer: 0.6, cda: 1.0, drag: 1,
    half: [0.95, 2.25, 2.25], feel: [-0.34, -0.2, 0, 0.2, 0.34],
    hull: [[-.88, -.18, -2.2], [.88, -.18, -2.2], [-.88, -.14, 2.2], [.88, -.14, 2.2], [-.92, -.1, 0], [.92, -.1, 0], [0, -.1, .3], [-.72, 1.52, -.1], [.72, 1.52, -.1], [-.72, 1.52, 1.95], [.72, 1.52, 1.95], [-.85, .7, -2], [.85, .7, -2], [-.86, .7, 2], [.86, .7, 2]]
  };
  for (const v of [ridge, clay]) {
    const L = v.Lf + v.Lr; v.wheelbase = L; v.wheels = [[-v.track, -v.Lf], [v.track, -v.Lf], [-v.track, v.Lr], [v.track, v.Lr]];
    v.front.rest = v.sprung * 9.81 * v.Lr / L / 2 / v.front.spring; v.rear.rest = v.sprung * 9.81 * v.Lf / L / 2 / v.rear.spring;
    v.hullCG = v.hull.map(p => [p[0], p[1] - v.cg, p[2]]); v.mid = (v.Lr - v.Lf) / 2; v.feel = v.feel || [-.84, -.5, 0, .5, .84].map(k => k * v.R);
  }
  root.Vehicles = { ridge, clay, list: [ridge, clay], deg };
})(typeof module === 'object' ? module.exports : window);
