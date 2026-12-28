# The trucks: which numbers are real

Two trucks, both described in `web/vehicles.js`.

- **Ridge 2.4T** uses the published and tested figures of a 2024+ Toyota Tacoma double cab with the 5-foot bed, 2.4 turbo and 8-speed automatic, in TRD Off-Road trim. The body is our own drawing at the same size. The game carries no Toyota name, logo or body copy, because this repository does not use car brands.
- **Clay Classic** is the truck of version 1, unchanged. It is invented, so there is nothing to compare it with.

## Published (used as they are)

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

Sources: Pickup Truck + SUV Talk's specification table for the 2024 model, Toyota's product overview, Toyota's press room, Edmunds.

## Checked against a road test

`npm test` repeats the test on dry asphalt.

| | Car and Driver measured | The game |
|---|---|---|
| 0-60 mph | 7.0 s | 7.2 s |
| Quarter mile | 15.3 s at 91 mph | 15.5 s at 91 mph |
| 70-0 mph | 171 ft | 184 ft |

## Estimated (no published figure found)

- **Rear springs:** worked out from an owner's measurement (900 lb lowers the rear about 2 in).
- **Front springs, dampers, bump stops:** chosen to give normal ride height, body roll and travel for this kind of truck.
- **Height of the centre of gravity and resistance to turning:** scaled from measured trucks of similar shape.
- **Shape of the torque curve between the published points, turbo lag, weight of axles and wheels.**
- **How much an axle can take before it breaks.** Nobody publishes this. The limits are set so that crawling is safe and rushing is not. The order of strength is realistic: the front half-shafts are weaker than the rear axle, and weaker still with the wheels turned.

## How the axle gauge works

Each axle has two loads, each divided by what that axle can take: the twist in its shafts (engine torque through the gears) and the blow coming up through the wheels. The higher one is shown. Above 72% it says *Easy*, above 95% *Stop*. Past 100% the axle loses health for as long as it lasts, and at zero it snaps and drives nothing. Axles only wear on the trail, not in the race.
