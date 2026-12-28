# Specification, version 2.0

Pick an event, a truck and a colour. Best results are kept per event and truck.

## Obstacle trail (1,278 m, new in 2.0)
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

Held by tests: an auto-driver that watches the axle gauge brings both trucks through with no tow (pickup about 7.5 minutes, wagon about 6.5). 2H fails six of the obstacles. 4H fails the ditch in the pickup. Rushing the logs, rocks or steps costs an axle 29 to 69% of its health.

## Controls
- **Touch:** a steering wheel you turn (a third of the short side of the screen, 104 to 176 px), a gas and a brake pedal where higher is harder, 2H / 4H / 4L, Lock, gear down and up, D for automatic.
- **Keyboard:** arrows or WASD, Shift for full gas, Space handbrake, 1 2 3 range, L locker, Q E gears, G automatic or manual, C view, R winch, P pause, M sound.
- Manual refuses a gear that would over-rev the engine.
- Views: chase, high, wheel, bonnet.

## Timed race
- Time trial. A 3-second countdown, four checkpoints, then the finish. Checkpoints count only in order; there are no shortcuts.
- Medals: gold 3:05, silver 3:25, bronze 4:00. The best time and its splits are kept in the browser.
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
The pickup is in [VEHICLES.md](VEHICLES.md). The wagon, Clay Classic: 2,150 kg, wheelbase 2.8 m, tyre radius 0.46 m. Five-speed automatic, high and low range (2.57:1).

| | Target the tests hold it to | Wagon, measured in 2.0 |
|---|---|---|
| 0-100 km/h | 9 to 18 s | 11.7 s |
| 80-0 km/h | 26 to 45 m | 32.2 m |
| Side slope | holds 30°, rolls over at 55° | passes |
| Auto-driver, whole course | under 240 s, no crash, no rescue | 195 to 211 s (pickup: 219 s) |

Wagon: 4H and 4L, both axles lock in 4L, switching works below about 50 km/h. Pickup: 2H, 4H and 4L, rear axle locks in 4L, switching needs walking pace. Long hard work in high range heats the gearbox oil; past 130 °C it loses power until it cools.

## Known limits
- Not yet measured on a real phone. The game lowers resolution, then effects, then shadows if frames are slow.
- Three.js and the fonts load from public servers, so the first load needs internet.
