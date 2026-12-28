# Specification, version 3.0

Pick an event, a truck and a colour. Best results are kept per event and truck.

## Obstacle trail (1,278 m)
- No countdown and no time limit. Eleven obstacles; the counter at the top left goes up when the rear wheels are clear.
- Three stars: no tow, both axles at 75% or better. Two stars: up to two tows, both at 40% or better. One star: reaching the end.
- Winch button after about 2 seconds stuck, or when an axle snaps. It puts the truck back before the obstacle, repaired, and counts as a tow.
- The sign names each obstacle with a hint. It turns red when the selected range is not enough.

| Obstacle | At | Needs |
|---|---|---|
| Loose climb | 112 | 4H |
| Cross-axle holes | 214 | 4L and locker |
| Fallen logs | 306 | 4L |
| Rock garden | 396 | 4L |
| Bog | 498 | 4H, steady |
| Rock steps | 598 | 4L |
| Side slope | 700 | 4H, slow |
| Deep ford | 800 | 4L, walking pace |
| Boulder field | 902 | 4L, wheels on the low rocks |
| Slanted ditch | 1,004 | 4L and locker |
| Steep drop | 1,106 | 4L, engine braking |

Held by tests: an auto-driver that watches the axle gauge brings all four trucks through five times in a row with no tow (6.5 to 9 minutes). 2H fails six of the obstacles in the pickup. 4H fails the cross-axle holes and the boulders. Nine crossings of the logs, rocks and steps cost the axles nothing at a crawl and more than one whole axle in a rush.

The trail changes as you drive: tyres press ruts that stay until you restart, and loose rocks and branches move.

## Controls
- **Touch:** a steering wheel that turns 220° each way (a third of the short side of the screen, 104 to 176 px), a gas and a brake pedal where higher is harder, 2H / 4H / 4L, Locks, Tyres, Crawl, gear down and up, D for automatic. The wheel straightens itself as the truck rolls and only slowly at rest; rocks kick it.
- **Keyboard:** arrows or WASD, Shift for full gas, Space handbrake, 1 2 3 range, L diff locks, T tyre pressure, X crawl control, Q E gears, G automatic or manual, C view, R winch, P pause, M sound.
- Manual refuses a gear that would over-rev the engine.
- **Locks** go one step at a time. Low range: open, rear, all axles (the pickup has only the rear). Atlas in high range: centre open or locked.
- **Tyres** steps through road, middle, trail and lowest safe pressure. Only standing still.
- **Crawl** (4L) holds 1.6, 2.9 or 4.7 km/h by itself, up or down, while you steer. Gas overrides it, the brake switches it off.
- Views: chase, high, wheel, bonnet, driver's seat.

## Timed race
- Time trial. A 3-second countdown, four checkpoints, then the finish. Checkpoints count only in order; there are no shortcuts.
- Medals per truck: Ridge and Clay 3:05, 3:25, 4:00. Atlas 3:10, 3:32, 4:10. Mesa 3:25, 3:45, 4:20. The best time and its splits are kept in the browser.
- After about 2 seconds stuck, tipped over or more than 13 m from the middle of the road, a button puts the car back on the road. The only cost is the time lost.
- Leaving the page pauses the race.

## Race course (metres from the start of the road, 2,478 m in all)
The car starts at 24 and finishes at 2,408. Checkpoints: 501, 978, 1,454, 1,931.

| Section | Where |
|---|---|
| Mud | 340, 1,010, 1,540, 2,220 |
| Jumps | 558, 1,396, 2,050 |
| Cross-axle ruts (alternating left and right holes) | 681, 1,657 |
| Streams | 800, 1,708 |
| Rock gardens | 894, 1,917 |
| Steep climb | 1,259 |

The course is generated from a fixed seed, so it is the same every time. The co-driver sign announces each section and bend, and says when low range helps.

## Vehicles
All four are in [VEHICLES.md](VEHICLES.md). The wagon, Clay Classic: 2,150 kg, wheelbase 2.8 m, tyre radius 0.46 m. Five-speed automatic, high and low range (2.57:1).

| | Target the tests hold it to | Clay, measured in 3.0 |
|---|---|---|
| 0-100 km/h | 9 to 18 s | 12.0 s |
| 80-0 km/h | 26 to 45 m | 32.9 m |
| Side slope | holds 30°; at 55° slides on clay, rolls if the tyres catch | passes |
| Auto-driver, whole course | under 240 s, no crash, no rescue | 199 to 206 s (Ridge 218 s, Atlas 224 s, Mesa 230 s) |

Clay: 4H and 4L, both axles lock in 4L, switching works below about 50 km/h. Ridge and Mesa: 2H, 4H, 4L. Atlas: 4H full time and 4L. These three change range at walking pace. Long hard work in high range heats the gearbox oil; past 130 °C it loses power until it cools.

## Known limits
- Not yet measured on a real phone. The game lowers resolution, then effects, then shadows if frames are slow.
- Babylon.js (about 9 MB before compression), Jolt and the fonts load from public servers, so the first load needs internet.
- In the timed race the auto-driver runs the tall Atlas wide in fast bends if it pushes hard. It is a tall truck.
