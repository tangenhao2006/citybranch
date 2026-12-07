# CityBranch – detailed guide

The full feature, data-source and maintenance notes. The short overview is in the [README](../README.md).

Simulate a city in one sentence. CityBranch is a 2.5D event departure simulator and rail-disruption simulator set in nine real venue districts. Change a condition and compare the same crowd on one shared timeline.

## Run the demo

**[Open CityBranch](https://tangenhao2006.github.io/citybranch/dist/)** on GitHub Pages. It opens at once: GitHub Actions (`.github/workflows/static-data.yml`, script `scripts/build_static_data.py`) refreshes the schedules, road restrictions and weather for every venue every 30 minutes and publishes them as static files next to the page (`dist/data/windows/<city>/<date>/<start>.json`, local starts 06:00–23:45 every 15 minutes, today plus 9 days). The page reads those first and asks the [Render server](https://citybranch.onrender.com/) only for a time that is not covered or a file more than three hours old; the free server may take about a minute to wake up. The first screen loads only the main simulator; Future events, the other districts' maps and the historical replay load when they are opened (`dist/lazy.js`).

**[Attendee travel helper](https://tangenhao2006.github.io/citybranch/dist/trip.html)** (`dist/trip.html`) is a separate page for people leaving an event at BMO Field: it answers how to get to Union Station, when to leave and how long it takes, on one phone screen. It compares GO, the 509 and 511 streetcars, walking, rideshare and (for people who drove) the car, using the same crowd model and the same published data as Future events, and switches to another way when GO is not running. Attendees can also search any address in the Toronto area and get the whole trip there: the crowd queue at Exhibition GO or the Loop comes from the model, and the rides, transfers and arrival times come from real timetables through [Transitous](https://transitous.org) (open TTC, GO and UP Express data, live where operators publish it). Rideshare and car times come from the Google Routes API with live and expected traffic when the Render server has a key (`GOOGLE_ROUTES_KEY`; the key stays on the server, and `traffic_routes.py` caps calls at 150 a day and 4,500 a month, inside Google's free 5,000 Compute Routes Pro calls, plus caching and a per-visitor limit; set the hard daily quota in Google Cloud too), otherwise from [OSRM](https://project-osrm.org) on OpenStreetMap roads (no live traffic), address search uses [Photon](https://photon.komoot.io), and a link opens the same trip in Google Maps for comparison. These free services are non-commercial and best effort; the page asks them only when a destination is picked, and falls back to the Union Station model if they do not answer. The same page also covers **Wembley Stadium** (`?venue=london`: Tube from Wembley Park on the TfL timetable, Chiltern from Wembley Stadium station and the Bakerloo/Overground from Wembley Central on typical frequencies, the Engineers Way taxi rank, preset destination Baker Street) and **Citi Field** (`?venue=newyork`: the Manhattan-bound 7 at Mets–Willets Point on the MTA timetable, the signed rideshare area, preset destination Grand Central), with a stadium picker in the header. Both read live service alerts in the browser for the event evening: TfL line status (a closure through the stadium's own station turns that way off; work further out of London is left out) and MTA subway alerts for the 7. It also covers four more stadiums (`dist/trip-venues-world.js`): **Stade de France** (`?venue=paris`: Métro 13 at Saint-Denis–Porte de Paris on the IDFM timetable, RER B and D on typical frequencies, preset destination Châtelet), the **LA Memorial Coliseum** (`?venue=losangeles`: E Line at Expo Park/USC on the LA Metro timetable with game-day trains every 6 minutes, the J Line bus, preset destination 7th St/Metro Center), **Kai Tak Stadium** (`?venue=hongkong`: the Tuen Ma Line at Sung Wong Toi on the MTR's published headways, Kai Tak station, the Sung Wong Toi Road taxi area, preset destination Central) and the **Japan National Stadium** (`?venue=tokyo`: the Toei Ōedo Line on its GTFS timetable, JR Sendagaya and the Ginza Line on typical frequencies, preset destination Shinjuku). Their live alerts: Toei train information from ODPT (the Ōedo Line, public), plus JR East (Chūō-Sōbu local) and Tokyo Metro (Ginza Line) through the Render server (`/api/alerts/odpt`, free ODPT developer key in `ODPT_KEY` on Render; without it only the Ōedo Line is read) and Transport Department special traffic news for the roads round Kai Tak, both read in the browser when the evening is close; LA Metro alerts and Île-de-France Mobilités PRIM messages through the Render server (`/api/alerts/lametro`, `/api/alerts/idfm`; PRIM needs a free key in `IDFM_PRIM_KEY` on Render, and without it the page says the Paris alerts could not be read). Google traffic times work for all seven cities under the same shared daily and monthly caps. Two mainland China stadiums (`dist/trip-venues-china.js`) work differently, because Transitous has no mainland timetables and Google has no mainland traffic: the **National Stadium (Bird’s Nest)** (`?venue=beijing`: Line 8 at Olympic Sports Center, Line 8 at Olympic Park and Line 10 at Beitucheng, preset destination Wangfujing) and **Shanghai Stadium** (`?venue=shanghai`: Line 1 at Shanghai Indoor Stadium, Line 4 and Line 11, preset destination People’s Square). Neither metro publishes an open timetable or status feed, so their frequencies and last trains are estimates and the page links to the official sites instead of reading alerts. Routes to any address and driving times with traffic come from AMap (Gaode) through the Render server (`/api/transit`, and `/api/drive` for their pickup places; `amap_routes.py` converts between the page’s WGS-84 and AMap’s GCJ-02). It needs an AMap Web service key in `AMAP_KEY` on Render (capped by `AMAP_DAILY` and `AMAP_MONTHLY`, default 300 and 4,500 calls, plus caching and a per-visitor limit); without it the page uses the crowd model to the preset destination and OSRM for driving. AMap traffic is used only for departures within two hours. Directions links open AMap there. The link can carry `?venue=toronto|london|newyork|paris|losangeles|hongkong|tokyo|beijing|shanghai&date=YYYY-MM-DD&end=HH:MM&crowd=full|half|small&to=LAT,LON&toName=NAME&lang=zh` so organizers can share it, for example as a QR code. The planner page links to it from the header, and it links back.

**Road exit time with traffic in Future events.** Shuttles, ride-hail and cars in Future events all leave by the same modeled road route, from the pickup point to the edge of the district map (about 770 m). The planner asks the Render server for that route's driving time with traffic (`/api/future/drive?city=&date=&start=`, `future_roads.py`), out and back: Google Routes predicted traffic for Toronto, London, New York, Paris, Los Angeles, Hong Kong and Tokyo, AMap for Beijing and Shanghai. The calls share the attendee page's daily and monthly caps and are cached for six hours per city and quarter hour. Google takes dates up to 30 days ahead; a later date is asked for the same weekday and time in the coming week. AMap only gives traffic now, so Beijing and Shanghai use it only when the release starts within two hours. When traffic is used it replaces the "Road exit travel" assumption; Toronto keeps its street model with RoDARS closures and takes the slower of the two. Without an answer the planner keeps its own estimate, and the sources panel says which was used.

For offline use, download [CityBranch.html](https://github.com/tangenhao2006/citybranch/releases/download/offline/CityBranch.html) (or [CityBranch-trip.html](https://github.com/tangenhao2006/citybranch/releases/download/offline/CityBranch-trip.html) for the attendee page), the single-file builds that CI publishes from `main`, or open `dist/index.html` from a local checkout.

For a quick walkthrough, click **One-click demo** or [open the London demo directly](https://tangenhao2006.github.io/citybranch/dist/?demo=london). It loads the two synchronized 3D views and plays the tested Wembley scenario in about 25 seconds. Open **Advanced tools → Historical replay** for the 2024 rainfall data. Open **Scenario settings** beside the A/B inputs for weather and incidents. The strip just above the maps shows live conditions on the shared clock; it labels individual scenarios when their conditions differ.

1. Choose a city, then select **Run scenario** to simulate 600 people leaving a hypothetical evening event while it rains and the nearby rail station is closed.
2. Scrub the timeline and select a shuttle stop. The map highlights walking paths and the shuttle circuit, and the inspector shows assigned passengers, distances, and the queue.
3. Select **Compare scenarios**. Each city uses its own route network. Both branches use the same attendees and start time, and only the specified intervention changes.
4. Try “Add two buses to the north gate” or “Rain stops, switch to 40 seats.” Switching cities preserves the original scenario parameters and resets the comparison.

The original Toronto example adds three shuttles and assigns one of those to East Gate. The Toronto baseline assigns 303 people to the central stop, 107 to East Gate and 190 to North Gate. East Gate clears at 22:25:11 in the original run and 22:22:12 after the change. The final boarding moves from 22:25:11 to 22:23:44 because North Gate becomes the last stop to clear. These figures describe the illustrative model.

## Natural-language comparisons

In B, `Reopen the metro in 20 minutes` and `22:20 重新开站` schedule the same change when A begins at 22:00. You can combine conditions: `给北门加一辆接驳车，20 分钟后恢复地铁，再过 10 分钟下暴雨`. The “another 10 minutes” is relative to reopening, so heavy rain begins at 22:30. B keeps A's crowd and starting time. The strip above the map states the changes actually applied.

A missing time, as in `晚一点恢复地铁`, asks only for that time and keeps the rest of the draft. A request for an unsupported capability such as `地铁每 5 分钟发一班` does not change the simulation. If the same input contains supported changes, you can edit it or explicitly choose to run only those changes. Rules and supported model operations still bound what the browser can interpret; an unrecognized request is not a simulated result. No API key is needed for these comparisons.

Browser acceptance: install Python Playwright, install its Chromium browser, then run `python3 tests/browser_natural_input.py`. You can set `CHROMIUM_PATH` to use an existing compatible Chromium binary.

## Public hosting with online data

Deploy this repository as a [Render Blueprint](https://render.com/docs/infrastructure-as-code) using `render.yaml`. Open the web service URL to run the app with its data APIs on the same origin. The status endpoint is `/api/status`; it also reports the deployed commit and the last status each venue's rail, road and weather sources returned. Both sites deploy only after CI passes: GitHub Pages is published by the `pages` job in `.github/workflows/ci.yml`, and Render waits for the commit's checks (`autoDeployTrigger: checksPass`). Check **Data used** after running a nearby event date to confirm each source's coverage. For the local equivalent, run `python3 server.py` and open [CityBranch on localhost](http://127.0.0.1:8765/).
An hourly GitHub Actions job (`.github/workflows/health.yml`, script `scripts/health_check.py`) checks every venue's live data on Render and opens a `health-check` issue, assigned to the repository owner, when a source fails or Render still runs an old commit 45 minutes after a push (for example because CI failed). It comments when the failures change and closes the issue once everything recovers. Run it by hand from the Actions tab.

## Crowd-flow scenarios

Choose a city and then choose **Scenario type**. The 5-minute histogram shows when people enter the simulation, not when they board. The arrival window is editable (5–90 minutes); A and B share the same seeded people and initial demand schedule. You can also name a scenario in the original prompt or edit the preset's text.

| Preset | Default window | Assumed demand pattern |
| --- | ---: | --- |
| Music festival | 22 min | Several waves from different venue exits |
| Concert | 16 min | A large wave just after the finale followed by a tail |
| Gala / evening show | 35 min | Gradual departures with later waves |
| Sports match | 12 min | A sharp post-match surge |
| Other event | 25 min | More evenly spread departures |
| Rush-hour rail closure | 45 min | A small initial group near the station plus incoming travelers throughout successive five-minute blocks |

The rail closure uses station-area street approaches, not stadium exits. Try **“Reopen the metro after 20 minutes”** in B. Some later arrivals switch to rail once it reopens; riders who already committed to a shuttle stay on that route. The result separates shuttle passengers from rail passengers. The original quick demonstration remains available unchanged.

The patterns are synthetic. They illustrate the difference between abrupt departures and spread-out demand described in the [FHWA planned events handbook](https://ops.fhwa.dot.gov/publications/fhwahop07108/event_char.htm), and the use of shuttle buses during [TTC rail disruptions](https://www.ttc.ca/service-advisories/subway-service). The preset counts and timings are not measured at these venues or suitable for operational planning.

## Rotatable 3D view

Use the **2.5D / 3D** buttons above the map. In 3D, drag to orbit, and pinch or use the scroll wheel to zoom. There are also camera buttons and keyboard controls (arrows, +, and −). In comparison mode the two viewports share one camera and simulation clock. Switching views does not restart a run or change its results.

The offline HTML and the live site both include the 3D renderer without an external library. This is a perspective 3D model of the venue district, not a photorealistic or navigational map. Browsers without WebGL use a software depth-buffer renderer for the same 3D view. If neither is available, the app uses the 2.5D map. Add `view=3d` to the link query to open in 3D by default.

## Rain intensity and timed weather

In **Scenario settings**, drag **Starting rain** anywhere between 0% (dry) and 100% (heavy rain). No preset stops are required. The slider overrides the starting intensity in both runs, while any scheduled changes still happen at their planned times. **Use text weather** restores the starting intensity from the instructions.

Enter **“In 30 minutes, heavy rain for 10 minutes, then light rain”** in either the original scenario or the comparison box. To change only the timed weather in B, enter a weather command in **Scenario settings → Timed weather** and select **Apply to B**. Times are elapsed since the simulation started, not wall-clock reminders. The timeline shows heavy rain from +30:00 through +39:59 and light rain from +40:00 onward. Use the scrubber to jump straight to a transition. The timeline continues after boarding if needed to show scheduled weather; it is still capped at two simulated hours.

Rain continuously slows walking and shuttle travel in this model. Walks and bus trips that cross a transition use both speeds for the appropriate parts of their journeys. Rain is an illustrative input, not a forecast.

## Incidents, congestion replay and sharing

- In either scenario, try **“In 10 minutes, a crash near East Gate for 15 minutes.”** Or use **Scenario settings → Traffic incidents** to apply a crash, road closure or venue-exit closure to B, preserving its other changes. The nearby road segment is shown before applying; the duration can be finite or last through the two-hour simulation. Chinese and English text are supported; the form is available in all six UI languages.
- A crash or road closure blocks one modeled shuttle link, not the entire district. A bus already on the link finishes that segment. A bus reaching the closed link detours if it arrives sooner than waiting; if no detour is available, it waits. Pedestrian paths remain open in these two road scenarios. For an event-exit closure, people who have not departed from that exit use another modeled exit through an approximate connecting path. The red marker shows the active closure, and a teal dashed line shows an active shuttle detour.
- **Congestion replay** jumps to the first occurrence of each run’s highest combined shuttle queue. It shows active runs at that same moment, including the busiest stop, the next shuttle and the last boarding stop when the run completed.
- **Share this run** copies a link with the city, view and validated scenario parameters. Recipients reproduce the same seeded setup. The link does not include draft instructions or history, and it does not upload the settings to a database.

This is an illustrative link-closure model, not a forecast of real traffic or emergency operations. [FHWA’s incident clearance guidance](https://ops.fhwa.dot.gov/publications/fhwahop08057/60.htm) describes clearance times, temporary closures, and detour options; CityBranch simplifies those into one blocked link and does not model emergency response or general road congestion.

## Shuttle advisor

Enter **“With up to two extra buses, how should I allocate them to finish boarding fastest?”** in **B**, or use the advisor’s example button. It evaluates every way to allocate zero through the requested number of added shuttles to the three stops (up to six added buses, with the existing 30-bus fleet cap). Weather, rail, demand, routes, and the seeded crowd are taken from A. It never moves an existing bus.

The ranking prioritizes serving all riders, then the requested objective: earliest final shuttle boarding (default), lowest total peak queue, or shortest maximum individual shuttle queue wait. Ties favor fewer added vehicles. If no plan can serve everyone, it ranks fewer people left waiting first. The best result is loaded into B; select an alternative to compare it on the same timeline. The browser parses the request and calls the deterministic simulator directly, with no API or external service required.

You can write constraints in English or Simplified Chinese. For example, **“Add up to two buses, no buses to the east gate, minimize the peak queue.”** The advisor displays the parsed objective and limits, filters allocations against per-stop minimums or maximums, and checks any peak-queue caps in the simulator. When no plan meets the limits, it explains the conflict or shows the lowest observed peak rather than presenting an infeasible plan as recommended.

In the Wembley demo, adding both buses at North Gate reduces final boarding from 22:48:07 to 22:26:35. The advisor evaluates all ten allocations within the two-bus budget to arrive at that outcome. These are modeled results, not operating recommendations.

### Dispatch stress test

Choose any of the nine cities and a scenario type. Ask the **Shuttle advisor** for candidate plans, select two in **Dispatch stress test**, then choose **Run six cases**. The eight selectable settings include the standard scenario, five event departure presets, rush-hour rail closure and tourist attraction. Each city has a modeled visitor district using its own transport network. Toronto keeps its separate waterfront attraction.

The reference case uses the current scenario inputs. Five variations add 20% demand, start with heavy rain, apply service pressure, combine demand and rain, and combine all three. Demand is capped at the simulator's 2,500-person limit and the actual count is shown. Heavy rain takes effect at the start and later scheduled weather changes retain their original timing and intensity. Service pressure delays planned rail availability by ten minutes when rail can open. If rail is already closed for the full run, the case instead reduces seats per shuttle by 20%, rounded down to the model minimum of five seats. If the original setting already reaches a limit, some cases can produce identical inputs or results.

A and B use the same seeded crowd in each case and differ only in fleet allocation. Fewer unboarded shuttle passengers wins first. If both plans finish shuttle service, the earlier final boarding wins. The worst boarding delay is computed only for cases where both plans have comparable boarding completion times. Running the table comparison preserves the maps and playback position.

The [guided Wembley demo](https://tangenhao2006.github.io/citybranch/dist/?demo=london) keeps its six scripted cases and the 35-minute match departure. The default two-bus example still yields five wins for A and one for B. Ordinary Wembley scenarios use the same current-input workflow as the other cities.

## Geography and assumptions

Each map is a hand-built, approximate metric graph inspired by the venue district below. The renderer and simulation share the same graph: shorter walks affect stop selection, and each shuttle circuit's length affects return time.

| City | Venue district | Rail alternative |
| --- | --- | --- |
| Toronto | [Exhibition Place](https://www.explace.on.ca/visiting-us/ground-maps/) | Exhibition GO |
| Beijing | [National Stadium (Bird’s Nest)](https://english.beijing.gov.cn/specials/beijinglifeonthesubway/landmarksalongthesubwaylines/line8/202206/t20220624_2750396.html) | Olympic Sports Center |
| Shanghai | [Shanghai Stadium / Xujiahui Sports Park](https://english.shanghai.gov.cn/en-SportsEvents/20261125/979927a76d514cf0a2c0866aa8f8bf2d.html) | Shanghai Indoor Stadium Station |
| New York | [Citi Field](https://www.mlb.com/mets/ballpark/transportation/public) | Mets–Willets Point |
| Tokyo | [Japan National Stadium](https://www.jpnsport.go.jp/corp_english/about/access.html) | Kokuritsu-Kyogijo |
| Paris | [Stade de France, Saint-Denis](https://www.stadefrance.com/en/practical-information/how-to-get-there) | Saint-Denis – Porte de Paris |
| London | [Wembley Stadium](https://www.wembleystadium.com/plan-your-visit/getting-to-wembley) | Wembley Park |
| Hong Kong | [Kai Tak Stadium](https://kaitaksportspark.com.hk/getting-here) | Sung Wong Toi |
| Los Angeles | [BMO Stadium / Exposition Park](https://www.metro.net/destinations/bmo-stadium/) | Expo Park / USC |

Shuttle stops, event exits, service loops and closures are fictional. Plotted locations and distances are approximate, not official directions. The model uses no live traffic, schedules or observed crowd counts. The 2.5D display models one venue district per city, not a citywide forecast.

## How it works

- **Parsing.** Locale-specific rules normalize common phrases into a shared command grammar. Supported inputs include attendance, departure time, rain, rail availability, fleet size and shuttle capacity. Interventions can add, remove or reassign shuttles.
- **Walking.** Attendees enter from modeled event exits, while commuters enter from the station area. The simulator finds shortest paths through the pedestrian graph and weights pickup choice toward shorter routes. Distance, walking speed, weather and individual variation determine arrival time. The same seed keeps attendee choices consistent between runs. Opening the modeled rail station diverts a seeded share of new arrivals to rail.
- **Shuttles.** Each pickup has a modeled circuit. Circuit length and driving speed determine travel time. A turnaround allowance is added between trips. Vehicles take riders in arrival order up to their seating capacity.
- **Comparison.** Native Canvas animates both runs. The shared timeline supports playback, pause, speed changes and scrubbing. The app reports the final shuttle boarding time, first stop to clear, peak combined queue and total shuttle passengers. Runs are capped at two simulated hours.

## Languages

The app supports Arabic, Simplified Chinese, English, French, Russian and Spanish. English is the default. Arabic uses a right-to-left layout. Switching languages preserves the active simulation and timeline.

## Build and test

```sh
node --test tests/*.test.cjs
python3 -m pytest tests/
python3 scripts/build_offline.py   # writes CityBranch.html and CityBranch-trip.html (not committed)
```

Edit the browser source in `dist/`. `CityBranch.html` is a build output and is not kept in the repository: the CI workflow (`.github/workflows/ci.yml`) runs both test suites on every push and pull request, and on each push to `main` rebuilds the file and uploads it to the [`offline` release](https://github.com/tangenhao2006/citybranch/releases/tag/offline). To link directly to a city, add a query such as `?city=tokyo` to the live demo URL.

### A third timeline and a tourist attraction

- **Create C from A or B.** Enter a supported timed shuttle command, select **Preview command**, check its source, dispatch time, and destination, then select **Create C**. For example: “From B, add two shuttles after the rain stops” / “从 B 出发，雨停后加两辆接驳车”. **Try the rain-stop example** prepares timed rain in B when needed. It preserves the other B settings.
- The branch parser handles all six interface languages. Try “From A, add 2 shuttles to the east gate after 10 minutes”; minutes are relative to the start of the scenario. No stop means the central hub. “After the rain stops” requires a scheduled transition from wet to dry. A preview never applies extra unrecognized instructions. New shuttles begin their circuits at the scheduled time; they do not board anyone retroactively.
- A, B, and C play on one clock and support congestion replay and share links. Changing an upstream scenario or starting rain clears C so you can preview again against the updated settings.
- Pick **Tourist attraction** under **Scenario type**, or [open the attraction demo](https://tangenhao2006.github.io/citybranch/dist/?demo=attraction). In Toronto it uses a fictional waterfront district. Other cities use a modeled visitor district with their local shuttle and walking network. Visitors arrive gradually, enter through a rate-limited line, spend different amounts of time inside, and leave naturally or in a closing wave. The arrival graph and live counters distinguish arrivals, admission queues, visitors inside, departures, and people turned away. The default scenario models a 38-minute arrival window and closing one hour after opening. These figures are synthetic, not measured attendance or real opening hours.

## Future-event dispersal

Open **Future events** and pick one of the nine modeled venue cities. The A/B/C comparison, mixed transport modes and shared playback controls work across all cities. Use a local date and time. In the eight cities outside Toronto, the default weather scenarios compare the median and wetter 2024 ERA5 rainfall patterns for the selected month and local hours. The optional hourly forecast tries [Open-Meteo](https://open-meteo.com/en/docs), then [MET Norway Locationforecast](https://api.met.no/weatherapi/locationforecast/2.0/documentation) for the complete four-hour window. Locationforecast data are supplied by MET Norway under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and converted to scenario conditions. Toronto retains the ECCC and municipal sources described below. If a plan requests missing weather data, the comparison proceeds with same-season rainfall or an explicitly labeled dry scenario when history is also missing. The source panel shows what was used.

| Venue city | Station data used by the simulator |
| --- | --- |
| New York · Citi Field | [MTA static GTFS](https://api.mta.info/) at Mets–Willets Point |
| Los Angeles · BMO Stadium | [LA Metro static GTFS](https://github.com/LACMTA/gtfs) at Expo Park / USC. The feed can legitimately return no rail departures during [station closures](https://cloud.sfmc.metro.net/Friday_Email). Replacement bus seats are not included in the rail estimate. |
| Paris · Stade de France | [Île-de-France Mobilités GTFS](https://transport.data.gouv.fr/datasets/reseau-urbain-et-interurbain-dile-de-france-mobilites) at Saint-Denis – Porte de Paris. A station extract is prepared during the Render build and refreshed in the background after 24 hours when next requested. |
| Tokyo · Japan National Stadium | [Toei timetable](https://www.kotsu.metro.tokyo.jp/subway/stations/kokuritsu-kyogijo.html) via ODPT public GTFS at Kokuritsu-Kyōgijō |
| London · Wembley Stadium | [TfL](https://api.tfl.gov.uk/) regular weekly Jubilee and Metropolitan timetables at Wembley Park. Nearby TfL road reports provide context |
| Hong Kong · Kai Tak Stadium | [MTR service hours and published headways](https://www.mtr.com.hk/en/customer/services/train_service_index.html) approximate departures at Sung Wong Toi, with [live arrivals](https://data.gov.hk/en-data/dataset/mtr-data2-nexttrain-data) where available |
| Beijing · National Stadium | [Olympic Sports Center operator reference](https://www.bjsubway.com/station/xltcx/line8/2013-12-27/371.html?sk=1). The editable scenario starts with an assumed 10-minute interval and an assumed 23:00 last departure. |
| Shanghai · Shanghai Stadium | [Shanghai Metro operator reference](https://service.shmetro.com/). The editable scenario starts with an assumed 10-minute interval and an assumed 23:00 last departure. |

**Other nearby stations.** Outside Toronto, the other-transit share no longer leaves at once: those riders split between the venue's other stations, the same ones the attendee page uses (`dist/future-stations.js` reads `dist/trip-venues*.js`), for example Wembley Stadium (Chiltern) and Wembley Central (Bakerloo/Overground) at Wembley, RER B and D at the Stade de France, JR Sendagaya and Gaiemmae at the National Stadium, and the LIRR at Citi Field. Each station has its walk from the venue, a train every few minutes, people per train and a last train (typical event-evening values, not timetables), and riders queue for those trains. The sources list each station and, after a run, how many boarded there and its longest line; the map marks the ones inside the extract, and the result names them when they are the last to clear. Turning off **Other nearby stations running** (or setting a plan's override to off) sends those riders to shuttles. **Fill in this venue's typical evening** copies the attendee page's crowd, mode split and people per main-station train into the form. Toronto keeps its own TTC model.

**Planned works on the event day.** Each comparison also reads the operators' published closures for the four-hour event window (`dist/future-works.js`, using the attendee page's readers in `dist/trip-alerts.js`): [TfL line status](https://api.tfl.gov.uk/) for the Jubilee and Metropolitan lines at Wembley Park (by date range, so weekend engineering work shows weeks ahead), MTA subway alerts for the 7 at Mets–Willets Point (planned service changes carry their future dates), LA Metro alerts for the E Line at Expo Park/USC and, once `IDFM_PRIM_KEY` is set on Render, Île-de-France Mobilités messages for Métro 13 at Saint-Denis – Porte de Paris (the last two through the Render server). A closure that covers the station on every modeled line takes the station out of A, B and C (rail riders are counted on shuttles, as for a timetable with no trains); a closure of one of Wembley Park's two lines drops only that line's trains; other works and delays are shown as a warning. The operator's own text appears under the result, in the report, and with the rail sources. Tokyo and Hong Kong publish only current status and Beijing and Shanghai nothing, so there the page asks the organizer to check the operator; Toronto keeps its GO check (no trains at Exhibition in the timetable). Absence from a feed does not guarantee service, and operators add works over time, so compare again closer to the day.

The event clock uses scheduled departures only within the feed's published dates, and identifies weekly timetables and headway scenarios when exact date-specific departures are unavailable. An optional **fallback train interval** creates an explicitly assumed schedule when no timetable is available. With the interval set to zero, unserved rail passengers remain in the modeled area. Outside Toronto, road exit travel times and train spare capacity remain scenario assumptions. Toronto and New York automatically estimate ride-hail waits and rates. Other cities expose local ride-hail inputs as assumptions. The local Python server is required for online weather, rail data and road reports.

New York ride-hail estimates use [NYC TLC high-volume trip data](https://data.cityofnewyork.us/d/nt46-nv3c) for pickup Zone 93 in June and July 2025 and compare date-and-time matched reference windows with [Citi Field home games](https://www.mlb.com/mets/schedule/2025-06). Game egress is approximated as three hours after the scheduled start. The historical sample is from summer and the modeled rates use zone-level changes in completed trips. Regenerate the bundled NYC snapshot with `python3 scripts/build_nyc_ride_history.py`.

After a comparison runs, the **Attendee travel page** box gives a link and QR code to the [attendee travel helper](https://tangenhao2006.github.io/citybranch/dist/trip.html) for the same venue, date, dispersal time, crowd size and language (`trip.html?venue=&date=&end=&people=&lang=`). The printed report includes the same QR code for signs or tickets. The offline file links to the GitHub Pages copy. In Los Angeles the attendee page starts from the Memorial Coliseum, next to BMO Stadium in Exposition Park, on the same Expo Park / USC station. The QR code is drawn with [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) by Kazuhiko Arase (MIT, `dist/qrcode.js`).

### Second venues

Each city has a second venue, in both Future events (the city list groups each city's two venues) and the attendee page (`?venue=<city>-<name>`; data in `dist/trip-venues-more.js`):

| City | Second venue | Main station (planner) | Other stations | Attendee page destination |
| --- | --- | --- | --- | --- |
| Toronto | Scotiabank Arena (`toronto-scotiabank`) | Union, Line 1 | King, Line 1 | Bloor–Yonge |
| London | The O2 (`london-o2`) | North Greenwich, Jubilee | Uber Boat from North Greenwich Pier | London Bridge |
| New York | Yankee Stadium (`newyork-yankee`) | 161 St, 4 | 161 St, B/D; Metro-North at Yankees–E 153 St | Grand Central |
| Paris | Parc des Princes (`paris-princes`) | Porte de Saint-Cloud, Métro 9 | Michel-Ange–Molitor (9, 10); Boulogne–Jean Jaurès (10) | Châtelet |
| Los Angeles | Crypto.com Arena (`losangeles-arena`) | Pico, A Line | 7th St/Metro Center, B/D | Union Station |
| Hong Kong | Hong Kong Coliseum (`hongkong-coliseum`) | Hung Hom, East Rail | Tsim Sha Tsui, Tsuen Wan Line | Central |
| Tokyo | Tokyo Dome (`tokyo-dome`) | JR Suidobashi | Korakuen (Marunouchi); Suidobashi (Toei Mita) | Tokyo Station |
| Beijing | Wukesong Arena (`beijing-wukesong`) | Wukesong, Line 1 | Wanshoulu, Line 1 | Wangfujing |
| Shanghai | Mercedes-Benz Arena (`shanghai-mbarena`) | China Art Museum, Line 8 | Expo Avenue, Line 13 | People's Square |

They share their city's data window for the weather and same-season rainfall, but not its timetable (that is the first venue's station): their trains run on the frequency and last train in the form (the attendee page's typical values, marked as estimates), and planned works are checked only for the first venue's station. Live alerts on the attendee page use the same readers as the first venues (TfL, MTA, LA Metro, IDFM, ODPT, Hong Kong Transport Department; none for Toronto, Beijing and Shanghai). Traffic places for Google and AMap are in `traffic_routes.py` and `amap_routes.py`; the planner's exit routes are in `future_roads.py` (`SECOND`). Their street maps (attendee page `dist/trip-map-<venue>.js`, planner `dist/future-map-more.js`) come from the "Venue street maps" workflow, which also downloads the planner extracts from the OpenStreetMap Map API (`scripts/fetch_future_extracts.py`, then `build_future_maps.py --more`) and logs the stations OpenStreetMap has round each venue (`scripts/check_venue_stations.py`). Crowd sizes, travel splits and frequencies are estimates; none of these venues publishes a split.

### Venue maps

Toronto uses Toronto Centreline. The eight other future-event maps ship with local OpenStreetMap extracts, including roads, paths, tracks and mapped footprints around the venue. The green line shows a modeled pickup and outbound shuttle path derived from connected roads and mapped one-way directions. The path is a fixed, illustrative overlay outside Toronto. It omits turn restrictions, live closures and event traffic. The same map and route are drawn during A/B/C playback, including in the offline HTML. **View venue in Google Maps** opens the selected venue in a separate app or tab via [Google Maps URLs](https://developers.google.com/maps/documentation/urls/get-started).

The bundled [map extracts](../dist/future-map-data.js) credit [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) and are available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). For a refresh, download the following small bounding boxes from the [OpenStreetMap Map API](https://wiki.openstreetmap.org/wiki/API_v0.6#Retrieving_map_data_by_bounding_box). Save each response as `<name>.osm`. The coordinates run west, south, east, north.

| File name | Bounding box |
| --- | --- |
| `beijing` | `116.372,39.978,116.410,40.000` |
| `shanghai` | `121.416,31.171,121.453,31.194` |
| `newyork` | `-73.860,40.746,-73.831,40.766` |
| `tokyo` | `139.702,35.672,139.725,35.685` |
| `paris` | `2.345,48.919,2.374,48.935` |
| `london` | `-0.300,51.547,-0.259,51.572` |
| `hongkong-west` | `114.181,22.317,114.191,22.332` |
| `hongkong-east` | `114.190,22.317,114.201,22.332` |
| `losangeles` | `-118.297,34.008,-118.273,34.023` |

Run `python3 scripts/build_future_maps.py --raw-dir /path/to/extracts --collected YYYY-MM-DD` and `python3 scripts/build_offline.py` to refresh the web and offline assets.

### Toronto reference scenario

Run `python3 server.py` and open [the local CityBranch app](http://127.0.0.1:8765/). Choose **Future events**, then **Toronto**. Enter an event description, including an ISO date or 24-hour time if known, or choose a date from the [Exhibition Place calendar](https://www.explace.on.ca/upcoming-events/). The calendar fills the date only. Use an organizer's dispersal time, attendance, gate split, fleet, and capacity when available. Numeric fields accept values such as `2000` and `1800–2200`. The comparison combines endpoints into two sensitivity cases. A, B, and C use the same source snapshot and passenger assignments for each case. B and C can change the shuttle fleet, weather, TTC availability, and the percentage of GO passengers assigned to shuttles.

- [Metrolinx GTFS](https://www.gotransit.com/en/partner-with-us/software-developers) provides planned train departures with boarding at Exhibition GO by local service date and direction. The model keeps TTC service independent of those GO departures and asks for assumed remaining GO places per train. Coverage can end in the middle of a modeled night.
- [Toronto RoDARS](https://open.toronto.ca/dataset/road-restrictions/) provides published planned and unplanned restrictions overlapping the four-hour window. The route treats an overlapping full closure conservatively as closed for the window and applies a modeled penalty to other matching restrictions. Feed absence does not confirm that a future road will be open.
- The local [Toronto Centreline](https://open.toronto.ca/dataset/toronto-centreline-tcl/) snapshot contains official road geometry and one-way coding. The route uses matched [midblock](https://open.toronto.ca/dataset/traffic-volumes-midblock-vehicle-speed-volume-and-classification-counts/) speed and volume where measured. Nearby [intersection counts](https://open.toronto.ca/dataset/traffic-volumes-at-intersections-for-all-modes/) inform the modeled background crossing delay. These historical samples cannot estimate the audience distribution at gates. The shuttle pickup and egress destinations are modeling assumptions. Contains information licensed under the Open Government Licence – Toronto.
- [Environment and Climate Change Canada](https://api.weather.gc.ca/collections/citypageweather-realtime) supplies the official hourly weather conditions. When all four hours are covered, the forecast option uses the most disruptive condition as a conservative input. For farther dates use dry, light rain, heavy rain, or the snow scenario, then compare again when the forecast is available.
- [Toronto PTC trip data](https://open.toronto.ca/dataset/private-transportation-companies-summary-and-trip-data/) provides Ward 10 hourly completed-trip counts and trip-weighted average waits. The model compares approximately four hours after each of [six Toronto World Cup matches](https://www.toronto.ca/news/torontos-fifa-world-cup-2026-final-match-schedule-is-now-available/) with the same weekday and hour outside the tournament, within eight weeks. The median and lower quartile of the six match windows' net hourly trip increases set the two pickup-rate proxies. Waits use seasonally matched weekday and hour samples, adjusted by observed match-day changes. The data includes trips unrelated to the stadium, so the rates are approximate venue-service scenarios. Mode shares and vehicle occupancy remain editable assumptions.
- Clearance counts people at GO departure, modeled TTC boarding, arrival at a district exit on foot, or road vehicles clearing the district boundary. Shuttles, private cars and ride-hail vehicles share a modeled road exit. A four-hour run can report remaining attendees without a complete clearance time. Actual GO capacity, TTC service and platform crowding remain outside the historical ride-hail calibration.

The static site and single-file build can compare estimates using bundled City data. Current GO, closures, hourly forecast, and the event picker require the Python server and internet access. No API key is needed for these public sources. Refresh the street snapshot with `python3 scripts/build_toronto_streets.py`, the ride-hail history with `python3 scripts/build_toronto_ride_history.py`, and the single file with `python3 scripts/build_offline.py`.

[Google Routes](https://developers.google.com/maps/documentation/routes/traffic-model) could provide a keyed, optional point-to-point driving ETA for a future departure. Evaluate it as a separate, attributed reference outside the CityBranch map. Review the [Routes API display and storage terms](https://developers.google.com/maps/documentation/routes/policies) before adding it to the product. The CityBranch prediction currently uses municipal geometry and historical measurements.

## Historical replay and batch dispatch (all nine cities)

Open [Historical replay](https://tangenhao2006.github.io/citybranch/dist/?demo=history) or select **Advanced tools → Historical replay** above the standard model. Choose a city, local date and local start time, then load A/B. The same seeded crowd, modeled transit setting and weather feed both branches; B differs by your extra shuttles and selected stop. The weather inputs are included in the normal share link, but source metadata and locally imported files are not. Batch mode repeats that comparison at the same local time over all available dates, optionally keeping only windows that touch an hourly bin with measurable rain. It reports comparative wins/ties/losses, incomplete runs and median/worst paired clearance savings. Positive clearance savings favor B. Dates with zero shuttle riders in both branches do not produce a clearance time.

- **Weather:** Bundled 2024 hourly liquid rain for Toronto, Beijing, Shanghai, New York, Tokyo, Paris, London, Hong Kong, and Los Angeles. These are [Open-Meteo Historical Weather API](https://open-meteo.com/en/docs/historical-weather-api) estimates from [ECMWF ERA5](https://www.ecmwf.int/en/forecasts/datasets/reanalysis-datasets/era5), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The grid cell is near each modeled venue, not a stadium sensor. The pipeline maps each preceding-hour total into its local hour-start bin; 23- and 25-hour dates are omitted instead of merging or inventing hours. A replay touching missing data is skipped. The equation `min(1, mm / 10)` is the simulation’s rain-intensity mapping, not an observed effect on traffic.
- **Rail context:** [City of Toronto / TTC Subway Delay Data](https://open.toronto.ca/dataset/ttc-subway-delay-data/) is bundled for three selected 2024 dates under the [Open Government Licence – Toronto](https://open.toronto.ca/open-data-license/). The Toronto July 15 preset at 16:00 displays five nearby-in-time TTC records, not necessarily nearby in geography. They do not prove a closure of the modeled Exhibition GO station or a weather-related cause. The other cities have no bundled station-level rail archive. Import a local CSV for any supported city to annotate a window; the browser does not upload that file. Use columns `city,date,time,station,duration,source,description` (city ID, local ISO date, local time, station, reported minutes, HTTPS source URL, optional description). Missing rows do not mean no incidents; records do not automatically close a modeled station.
- **Reproduce:** `python3 scripts/build_weather.py` refreshes the fixed weather data; `python3 scripts/build_transit.py` regenerates the selected TTC rows. The shipped data bundle includes request URLs and source-array checksums. Rebuild the independent offline file with `python3 scripts/build_offline.py`.

## License

The code is released under the [MIT License](../LICENSE). Bundled data keep their own licences, listed above. Questions and problems: [GitHub Issues](https://github.com/tangenhao2006/citybranch/issues).
