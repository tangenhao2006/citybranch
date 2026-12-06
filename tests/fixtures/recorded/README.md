# Recorded upstream responses

Real responses from the public feeds that `server.py` uses, recorded by
`scripts/record_live_fixtures.py` and trimmed to what the adapters read around
each venue (nearby road works, the venue station's trains, the next few days
of forecast). `manifest.json` lists each file's URL, recording time, original
and trimmed size, and the provider's licence and terms.

They are refreshed by the **Record live fixtures** GitHub workflow (monthly,
or run it by hand from the Actions tab). The workflow runs
`tests/test_recorded_feeds.py` on the new recordings before committing them, so
a failed run means a provider changed what it sends.

The hand-written samples in `tests/fixtures/live/` stay for exact edge cases
(delays, late forecasts, outages); `test_recorded_feeds.py` checks that every
field they use also exists in the real responses.

Attribution: Open-Meteo (CC BY 4.0); MET Norway (CC BY 4.0); Environment and
Climate Change Canada (Open Government Licence – Canada); Powered by TfL Open
Data, contains OS data © Crown copyright and database rights; MTR Corporation
via DATA.GOV.HK; contains information licensed under the Open Government
Licence – Toronto; Metrolinx GO Transit open data; Toei / ODPT; MTA New York
City Transit; LA Metro; Île-de-France Mobilités (ODbL). The Exhibition Place
calendar extract keeps only event titles, dates and links.
