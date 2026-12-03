# CityBranch

Simulate a city in one sentence. CityBranch is a 2.5D event departure simulator set at Exhibition Place in Toronto. Change a condition and compare the same crowd on one shared timeline.

## Run the demo

Download [CityBranch.html](CityBranch.html) using GitHub's **Download raw file** button and open it in a browser. You can also open `dist/index.html` from a local checkout. Both work offline without dependencies or an API key.

1. Select **Run scenario** to simulate 600 people leaving a hypothetical music festival at 10 p.m. in the rain with Exhibition GO closed.
2. Scrub the timeline and select **East Gate** near Princes’ Gates. The map highlights the pedestrian routes and shuttle circuit. The inspector shows the assigned crowd, walking distances, current queue and next shuttle.
3. Select **Compare scenarios** to add three shuttles and send one of them to East Gate. Both branches use the same attendees and start at 22:00.
4. Try another intervention, such as “Reopen Exhibition GO,” “Add two buses to the north gate,” or “Rain stops, switch to 40 seats.”

The default runs assign 303 people to the central stop, 107 to East Gate and 190 to North Gate. East Gate clears at 22:25:11 in the original run and 22:22:12 after the change. The final boarding moves from 22:25:11 to 22:23:44 because North Gate becomes the last stop to clear. These figures describe the illustrative model.

## Geography and assumptions

The map is a hand-built, approximate metric graph of Exhibition Place. The renderer and simulator share its geometry. It shows recognizable streets and landmarks, including Princes’ Boulevard, Manitoba Drive, Lake Shore Boulevard West, Bandshell Park, BMO Field, and Princes’ Gates. The North Gate pickup is modeled near Manitoba Drive. Exhibition GO represents the rail alternative in this scenario.

Street and site context comes from the [official Exhibition Place grounds map](https://www.explace.on.ca/visiting-us/ground-maps/) and [arrival information](https://www.explace.on.ca/visiting-us/getting-here/). Approximate landmark positions use published coordinates for [CNE Bandshell](https://en.wikipedia.org/wiki/CNE_Bandshell), [BMO Field](https://en.wikipedia.org/wiki/BMO_Field), [Enercare Centre](https://mapcarta.com/W227711309), [Princes’ Gates](https://mapcarta.com/W22952678), and [Exhibition GO](https://en.wikipedia.org/wiki/Exhibition_GO_Station).

Event exits, proposed pickups and service loops are hypothetical. The map simplifies street geometry, includes modeled access links, and assumes walking and driving speeds. It uses no live traffic, rail schedules, official shuttle routes or observed crowd counts.

## How it works

- **Parsing.** Locale-specific rules normalize common phrases into a shared command grammar. Supported inputs include attendance, departure time, rain, rail availability, fleet size and shuttle capacity. Interventions can add, remove or reassign shuttles.
- **Walking.** Each attendee has one of three modeled event exits. The simulator finds shortest paths through the pedestrian graph and weights pickup choice toward shorter routes. Distance, walking speed, weather and individual variation determine arrival time. The same seed keeps attendee choices consistent between runs. Opening Exhibition GO diverts a seeded share of attendees to rail.
- **Shuttles.** Each pickup has a modeled circuit. Circuit length and driving speed determine travel time. A turnaround allowance is added between trips. Vehicles take riders in arrival order up to their seating capacity.
- **Comparison.** Native Canvas animates both runs. The shared timeline supports playback, pause, speed changes and scrubbing. The app reports the final shuttle boarding time, first stop to clear, peak combined queue and total shuttle passengers. Runs are capped at two simulated hours.

## Languages

The app supports Arabic, Simplified Chinese, English, French, Russian and Spanish. English is the default. Arabic uses a right-to-left layout. Switching languages preserves the active simulation and timeline.

## Optional LLM mode

Set an OpenAI API key in your shell and start the local Python server.

```sh
export OPENAI_API_KEY='your-key'
python3 server.py
```

Open [http://127.0.0.1:8765](http://127.0.0.1:8765). Set `OPENAI_MODEL` to override the default model. In this mode, the server sends the prompt, scenario parameters and selected language to the OpenAI API. This can incur API usage. The client validates the structured response and runs it through the same simulation engine.
