# Inside the two WebGL builds

Use Node.js 20 or later, Python 3 and a browser with WebGL 2. Run these commands from the repository root. The Python command extracts the map snapshot from the included source archive.

```sh
npm ci
npm test
python3 -c "import zipfile; zipfile.ZipFile('public/residence.zip').extract('public/dubai.json')"
npm start
```

The local server binds to 127.0.0.1. The build uses [esbuild entry points](../build.mjs) and shared JavaScript chunks. Keep the generated `public/shared` directory with the built pages when serving a copy. The hosted builds can package the same modules differently.

## Downtown Dubai

[Open Rental Atlas](https://dubai.infinityrift.com/) · [Local preview](http://127.0.0.1:8091/residence.html) · [Standalone source](../public/residence.zip)

![The Downtown Dubai scene at sunset with the lake and Burj Khalifa](city.jpg)

Start at Burj Khalifa and switch between **Day**, **Sunset** and **Night**. Drag to orbit over the lake. Select **Address Downtown** and compare its asking rent with the first property. **Fly through** connects the three viewpoints. Press **Stop flight** during a flight, then choose another tower. Orbiting, scrolling away or switching tabs also stops a running tour.

| Module | Responsibility |
| --- | --- |
| [Scene and controls](../src/city.js) | Triangulates building footprints and roofs, batches surfaces, places routes and projects tower labels into screen space. The selected tower has priority when labels overlap. |
| [Materials and lighting](../src/atmosphere.js) | Renders a directional depth map when daylight changes. A second camera reflects the skyline across the lake plane. The water shader perturbs the projected lookup to simulate ripples. |
| [Listing comparison](../public/residence.html) | Presents the three properties and original source links in HTML. The comparison remains accessible without WebGL or the local map file. |

A static camera reuses the reflection texture. The map pauses rendering outside the viewport. The viewer accounts for reduced motion when switching properties and animating the scene.

### Data and limits

The [map file](https://portfolio.infinityrift.com/dubai.json) contains building outlines, road segments, water and park polygons in local metres. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), via [OpenFreeMap](https://openfreemap.org/) and [OpenMapTiles](https://openmaptiles.org/), under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). Retain attribution and the data link when sharing a build.

Heights and tower markers are approximate. Facades, lighting, landscaping and traffic are illustrative. A camera angle does not represent an apartment view. Asking rents are a December 17, 2026 snapshot. Check the original notices for availability and price changes.

## Rift Run

[Play Orbital Relay](https://riftrun.infinityrift.com/) · [Local preview](http://127.0.0.1:8091/rift.html) · [Offline browser edition](https://portfolio.infinityrift.com/Rift-Run-Flight.zip)

![The interceptor approaching a relay gate above the planet](game.jpg)

Select **Watch flight** to follow an unscored lap. Choose **Take control** to practice without affecting the personal best. In a scored run, steer with the arrow keys, WASD or a drag gesture. Hold Space or **Boost** on a straight section. Three misses end the run.

| Module | Responsibility |
| --- | --- |
| [Flight loop](../src/rift/flight.js) | Coordinates rendering, input, audio, gate guidance and pause. It reduces pixel density after sustained slow frames and pauses play when focus is lost. |
| [Course](../src/rift/course.js) and [layout](../src/rift/layout.js) | Place the gates and surrounding orbital structures. The pilot sees the next target as an on-screen marker. |
| [Craft](../src/rift/model.js) | Combines lofted fuselage sections, wings, armor and engine assemblies. Geometry is grouped by material. |
| [Orbit](../src/rift/orbit.js) | Renders the planet, atmosphere, stars and clouds to a reusable texture. The near scene moves independently to provide parallax. |
| [Integrator](../src/rift/engine.js) | Applies steering, acceleration, boost and gate tests. The flight loop advances in steps of at most 1/120 second. |

Scored personal bests use local browser storage when available. Sound is opt-in. The [Classic fallback](../public/arcade.html) uses Canvas 2D. The [UE5 archive](../public/RiftRun.zip) contains separate, uncompiled C++ source for the classic concept. The playable 3D flight shown above runs in the browser using Three.js.

## Review checklist

1. Run `node src/flight.test.mjs` to check the idle, guided, touch, keyboard and boost paths. Idle flight should expend all shields. Each controller in the remaining simulations should clear all eight gates.
2. Test a desktop and portrait phone viewport. Launch a manual flight, pause, restart and resume. Finish a guided lap and verify that its score remains unranked.
3. In Dubai, check the annual rent and original link after each tower selection. Toggle pins, reset the camera and change lighting. Check the water during an orbit.
4. Test the map fallback by opening the local viewer before extracting the map file. Verify all three original property links remain reachable from the comparison section.
