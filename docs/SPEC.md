# Specification, version 1.0

## Race
- Time trial. A 3-second countdown, four checkpoints, then the finish. Checkpoints count only in order; there are no shortcuts.
- Medals: gold 3:05, silver 3:25, bronze 4:00. The best time and its splits are kept in the browser.
- After about 2 seconds stuck, tipped over or more than 13 m from the middle of the road, a button puts the car back on the road. The only cost is the time lost.
- Leaving the page pauses the race.

## Course (metres from the start of the road, 2,478 m in all)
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

## Vehicle
2,150 kg, wheelbase 2.8 m, tyre radius 0.46 m. Five-speed automatic, high and low range (2.57:1).

| | Target the tests hold it to | Measured in 1.0 |
|---|---|---|
| 0-100 km/h | 9 to 18 s | 13.2 s |
| 80-0 km/h | 26 to 45 m | 32.6 m |
| Side slope | holds 30°, rolls over at 55° | passes |
| Auto-driver, whole course | under 240 s, no crash, no rescue | 193 to 210 s |

High range (4H): left and right wheels turn freely, traction and stability control on. Low range (4L locked): left and right locked together, traction control off. Switching works below about 50 km/h. Anti-lock brakes work in both.

## Known limits of 1.0
- Not yet measured on a real phone. The game lowers resolution, then effects, then shadows if frames are slow.
- Three.js and the fonts load from public servers, so the first load needs internet.
