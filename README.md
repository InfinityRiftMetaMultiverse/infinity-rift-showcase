# Infinity Rift · Engineering showcase

[Open the portfolio](https://portfolio.infinityrift.com/) · [Studio](https://infinityrift.com/) · [Verification guide](docs/verification.md) · [Architecture](docs/architecture.md)

![Rift Run approaching its first relay gate in the browser](docs/game.jpg)

A collection of browser builds by Ethan Paulson and Infinity Rift LLC. This public edition was assembled during the week of December 14, 2026. It contains portfolio recreations and original engineering studies. Private production repositories, customer data, voices, credentials and production infrastructure remain outside the release.

| Project | What to try | Implementation |
| --- | --- | --- |
| [Rift Run](https://portfolio.infinityrift.com/rift.html) | Watch a lap and take control halfway through | [Flight model and renderer](src/rift) · [Engineering notes](docs/webgl.md#rift-run) |
| [Downtown Dubai](https://portfolio.infinityrift.com/residence.html) | Fly to a tower and compare asking rents | [Map scene](src/city.js) · [Lighting and data](docs/webgl.md#downtown-dubai) |
| [Connector Studio](https://portfolio.infinityrift.com/connector.html) | Test a spacing conflict and check your export | [Geometry](src/connector.js) · [Python check](public/code/check_header.py) |
| [Skyline Courier](https://portfolio.infinityrift.com/courier/) | Boost through a canyon | [Flight and camera](src/courier) |
| [Labor Hand](https://portfolio.infinityrift.com/laborhand.html) | Agree on a price and submit a sample rating | [Standalone recreation](public/laborhand.html) |
| [GrantForge](https://grantforge.infinityrift.com/) | Search by program and inspect its notice | [Search adapter](api/search.cjs) · [Interface](public/grants) |
| [CoolFlow Suite](https://portfolio.infinityrift.com/coolflow/) | Test a scheduling conflict | [Dispatch](public/coolflow) · [CoolQuote example math](src/estimate.cjs) |
| [Studio](https://infinityrift.com/) | Move across the infinity sculpture | [WebGL model](src/orbit.js) |

## Run locally

Use Node.js 20 or later and Python 3. Install dependencies, run the offline tests and extract the attributed map before starting the local server.

```sh
npm ci
npm test
python3 -c "import zipfile; zipfile.ZipFile('public/residence.zip').extract('public/dubai.json')"
npm start
```

Open [the local gallery](http://127.0.0.1:8091). The static server binds to loopback. To preview Dubai separately, unpack [the standalone archive](public/residence.zip) and follow its README. It includes a compiled renderer and a map snapshot.

The local GrantForge view uses a labelled education snapshot when the live function is absent. The public website connects to Grants.gov. Full searches may match descriptions. The optional phrase filter checks titles in the first 100 notices in the chosen order and states the number scanned. Try a search for Upward Bound and open the official notice. Labor Hand links to its narrated walkthrough on the portfolio. The browser game and separate uncompiled Unreal Engine source are distinct builds.

### Python workflow tests

The separate Temporal example uses simulated activities. Install its pinned test dependencies in a virtual environment. The first test run downloads the Temporal time-skipping test server.

```sh
cd automations
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
python -m pytest -q
```

The browser tests use the JavaScript price book in [estimate.cjs](src/estimate.cjs). All prices and margin assumptions are illustrative. The [rotatable equipment model](src/air.js) is original procedural geometry.

## Engineering notes

- [Architecture and module boundaries](docs/architecture.md)
- [Testing and manual acceptance scenarios](docs/verification.md)
- [Integrations and public data sources](docs/sources.md)
- [Security and confidentiality](SECURITY.md)
- [Runnable automation examples](automations)
- [Release history](CHANGELOG.md)

The original product repositories remain private. Public source is available for review. Third-party assets and trademarks retain their respective ownership.
