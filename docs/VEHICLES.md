# The trucks: which numbers are real

Four trucks, all described in `web/vehicles.js`. No car maker's name, logo or body copy is in the game: the names and the bodies are our own.

- **Ridge 2.4T** uses the published and tested figures of a 2024+ Toyota Tacoma double cab with the 5-foot bed, 2.4 turbo and 8-speed automatic, in TRD Off-Road trim. The body is our own drawing at the same size.
- **Atlas 3.5TT Portal** starts from the published figures of a Toyota Land Cruiser 300 with the 3.5 twin-turbo petrol engine and 10-speed automatic. It is then built the way owners build them: portal boxes at all four wheels and 37-inch tyres.
- **Mesa 4.0 Crawler** starts from the published figures of a 5th-generation Toyota 4Runner with the 4.0 V6. It is then built like a real solid-axle-swap crawler: live axles at both ends, 5.13 gears, air lockers, long coilovers, 40-inch tyres.
- **Clay Classic** is the truck of version 1. It is invented, so there is nothing to compare it with.

The two wagons exist twice in the file. The factory version is raced by the tests against published road tests, which proves the engine, gearbox, brakes and tyres. The built version changes only what the build changes.

## The pickup, Ridge: published (used as they are)

| | Value | In the game |
|---|---|---|
| Forward gears | 4.413, 2.808, 1.950, 1.511, 1.274, 1.000, 0.793, 0.651 | same |
| Reverse, axle ratio, low range | 3.645, 3.583, 2.57 | same |
| Power | 278 hp at 6,000 rpm | same |
| Torque | 317 lb-ft (430 Nm) from 1,700 rpm | same |
| Wheelbase | 131.9 in | 3.350 m |
| Track | 66.0 in | 1.676 m |
| Length | 213.0 in | 5.41 m |
| Kerb weight | 4,485 to 4,720 lb by trim | 2,109 kg, plus a 75 kg driver |
| Ground clearance | 11.0 in | 28 cm at the skid plates |
| Front suspension | Independent, double wishbone | same: wheels move one by one |
| Rear suspension | Solid axle on coils | same: the axle tilts as one |
| Four-wheel drive | Part-time: 2H, 4H, 4L | same |
| Low range | Only at walking pace | under 8.6 km/h, takes 0.9 s |
| Locker | Rear, electronic, 4L only | same |
| Brake-based traction control | In 4L | same |
| Front anti-roll bar | Can be disconnected | opens by itself in 4L |

Sources for the pickup: Pickup Truck + SUV Talk's specification table for the 2024 model, Toyota's product overview, Toyota's press room, Edmunds.

## The built wagons: factory figures used as they are

| | Atlas (Land Cruiser 300 base) | Mesa (4Runner base) |
|---|---|---|
| Engine | 409 hp at 5,200 rpm, 650 Nm from 2,000 to 3,600 rpm | 270 hp, 377 Nm |
| Forward gears | 4.923, 3.257, 2.349, 1.944, 1.532, 1.193, 1.000, 0.801, 0.661, 0.613 | 3.520, 2.042, 1.400, 1.000, 0.716 |
| Reverse, axle ratio, low range | 4.307, 3.307, 2.618 | 3.224, 3.727, 2.566 |
| Wheelbase | 2.850 m | 2.789 m |
| Kerb weight | 2,520 kg | 4,750 lb (2,155 kg) |
| Four-wheel drive | Full time, centre differential 40:60, lockable | Part-time |
| Lockers | Centre, rear, front | Rear |

## What the build changes

| | Atlas | Mesa | Where it comes from |
|---|---|---|---|
| Tyres | 37x12.50R17, 0.927 m tall, 35 kg each | 40x13.50R17, 1.008 m tall | Tyre makers' tables |
| Axles | Portal boxes: axle centre 98.6 mm higher, 1.22:1 extra gearing, 70 mm wider per side | Live axles, 72 in wide, 9.6 in differentials, 40-spline shafts | Portal kit maker; build log of a real truck |
| Axle ratio | 3.307 x 1.22 = 4.03 | 5.13 | Same |
| Wheelbase | unchanged | 3.048 m, stretched | Build log |
| Weight without driver | 2,830 kg | 2,722 kg: 3,260 lb front, 2,740 lb rear | Portals, tyres and steel added up; the Mesa from a scale ticket of a real build |
| Suspension travel | 25 cm front, 32 cm rear | 38 cm front and rear | Estimated from the length of the shocks |

## Checked against road tests

`npm test` repeats these on dry asphalt. Factory versions first, then what the build costs.

| | 0-60 mph | Quarter mile | 70-0 mph |
|---|---|---|---|
| Pickup, Car and Driver | 7.0 s | 15.3 s at 91 mph | 171 ft |
| **Ridge in the game** | 6.9 s | 15.3 s at 93 mph | 172 ft |
| 4Runner, Car and Driver, two tests | 7.7 and 7.5 s | 16.0 s at 88, 15.9 s at 89 mph | 194 and 183 ft |
| **Mesa, factory version** | 7.9 s | 16.1 s at 88 mph | 183 ft |
| LX 600 (same engine and platform as the Land Cruiser 300), two tests | 6.1 and 6.9 s | 14.5 s at 96 mph | not found (60-0: 136 ft) |
| **Atlas, factory version** | 6.1 s | 14.6 s at 97 mph | 178 ft |
| **Atlas as built** | 6.8 s | 15.3 s at 92 mph | 195 ft |
| **Mesa as built** | 9.8 s | 17.4 s at 80 mph | 201 ft |

Balance is checked too. Standing still, each truck's tyres carry its weight to within 0.3%. The Mesa puts 54.3% on the front axle, the same as the scale ticket. On a tilting table the trucks let go at 47° (Ridge), 42° (Atlas), 39° (Mesa) and 49° (Clay), a few degrees before the angle a rigid block of the same track and height would.

## Estimated (no published figure found)

- **Rear springs of the pickup:** worked out from an owner's measurement (900 lb lowers the rear about 2 in).
- **Other springs, dampers, bump stops:** wagon springs start from aftermarket spring tables; the rest is chosen to give normal ride height, body roll and travel for this kind of truck.
- **Height of the centre of gravity and resistance to turning:** scaled from measured trucks of similar shape.
- **Shape of the torque curve between the published points, turbo lag, weight of axles and wheels.**
- **Tyre grip on clay, mud and rock, and how far a tyre sinks:** set from textbook ranges for earth roads and mud, not measured on a real trail.
- **How much an axle can take before it breaks.** Shaft makers publish a few: a 35-spline shaft failed at 8,300 lb-ft on a test bench, which is the scale used for the Mesa. The rest are set so that crawling is safe and rushing is not. The order of strength is realistic: the front half-shafts are weaker than the rear axle, and weaker still with the wheels turned.

## How the axle gauge works

Each axle has two loads, each divided by what that axle can take: the twist in its shafts (engine torque through the gears) and the blow coming up through the wheels. The higher one is shown. Above 72% it says *Easy*, above 95% *Stop*. Past 100% the axle loses health for as long as it lasts, and at zero it snaps and drives nothing. Axles only wear on the trail, not in the race.
