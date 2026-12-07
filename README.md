# CityBranch

Simulate a city in one sentence. CityBranch is a 2.5D/3D event-departure and rail-disruption simulator set in nine real venue districts (Toronto, Beijing, Shanghai, New York, Tokyo, Paris, London, Hong Kong, Los Angeles). Change one condition and compare the same crowd on a shared timeline.

## Try it

- **[Open CityBranch](https://tangenhao2006.github.io/citybranch/dist/)** on GitHub Pages, or the [London one-click demo](https://tangenhao2006.github.io/citybranch/dist/?demo=london).
- **[Attendee travel helper](https://tangenhao2006.github.io/citybranch/dist/trip.html)**: a phone page for people leaving a stadium (when to leave, which way, how long). Pick a venue with `?venue=toronto|london|newyork|paris|losangeles|hongkong|tokyo|beijing|shanghai`.
- **Live data server**: [citybranch.onrender.com](https://citybranch.onrender.com/) (free tier, may take a minute to wake up).
- **Offline**: download [CityBranch.html](https://github.com/tangenhao2006/citybranch/releases/download/offline/CityBranch.html) or [CityBranch-trip.html](https://github.com/tangenhao2006/citybranch/releases/download/offline/CityBranch-trip.html), rebuilt by CI on every push to `main`.

## What it does

- **A/B/C comparison** – type a change such as “Add two buses to the north gate” or `20 分钟后恢复地铁` and replay both runs on one clock with the same seeded crowd.
- **Scenarios** – concerts, matches, festivals, rush-hour rail closures and tourist attractions, with timed rain and traffic incidents.
- **Shuttle advisor and stress test** – searches bus allocations and checks plans against six demand/weather/service cases.
- **Future events** – real timetables, road restrictions and weather for a chosen date; refreshed every 30 minutes by GitHub Actions.
- **Historical replay** – 2024 hourly rainfall for all nine cities, with batch comparison.
- **Six languages** – English, 简体中文, Français, Español, Русский, العربية.

All crowd figures are illustrative model output, not forecasts or operating advice.

## Run locally

```sh
python3 server.py                  # http://127.0.0.1:8765 with the live data APIs
python3 scripts/build_offline.py   # builds CityBranch.html and CityBranch-trip.html
node --test tests/*.test.cjs       # JavaScript tests
python3 -m pip install pytest PyYAML
python3 -m pytest tests/           # Python tests
```

Browser code lives in `dist/`. Deploy the server on Render with `render.yaml`; optional keys (`GOOGLE_ROUTES_KEY`, `ODPT_KEY`, `IDFM_PRIM_KEY`, `AMAP_KEY`) stay on the server.

## More

The API also supports [deployment on AWS Lambda](docs/aws.md).

Feature details, data sources, API limits and data refresh steps are in **[docs/GUIDE.md](docs/GUIDE.md)**.

## License

Code: [MIT](LICENSE). Bundled data keep their own licences, including © OpenStreetMap contributors ([ODbL](https://opendatacommons.org/licenses/odbl/1-0/)), Open-Meteo / ERA5 and MET Norway ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), and City of Toronto data under the [Open Government Licence – Toronto](https://open.toronto.ca/open-data-license/). See [docs/GUIDE.md](docs/GUIDE.md) for each source. Questions: [GitHub Issues](https://github.com/tangenhao2006/citybranch/issues).
