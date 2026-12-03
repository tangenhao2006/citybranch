# CityBranch

Simulate a city in one sentence. CityBranch is an interactive 2.5D sandbox for exploring how a crowd leaves an event and how a change in transport affects the outcome.

## Run the demo

Download [CityBranch.html](CityBranch.html) using GitHub's **Download raw file** button, then open it in a browser. If you have cloned the repository, you can also open `dist/index.html` directly. Both versions work offline without dependencies or an API key.

1. Select **Run scenario** to simulate 600 people leaving a music festival at 10 p.m. in the rain with the subway closed.
2. Scrub to around 22:03 and select **East Gate** to inspect the queue, shuttle capacity, and next arrival.
3. Select **Compare scenarios** to add three buses and send one of them to East Gate. Both branches start at 22:00 and share one timeline.
4. Try another intervention, such as “Reopen the subway,” “Add two buses to the north gate,” or “Rain stops, switch to 40 seats.”

For the default examples, East Gate clears at 22:29:00 in the original run and 22:15:32 in the adjusted run. The final boarding moves from 22:29:00 to 22:22:34, when the North Gate queue clears.

## Languages

The language selector covers the six official languages of the United Nations: Arabic, Chinese, English, French, Russian, and Spanish. English is the default. Arabic uses a right-to-left layout, and Chinese uses Simplified Chinese. Changing languages keeps the current timeline and simulation state.

The offline parser recognizes common event and dispatch phrases in each language. Use the examples in the app as a starting point. Supported inputs include attendance, departure time, rain, subway availability, fleet size, and shuttle capacity. Interventions can add, remove, or reassign shuttles. Use the optional LLM service for more flexible phrasing within this scope.

## How it works

- **Parsing.** Locale-specific rules normalize common phrases into a shared command grammar. The parser validates the resulting scenario configuration.
- **Simulation.** A seeded population preserves attendee identity, departure times, and preferences across the two runs. Each stop has a first-in, first-out queue. Shuttle seats, arrivals, and travel time determine boarding. Rain slows walking and shuttle travel. An open subway absorbs a share of the demand.
- **Rendering.** Native Canvas draws the city, roads, moving attendees, and shuttles. The shared timeline supports playback, pause, speed changes, and scrubbing. Each stop shows live queue information in both scenarios.
- **Comparison.** The app calculates the last boarding time, first stop to clear, peak combined queue, and shuttle passengers. The routes and demand assumptions are fictional. The engine runs for up to two simulated hours.

## Optional LLM mode

Set an OpenAI API key in your shell and start the local Python server.

```sh
export OPENAI_API_KEY='your-key'
python3 server.py
```

Open [http://127.0.0.1:8765](http://127.0.0.1:8765). Set `OPENAI_MODEL` to override the default model. When this mode is active, the server sends the prompt, scenario parameters, and selected language to the OpenAI API. This can incur API usage. The API returns structured scenario parameters, which the client validates and passes to the same simulation engine.
