# Red Clay Run

A 3D 4x4 race in the browser: one vehicle, seen from behind, against the clock on 2.4 km of winding red dirt road through jungle. Built with Three.js, no build step.

![Rock garden](docs/img/rocks.jpg)

## Play it locally
```
npm ci
npm start        # then open http://localhost:8080
```
**Phone:** steer with the left thumb, gas and brake with the right, tap 4H for low range.
**Keyboard:** arrows or WASD, Space handbrake, L low range with locked diffs, R back to the road, P pause, M sound.

## Test it
```
npm run check                      # scripts parse, files present, size limit
npm test                           # physics and course, including an auto-driver
npx playwright install chromium    # once
node tests/ui.mjs phone            # plays the real page; also: desktop
```

## Versions
`release/1.0` (tag `v1.0`) is the saved first version. Leave it as it is. New work goes to `main` through pull requests.

## More
- [Rules and numbers of the game](docs/SPEC.md)
- [How the code is laid out, and how the vehicle works](docs/ARCHITECTURE.md)
- [Where the photo scans come from](docs/ASSETS.md)
