# CityBranch

CityBranch models how passengers leave a venue and compares shuttle dispatch decisions under shared conditions.

## Language

**Dispatch plan**  
The initial allocation of shuttle vehicles among the central hub, East Gate and North Gate.

**Stress case**  
A specified set of crowd, weather and transport service conditions applied to two **dispatch plans**.

**Reference case**

The **stress case** that represents the selected scenario before adding demand, weather or service pressure.

**Paired comparison**  
Two runs of a **stress case** in which both **dispatch plans** serve the same seeded passengers under the same conditions.

**Unboarded passengers**  
People who were assigned to shuttles and had not boarded by the end of the modeled window.

**Worst boarding delay**  
The largest additional time a **dispatch plan** took to finish shuttle boarding compared with the other plan, across **paired comparisons** where both plans had a comparable finish time.

## Attendee words

The attendee page (individual event-goers) uses plain words from `dist/audience-words.js` instead of the planner terms above. Keys are in backticks; every phrase exists in all six languages, and `tests/audience-words.test.cjs` rejects planner jargon in any of them. Translations are drafted, not native-reviewed.

| Planner term | Attendee wording (en / zh) | Key |
| --- | --- | --- |
| Reference case, baseline, timeline A | "Leaving now: about 25 min in line" / 现在走要排约 25 分钟 | `lineNow` |
| Paired comparison, branch, timeline B | "Wait 15 min: 22 min less in line, home 6 min later" / 多等 15 分钟：少排 22 分钟，晚到 6 分钟 | `waitTradeoff` |
| District clearance, modeled window | "Arrive between 22:40 and 22:55" (a range, never one minute) / 预计 22:40–22:55 到达 | `arriveBetween` |
| Unboarded passengers, queue peak | "Longest wait: the line to board" / 最久的一段：排队上车 | `longestWait`, `stepQueue` |
| Flexible / constrained case | Not shown; the attendee page gives one plan and one backup | `backup` |
| Rail status `ok`, `regular` | "Official timetable" / 官方时刻表 | `timetable` |
| Rail status `partial` | "Timetable covers only part of the trip" / 时刻表只覆盖部分时间 | `timetablePartial` |
| Rail status `outside` (feed not published yet) | "Timetable for this day is not out yet" / 这一天的时刻表还没公布 | `timetableNotYet` |
| Headway, assumed or estimated rail | "Trains about every 30 min (estimate)" / 大约每 30 分钟一班（估计） | `everyFewMinutes` |
| Station `suspended` | "GO train is not running today" / GO 火车今天停运 | `noService` |
| Weather `outside` (beyond the forecast), seasonal rain | "Too far ahead for a forecast: typical weather for the season" / 离现在太远，还没有预报：按往年同期天气估计 | `forecastNotYet` |
| Source `unavailable` | "No live data right now: using typical values" / 暂时拿不到实时数据：按一般情况估计 | `noData` |

The attendee page is `dist/trip.html` (planner: `dist/trip.js`, route data: `dist/trip-route.js` for BMO Field, `dist/trip-venues.js` for Wembley and Citi Field with each venue's own place names in all six languages, live alerts: `dist/trip-alerts.js`). Real routes to any address come from `dist/trip-online.js` (Transitous, OSRM, Photon); the crowd model still sets when a rider can first board at Exhibition GO or the Loop, and the real timetable then decides which trip they catch. Its two crowd cases (people leave the stands over 30 or 15 minutes) are never named on the page; they only make each arrival a range.

In the planner pages, the Future events cases are now called **best case** and **worst case** (较好情况 / 较差情况) instead of flexible and constrained.
