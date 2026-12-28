# Red Clay Run

Realistic 4x4 driving in the browser: crawl an eleven-obstacle jungle trail with the right gear and healthy axles, or race the clock on 2.4 km of red dirt. Four trucks: a stock pickup, two heavily built wagons and an old-timer. Drawn with Babylon.js, moved by the Jolt physics engine, no build step.

![The Atlas in the boulder field](docs/img/trail.jpg)

## Play it locally
```
npm ci
npm start        # then open http://localhost:8080
```
**Phone:** turn the steering wheel with the left thumb, gas and brake with the right (higher is harder). Buttons for 2H, 4H, 4L, the diff locks, tyre pressure, crawl control and the gears.
**Keyboard:** arrows or WASD, Shift full gas, Space handbrake, 1 2 3 range, L diff locks, T tyre pressure, X crawl control, Q E gears, G automatic or manual, C view, R winch, P pause, M sound.

## Test it
```
npm run check                      # scripts parse, files present, size limit
npm test                           # physics, trucks against road tests, trail and race with an auto-driver (about 7 minutes)
npx playwright install chromium    # once
node tests/ui.mjs phone            # plays the real page; also: desktop
```

## Versions
Saved versions, left as they are: `release/1.0` (the timed race) and `release/2.0` (obstacle trail, second truck, axle gauge). Version 3 is on `main`: new physics and drawing engines, two built wagons, tyre pressure, stepped locks, crawl control, ruts that stay. New work goes to `main` through pull requests.

## More
- [Rules and numbers of the game](docs/SPEC.md)
- [The trucks: published, tested and estimated figures](docs/VEHICLES.md)
- [How the code is laid out, and how the vehicle works](docs/ARCHITECTURE.md)
- [Where the photo scans come from](docs/ASSETS.md)
