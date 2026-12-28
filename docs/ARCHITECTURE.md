# Architecture

`web/` is the whole game. Plain scripts, loaded in this order:

| File | Job | Uses Three.js |
|---|---|---|
| `rocks.js` | Height maps of the four scanned rocks (generated) | no |
| `shapes.js` | Simplified plant and rock meshes (generated) | no |
| `vehicles.js` | Every number of each truck | no |
| `world.js` | The two courses: road line, terrain, obstacles, plant positions, signs | no |
| `car.js` | The vehicle simulation, and the auto-driver used by tests | no |
| `car3d.js` | Bodies and running gear of the trucks, moved by the simulation | yes |
| `scene.js` | Light, ground, jungle, water, dust, camera, final image pass | yes |
| `sound.js` | All sound, made in code | no |
| `game.js` | Title, input, trail and race rules, gauges, main loop | no |

`world.js` and `car.js` know nothing about graphics, so they run in Node and can be tested in seconds.

## One ground for eyes and wheels
`World.ground()` gives the height the tyres feel: terrain grid + ruts and lumps (`micro`) + rocks (`stoneAt`). `scene.js` builds the road mesh from the same functions. Change the shape there, never in the drawing only.

## The vehicle (`car.js`)
Runs at 240 steps a second, in metres, kilograms, seconds and newtons. `Car.create(world, s, truck)` takes any entry of `Vehicles`; `Car.setMode` changes 2H, 4H, 4L.
- **Body:** one rigid body that can move and turn in every direction.
- **Solid axles:** each axle is a beam that moves up and down and tilts. A wheel lifted by a rock pushes its partner down.
- **Independent front (pickup):** the same maths with each wheel's weight at the end of the beam, so one wheel barely moves the other.
- **Axle strain:** see [VEHICLES.md](VEHICLES.md).
- **Springs and dampers:** dampers resist stretching more than squashing. Rubber stops catch the end of the travel.
- **Tyres:** the contact patch is modelled as bristles (the "brush" model). They bend first, then slide once the force passes grip x load.
- **Drive:** engine torque curve > torque converter (a fluid coupling that lets the engine turn while the car stands still) > gearbox > high/low range > differentials (gears that let left and right wheels turn at different speeds, or lock them together).

## Drawing
The scene is drawn into a high-range image, then a last pass adds contact shading, glow, light shafts through the trees, eye adaptation, sharpening, a film-like curve and grain. `Stage.create` builds a course and `dispose` frees it; the renderer is shared. Fine road mesh is built only near the car. Plants have a close and a far version. `window.redclay` exposes the running game to the browser test.
