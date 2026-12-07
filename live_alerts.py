"""Service alerts the attendee page cannot read itself, fetched here and cut down to its lines.

- LA Metro (go.metro.net/api/alerts): public, but it sends no CORS header, so a page cannot read it.
- Île-de-France Mobilités (PRIM "disruptions_bulk"): needs a free key (environment variable
  IDFM_PRIM_KEY, set in the Render dashboard, never in the repository or the page). Without it
  the answer is {"status": "off"} and the page says the alerts could not be read.
- ODPT developer API (train information for JR East and Tokyo Metro, the National Stadium's
  other two lines): needs a free developer key in ODPT_KEY. Without it the answer is
  {"status": "off"} and the page uses only the public Toei answer.

Only these fixed sources, only the stadium lines below, each cached for five minutes, so the
endpoint is not a general proxy and the operators see at most one call per five minutes.
"""

import json
import os
import re
import threading
import time
from datetime import datetime
from urllib.error import URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

LAMETRO_URL = "https://go.metro.net/api/alerts"
IDFM_URL = "https://prim.iledefrance-mobilites.fr/marketplace/disruptions_bulk/disruptions/v2"
# GTFS route ids the Coliseum page uses (dist/trip-venues-world.js liveAlerts.routes): E Line, J Line.
LAMETRO_ROUTES = {"804", "910", "950"}
# IDFM line ids the Stade de France page uses: Métro 13, RER B, RER D.
IDFM_LINES = {"line:IDFM:C01383", "line:IDFM:C01743", "line:IDFM:C01728"}
PARIS = ZoneInfo("Europe/Paris")
CACHE_SECONDS = 5 * 60
ODPT_URL = "https://api.odpt.org/api/v4/odpt:TrainInformation"
# Operators and railways the Tokyo page uses: JR East's Chūō-Sōbu local (Sendagaya), Tokyo
# Metro's Ginza Line (Gaiemmae). Matched loosely, as ODPT spells some JR East lines differently.
ODPT_OPERATORS = ("odpt.Operator:JR-East", "odpt.Operator:TokyoMetro")
ODPT_RAILWAYS = re.compile(r"^odpt\.Railway:(JR-East\.Chuo.?Sobu|TokyoMetro\.Ginza$)")
KINDS = ("lametro", "idfm", "odpt")

_lock = threading.Lock()
_cache = {}


def _get(url, headers=None, opener=urlopen):
    request = Request(url, headers={"User-Agent": "CityBranch attendee page", "Accept": "application/json", **(headers or {})})
    with opener(request, timeout=10) as response:
        return json.loads(response.read())


def lametro(data):
    """Only alerts that name the E or J Line."""
    alerts = []
    for alert in data if isinstance(data, list) else []:
        informed = [item for item in alert.get("informedEntities") or [] if str(item.get("routeId")) in LAMETRO_ROUTES]
        if informed:
            alerts.append({key: alert.get(key) for key in ("activePeriod", "headerText", "descriptionText", "effect", "cause")}
                          | {"informedEntities": informed})
    return {"status": "ok", "alerts": alerts}


def _paris_ms(text):
    """PRIM periods are Paris time as yyyyMMddTHHmmss."""
    return int(datetime.strptime(text, "%Y%m%dT%H%M%S").replace(tzinfo=PARIS).timestamp() * 1000)


def idfm(data):
    """Only the stadium lines, and only the messages they point to; periods in milliseconds."""
    lines = [line for line in data.get("lines") or [] if line.get("id") in IDFM_LINES]
    wanted = {i for line in lines for item in line.get("impactedObjects") or [] for i in item.get("disruptionIds") or []}
    raw = data.get("disruptions") or []
    items = raw.values() if isinstance(raw, dict) else raw
    disruptions = []
    for item in items:
        if item.get("id") not in wanted:
            continue
        periods = []
        for period in item.get("applicationPeriods") or []:
            try:
                periods.append([_paris_ms(period["begin"]), _paris_ms(period["end"]) if period.get("end") else 4102444800000])
            except (KeyError, ValueError, TypeError):
                continue
        disruptions.append({"id": item["id"], "periods": periods, "severity": item.get("severity"), "cause": item.get("cause"),
                            "title": item.get("title"), "message": item.get("message")})
    return {"status": "ok", "lines": [{"id": line["id"], "impactedObjects": line.get("impactedObjects") or []} for line in lines],
            "disruptions": disruptions}


def odpt(answers):
    """Only the stadium's JR East and Tokyo Metro lines, with the fields the page reads."""
    keep = ("odpt:railway", "odpt:operator", "odpt:trainInformationStatus", "odpt:trainInformationText", "dc:date")
    items = [{key: item.get(key) for key in keep if key in item}
             for answer in answers for item in (answer if isinstance(answer, list) else [])
             if ODPT_RAILWAYS.match(str(item.get("odpt:railway") or ""))]
    return {"status": "ok", "items": items}


def _odpt(key, opener):
    answers, failures = [], 0
    for operator in ODPT_OPERATORS:  # one call per operator: an operator that fails does not hide the other
        try:
            answers.append(_get(ODPT_URL + "?" + urlencode({"odpt:operator": operator, "acl:consumerKey": key}), opener=opener))
        except (URLError, OSError, ValueError) as error:
            failures += 1
            print("alerts odpt", operator, type(error).__name__, flush=True)
    if failures == len(ODPT_OPERATORS):
        raise OSError("ODPT")
    return odpt(answers)


def get_alerts(kind, opener=urlopen, now=None):
    if kind not in KINDS:
        raise ValueError("kind")
    now = time.time() if now is None else now
    with _lock:
        hit = _cache.get(kind)
        if hit and now - hit[0] < CACHE_SECONDS:
            return hit[1]
    try:
        if kind == "lametro":
            answer = lametro(_get(LAMETRO_URL, opener=opener))
        elif kind == "odpt":
            key = os.environ.get("ODPT_KEY")
            if not key:
                return {"status": "off", "reason": "no key"}
            answer = _odpt(key, opener)
        else:
            key = os.environ.get("IDFM_PRIM_KEY")
            if not key:
                return {"status": "off", "reason": "no key"}
            answer = idfm(_get(IDFM_URL, {"apikey": key}, opener=opener))
    except (URLError, OSError, ValueError, AttributeError, TypeError) as error:
        print("alerts", kind, type(error).__name__, flush=True)
        return {"status": "unavailable"}
    with _lock:
        _cache[kind] = (now, answer)
    return answer
