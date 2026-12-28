# Architecture

`web/` is the whole game. Plain scripts, loaded in this order after Babylon.js:

| File | Job | Uses graphics |
|---|---|---|
| `rocks.js` | Height maps of the four scanned rocks (generated) | no |
| `shapes.js` | Simplified plant and rock meshes (generated) | no |
| `world.js` | The two courses: road line, terrain, obstacles, ruts pressed by tyres, plant positions, signs | no |
| `vehicles.js` | Every number of each truck | no |
| `solid.js` | The solid world in the Jolt physics engine: truck, axles, ground, trunks, loose rocks | no |
| `car.js` | Forces on the truck: tyres, springs, engine to wheels. Also crawl control and the auto-driver used by tests | no |
| `geo.js` | Geometry kit: vectors, turns, boxes, tubes, turned and pressed shapes | no |
| `gpu.js` | Light model, shadow maps, sky, last image pass, on Babylon.js | yes |
| `bodies.js` | Bodywork of the four trucks | yes |
| `car3d.js` | Tyres, wheels, axles, links, driver, and the truck shader | yes |
| `scene.js` | Ground, jungle, water, dust, loose rocks, camera | yes |
| `sound.js` | All sound, made in code | no |
| `game.js` | Title, input, trail and race rules, gauges, main loop | no |

The files without graphics run in Node, so the physics is tested without a browser.

## Who moves what
`car.js` runs at 120 steps a second with two slices each, so 240 slices. In each slice it reads where Jolt has every body, works out the forces of tyres, springs and engine, and hands them over. Jolt then moves everything and keeps it from passing through the ground, trunks, rocks and the truck itself.

- **Bodies:** the frame with its bodywork, and the axles. A live axle is one body on a joint that lets it rise, fall and tilt. An independent wheel may only rise and fall.
- **Ground:** the road near the truck becomes height-map patches in Jolt, for the bodywork and loose rocks. Trunks near the truck become posts.
- **Tyres** do not use Jolt's collisions. Each feels the ground along two strips of its tread, finds where it touches and which way the ground faces, and bends like bristles before it slides (the brush model).
- **Why not Jolt's ready-made vehicle?** It has no torque converter, no live axles, and a simpler tyre. Ours is checked against published road tests.
- **Drive:** engine torque curve > turbo lag > torque converter > gearbox > high or low range > centre differential or locked transfer case > axle differentials, open or locked in steps.
- **Tyre pressure:** stiffness follows Rhyne's formula from the tyre's size and pressure. Soft tyres sink less, grip more on rock and roll harder.
- **Ruts:** `World.press()` remembers how far each spot has been pushed down. `ground()` includes it, so the next wheel feels it, and `scene.js` presses it into the road mesh.

## One ground for eyes and wheels
`World.ground()` gives the height the tyres feel: terrain grid + ruts and lumps (`micro`) + rocks (`stoneAt`) - prints. `scene.js` builds the road mesh from the same functions. Change the shape there, never in the drawing only.

## Drawing
- `gpu.js` wraps each material in one common frame: my code says what the surface is (colour, roughness, metal, clear coat), the frame lights it. One sun with two shadow maps (sharp near the truck, wide around it), light from the whole sky blurred to suit each roughness, damp air that glows towards the sun.
- The last pass adds contact shading, glow, light shafts, eye adaptation, sharpening, a film-like curve and grain.
- All plants of a kind are drawn in one go. Each frame only the patches in view are sent to the graphics card.
- A truck is about 50 meshes with one shader. Tyres go flat where they meet the ground. Mud builds up by height, by wheel spray and by what you drove through; streams rinse it.
- `Stage.create` builds a course and `dispose` frees it. `Stage.ready` waits for the shaders, so nothing pops in. `window.redclay` exposes the running game to the browser test.
