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
    rear: { m: 200, I: 200 * 0.55 ** 2, base: 0.53, spring: 39400, bump: 2200, rebound: 3900, up: 0.11, down: 0.14, stop: 160000, sway: 2500, rc: 0.08, arm: 0.44, pull: -0.24, shaft: 6000, blow: 44000, diff: { x: 0, r: 0.14 } },
    tyreC: 1700, wheelI: 2.9, bristle: 135000, bristleC: 2300, relax: 0.42,
    idle: 750, redline: 6200, engineI: 0.24, firing: 2, turbo: 0.42,
    torque: curve([[600, 150], [1000, 235], [1400, 350], [1700, 430], [3600, 430], [4400, 412], [5200, 375], [6000, 330], [6300, 290], [6600, 0]]),
    gears: [4.413, 2.808, 1.950, 1.511, 1.274, 1.000, 0.793, 0.651], reverse: 3.645, final: 3.583, low: 2.57, shiftTime: 0.2, shiftCut: 0.55, stall: 0.0072, lockup: true,
    modes: ['2H', '4H', '4L'], lowBelow: 2.4, lowTime: 0.9, lockers: ['R'], lockLow: true, swayOff: true, atrac: true, gradeHold: true,
    tyre: { size: '265/70R17', foot: 205, od: 804, rim: 432, road: 35, trail: 20, floor: 15, asphalt: 1.10 },
    brakes: [4700, 2700], steer: 0.56, cda: 0.74, drag: 1,
    half: [0.96, 2.33, 3.08], // half width, nose and tail measured from the balance point
    hull: [[-.86, .10, -2.28], [.86, .10, -2.28], [-.62, -.10, -1.95], [.62, -.10, -1.95], [-.80, .0, 3.0], [.80, .0, 3.0], [-.90, -.12, -.55], [.90, -.12, -.55], [-.90, -.12, 1.0], [.90, -.12, 1.0], [-.28, -.215, -.9], [.28, -.215, -.9], [-.28, -.215, .7], [.28, -.215, .7], [-.62, 1.36, -.2], [.62, 1.36, -.2], [-.62, 1.34, 1.05], [.62, 1.34, 1.05], [-.92, .62, -2.0], [.92, .62, -2.0], [-.93, .72, 2.9], [.93, .72, 2.9]]
  };

  // The truck of version 1: an old-school wagon on two live axles.
  const clay = {
    id: 'clay', name: 'Clay Classic', kind: 'Old-school wagon', specs: [['Power', '170 hp'], ['Torque', '368 Nm'], ['Gearbox', '5-speed'], ['Weight', '2,150 kg']],
    medals: [185, 205, 240], paints: ['#d08a10', '#3f5a3a', '#c9c2ac', '#5d1f18'],
    mass: 2150, sprung: 1790, I: [3300, 3700, 980], Lf: 1.4, Lr: 1.4, track: 0.86, R: 0.46, cg: 0.10, axleY: -0.12,
    front: { m: 180, I: 74, base: 0.56, spring: 28500, bump: 1900, rebound: 3500, up: 0.13, down: 0.19, stop: 150000, sway: 6000, rc: 0.1, arm: 0.44, pull: -0.24, shaft: 5200, blow: 42000, diff: { x: 0.26, r: 0.16 } },
    rear: { m: 180, I: 74, base: 0.56, spring: 28500, bump: 1900, rebound: 3500, up: 0.13, down: 0.19, stop: 150000, sway: 500, rc: 0.1, arm: 0.44, pull: -0.24, shaft: 5200, blow: 42000, diff: { x: 0.08, r: 0.16 } },
    tyreC: 1700, wheelI: 5.2, bristle: 125000, bristleC: 2600, relax: 0.42,
    idle: 750, redline: 5000, engineI: 0.32, firing: 3, turbo: 0,
    torque: curve([[600, 170], [1200, 262], [1800, 350], [2600, 368], [3400, 350], [4200, 292], [5000, 215], [5300, 0]]),
    gears: [3.52, 2.04, 1.4, 1.0, 0.72], reverse: 3.3, final: 3.9, low: 2.57, shiftTime: 0.32, stall: 0.0068, lockup: false,
    modes: ['4H', '4L'], lowBelow: 14, lowTime: 0.35, lockers: ['RF'], lockLow: true, swayOff: false, atrac: false,
    tyre: { size: '36x12.5R16', foot: 250, od: 920, rim: 406, road: 32, trail: 22, floor: 15, asphalt: 1.0 },
    brakes: [2500, 1500], steer: 0.6, cda: 1.0, drag: 1,
    half: [0.95, 2.25, 2.25], feel: [-0.34, -0.2, 0, 0.2, 0.34],
    hull: [[-.88, -.18, -2.2], [.88, -.18, -2.2], [-.88, -.14, 2.2], [.88, -.14, 2.2], [-.92, -.1, 0], [.92, -.1, 0], [0, -.1, .3], [-.72, 1.52, -.1], [.72, 1.52, -.1], [-.72, 1.52, 1.95], [.72, 1.52, 1.95], [-.85, .7, -2], [.85, .7, -2], [-.86, .7, 2], [.86, .7, 2]]
  };

  // ---------- Mid-size wagon, 4.0 V6 ----------
  // First as it leaves the factory. Nobody drives this one in the game; the tests race it against published road tests,
  // so the engine, gearbox and tyre model are proven before the big axles go in.
  const mesaStock = {
    id: 'mesaStock', name: 'Mesa 4.0, factory', mass: 2230, sprung: 1900, I: [4300, 4500, 880], Lf: 1.283, Lr: 1.506, track: 0.803, R: 0.402, cg: 0.235, axleY: -0.12,
    front: { ifs: true, m: 105, I: 105 * 0.803 ** 2, base: 0.803, spring: 31700, bump: 2200, rebound: 4000, up: 0.09, down: 0.10, stop: 160000, sway: 13000, rc: -0.30, arm: 0.09, pull: -0.24, shaft: 3700, blow: 40000 },
    rear: { m: 205, I: 205 * 0.55 ** 2, base: 0.53, spring: 31500, bump: 2100, rebound: 3700, up: 0.10, down: 0.13, stop: 160000, sway: 3500, rc: 0.08, arm: 0.44, pull: -0.24, shaft: 6000, blow: 44000, diff: { x: 0, r: 0.14 } },
    tyre: { size: '265/70R17', foot: 205, od: 804, rim: 432, road: 32, trail: 20, floor: 15, asphalt: 1.03 },
    tyreC: 1700, wheelI: 2.9, bristle: 135000, bristleC: 2300, relax: 0.42,
    idle: 700, redline: 5800, engineI: 0.26, firing: 3, turbo: 0,
    torque: curve([[600, 190], [1000, 262], [1600, 310], [2400, 338], [3400, 358], [4400, 377], [5000, 366], [5600, 343], [5900, 310], [6200, 0]]),
    gears: [3.520, 2.042, 1.400, 1.000, 0.716], reverse: 3.224, final: 3.727, low: 2.566, shiftTime: 0.3, shiftCut: 0.4, stall: 0.0062, lockup: true,
    modes: ['2H', '4H', '4L'], lowBelow: 2.4, lowTime: 0.9, lockers: ['R'], lockLow: true, swayOff: false, atrac: true, gradeHold: true,
    brakes: [4600, 2600], steer: 0.58, cda: 0.92, half: [0.96, 2.2, 2.6], hull: [[-.8, -.2, -1.9], [.8, -.2, -1.9], [-.8, -.2, 2.2], [.8, -.2, 2.2], [-.9, .6, -2], [.9, .6, -2], [-.9, .6, 2.3], [.9, .6, 2.3]], paints: ['#888888'], specs: [], medals: [0, 0, 0]
  };
  // As built: live axles front and rear with 40-spline shafts, 5.13 gears, air lockers, long-travel coilovers, 40-inch tyres
  const mesa = {
    ...mesaStock, id: 'mesa', name: 'Mesa 4.0 Crawler', kind: 'Built wagon on solid axles and 40s', specs: [['Power', '270 hp'], ['Torque', '377 Nm'], ['Tyres', '40 in'], ['Weight', '2,722 kg']],
    medals: [205, 225, 260], paints: ['#8c8f86', '#b9a26c', '#23343a', '#a8421f'],
    mass: 2797, sprung: 2087, I: [5300, 5700, 1050], Lf: 1.393, Lr: 1.655, track: 0.927, R: 0.504, cg: 0.085, axleY: -0.30,
    front: { m: 365, I: 365 * 0.70 ** 2, base: 0.50, spring: 35000, bump: 2700, rebound: 4700, up: 0.16, down: 0.22, stop: 150000, sway: 0, rc: 0.10, arm: 0.40, pull: -0.20, shaft: 10500, blow: 82000, diff: { x: 0.24, r: 0.147 } },
    rear: { m: 345, I: 345 * 0.70 ** 2, base: 0.50, spring: 29400, bump: 2400, rebound: 4200, up: 0.16, down: 0.22, stop: 150000, sway: 2200, rc: 0.12, arm: 0.42, pull: -0.20, shaft: 12000, blow: 86000, diff: { x: 0, r: 0.147 } },
    tyre: { size: '40x13.50R17', foot: 290, od: 1008, rim: 432, road: 30, trail: 12, floor: 6, asphalt: 0.96, bead: true },
    tyreC: 2300, wheelI: 9.4, bristle: 125000, bristleC: 3000, relax: 0.52, final: 5.13,
    lockers: ['R', 'RF'], lockLow: false, atrac: false, tilt: 0.42, steer: 0.62, cda: 1.35,
    half: [1.02, 2.23, 2.55],
    hull: [[-.62, .12, -2.22], [.62, .12, -2.22], [-.8, .02, -.75], [.8, .02, -.75], [-.86, -.08, -.5], [.86, -.08, -.5], [-.86, -.08, 1.0], [.86, -.08, 1.0], [-.3, -.12, -.5], [.3, -.12, .7], [-.7, .16, 2.5], [.7, .16, 2.5], [-.62, 1.42, -.2], [.62, 1.42, -.2], [-.62, 1.40, 2.0], [.62, 1.40, 2.0], [-.94, .62, -2.0], [.94, .62, -2.0], [-.94, .72, 2.4], [.94, .72, 2.4]]
  };

  // ---------- Full-size wagon, 3.5 twin-turbo V6 ----------
  const atlasStock = {
    id: 'atlasStock', name: 'Atlas 3.5TT, factory', mass: 2595, sprung: 2230, I: [5700, 5900, 1150], Lf: 1.340, Lr: 1.510, track: 0.8325, R: 0.402, cg: 0.265, axleY: -0.12,
    front: { ifs: true, m: 135, I: 135 * 0.8325 ** 2, base: 0.8325, spring: 37000, bump: 2700, rebound: 4700, up: 0.10, down: 0.11, stop: 170000, sway: 17000, rc: -0.30, arm: 0.09, pull: -0.24, shaft: 5200, blow: 48000 },
    rear: { m: 230, I: 230 * 0.56 ** 2, base: 0.55, spring: 35000, bump: 2500, rebound: 4300, up: 0.11, down: 0.15, stop: 170000, sway: 6000, rc: 0.08, arm: 0.44, pull: -0.24, shaft: 9500, blow: 52000, diff: { x: 0, r: 0.15 } },
    tyre: { size: '265/65R18', foot: 205, od: 802, rim: 457, road: 35, trail: 20, floor: 16, asphalt: 1.08 },
    tyreC: 1800, wheelI: 3.1, bristle: 145000, bristleC: 2400, relax: 0.42,
    idle: 650, redline: 5800, engineI: 0.30, firing: 3, turbo: 0.45,
    torque: curve([[600, 220], [1000, 380], [1500, 560], [2000, 650], [3600, 650], [4400, 622], [5200, 560], [5700, 470], [6100, 0]]),
    gears: [4.923, 3.257, 2.349, 1.944, 1.532, 1.193, 1.000, 0.801, 0.661, 0.613], reverse: 4.307, final: 3.307, low: 2.618, shiftTime: 0.18, shiftCut: 0.6, stall: 0.0080, launch: 0.5, lockup: true,
    modes: ['4H', '4L'], lowBelow: 2.4, lowTime: 0.9, centre: 0.4, lockers: ['R', 'RF'], lockLow: true, swayOff: true, atrac: true, gradeHold: true,
    brakes: [6000, 3300], steer: 0.58, cda: 1.2, half: [0.99, 2.25, 2.7], hull: [[-.8, -.2, -1.9], [.8, -.2, -1.9], [-.8, -.2, 2.2], [.8, -.2, 2.2], [-.9, .6, -2], [.9, .6, -2], [-.9, .6, 2.3], [.9, .6, 2.3]], paints: ['#888888'], specs: [], medals: [0, 0, 0]
  };
  // As built: portal boxes at all four wheels (axles sit 98.6 mm above the wheel centres and gear down 1.22 once more), 37-inch tyres
  const atlas = {
    ...atlasStock, id: 'atlas', name: 'Atlas 3.5TT Portal', kind: 'Built full-size wagon on portals and 37s', specs: [['Power', '409 hp'], ['Torque', '650 Nm'], ['Tyres', '37 in'], ['Weight', '2,830 kg']],
    medals: [190, 212, 250], paints: ['#c8c2b0', '#4a5240', '#1d1f21', '#7a1f1a'],
    mass: 2905, sprung: 2345, I: [6500, 6800, 1350], track: 0.9025, R: 0.4635, cg: 0.205, axleY: -0.25,
    front: { ...atlasStock.front, m: 240, I: 240 * 0.9025 ** 2, base: 0.9025, spring: 39000, bump: 3000, rebound: 5200, up: 0.12, down: 0.13, sway: 15000, shaft: 5200 * 1.22, blow: 60000 },
    rear: { ...atlasStock.rear, m: 320, I: 320 * 0.66 ** 2, spring: 37000, bump: 2800, rebound: 4800, up: 0.13, down: 0.19, sway: 4000, shaft: 9500 * 1.22, blow: 64000, diff: { x: 0, r: 0.15, up: 0.0986 } },
    tyre: { size: '37x12.50R17', foot: 260, od: 927, rim: 432, road: 35, trail: 16, floor: 10, asphalt: 0.98, bead: true },
    tyreC: 2100, wheelI: 6.4, bristle: 135000, bristleC: 2800, relax: 0.48, final: 3.307 * 1.22, portal: 0.0986, cda: 1.45, steer: 0.58,
    half: [1.02, 2.24, 2.65],
    hull: [[-.7, .08, -2.24], [.7, .08, -2.24], [-.84, .0, -.55], [.84, .0, -.55], [-.90, -.10, .1], [.90, -.10, .1], [-.88, -.08, .75], [.88, -.08, .75], [-.35, -.16, -.7], [.35, -.16, .7], [-.8, .06, 2.6], [.8, .06, 2.6], [-.66, 1.52, -.3], [.66, 1.52, -.3], [-.66, 1.50, 2.1], [.66, 1.50, 2.1], [-.97, .68, -2.0], [.97, .68, -2.0], [-.97, .78, 2.5], [.97, .78, 2.5]]
  };

  // Vertical stiffness of a radial tyre from its size and pressure (Rhyne, 2005): kg/mm = 0.00028 P sqrt(W OD) + 3.45, with P in kPa
  const stiff = (t, psi) => (0.00028 * psi * 6.895 * Math.sqrt(t.foot * t.od) + 3.45) * 9806.65;
  const all = [ridge, atlas, mesa, clay, atlasStock, mesaStock];
  for (const v of all) {
    const L = v.Lf + v.Lr, f = v.front, r = v.rear, g = 9.81; v.wheelbase = L; v.tilt ||= 0.36; v.tall = v.R + v.cg - v.axleY - v.mass * g / 4 / stiff(v.tyre, v.tyre.road); v.wall = (v.tyre.od - v.tyre.rim) / 2000; // tall: height of the whole truck's balance point, standing still
    f.rest = (v.mass * v.Lr / L - f.m) * g / 2 / f.spring; r.rest = (v.mass * v.Lf / L - r.m) * g / 2 / r.spring; // springs carry everything but the axles
    // The axles are bodies of their own, so the rest of the truck gets its own balance point and its own resistance to turning
    v.Is = [v.I[0] - f.m * v.Lf ** 2 - r.m * v.Lr ** 2, v.I[1] - f.m * v.Lf ** 2 - r.m * v.Lr ** 2 - f.I - r.I, v.I[2] - f.I - r.I].map((x, i) => Math.max(x, v.I[i] * 0.55));
    const back = (f.m * v.Lf - r.m * v.Lr) / v.sprung; v.cg = (v.mass * v.cg - (f.m + r.m) * v.axleY) / v.sprung; v.Lf += back; v.Lr -= back; v.half = [v.half[0], v.half[1] + back, v.half[2] - back];
    v.wheels = [[-v.track, -v.Lf], [v.track, -v.Lf], [-v.track, v.Lr], [v.track, v.Lr]]; v.hullCG = v.hull.map(p => [p[0], p[1] - v.cg, p[2] - back]); v.mid = (v.Lr - v.Lf) / 2; v.feel = v.feel || [-.84, -.5, 0, .5, .84].map(k => k * v.R);
  }
  root.Vehicles = { ridge, atlas, mesa, clay, list: [ridge, atlas, mesa, clay], stock: { atlas: atlasStock, mesa: mesaStock }, stiff, deg };
})(typeof module === 'object' ? module.exports : window);
