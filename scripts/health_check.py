"""Check that the live CityBranch server and its upstream data sources still work.

Runs hourly from .github/workflows/health.yml. For every venue it asks the live server for the
data window starting now, the same request the app makes, and judges each source:

- fail: the app is falling back to estimates (rail, weather or road data missing), the Toronto
  event calendar no longer parses, the server does not answer, or Render is still serving an
  old commit long after a push to main.
- warn: worth knowing but the app still has real data (stale timetable kept from an earlier
  download, partial weather coverage, a station with no trains today).

With --github it opens an issue labelled "health-check" on the first failure, comments when the
set of failures changes, and closes the issue once everything passes again.

    python scripts/health_check.py                      # check https://citybranch.onrender.com
    python scripts/health_check.py --base http://127.0.0.1:8765 --github
"""

import argparse
import hashlib
import json
import os
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from future_cities import CITIES, GTFS  # noqa: E402

DEFAULT_BASE = "https://citybranch.onrender.com"
ZONES = {"toronto": "America/Toronto", **{city: info[2] for city, info in CITIES.items()}}
NAMES = {"toronto": "多伦多", "beijing": "北京", "shanghai": "上海", "newyork": "纽约", "tokyo": "东京",
         "paris": "巴黎", "london": "伦敦", "hongkong": "香港", "losangeles": "洛杉矶"}
# Venues whose server adapter returns real road data; elsewhere roads are always "unavailable".
ROAD_CITIES = {"toronto", "london"}
# Venues with a rail timetable adapter; Beijing and Shanghai have none, so the app always models rail.
RAIL_CITIES = {"toronto", "london", "hongkong", *GTFS}
LABEL = "health-check"
TITLE = "线上数据源健康检查失败"
DEPLOY_GRACE = timedelta(minutes=45)


def judge(city, window):
    """Return [(level, source, message)] for one venue's /api/future/window response."""
    found = []
    rail = window.get("rail") or {}
    status = rail.get("status")
    if city not in RAIL_CITIES:
        pass
    elif status in (None, "unavailable", "updating", "outside"):
        found.append(("fail", "rail", f"列车时刻表不可用（status={status}），界面会改用估算班次"))
    elif status == "partial":
        found.append(("warn", "rail", "列车时刻表只拿到一部分"))
    if rail.get("stale"):
        found.append(("warn", "rail", "时刻表刷新失败，正在用上次成功下载的版本"))
    if rail.get("suspended"):
        found.append(("warn", "rail", "该站今天没有任何列车（可能是官方停运，请确认）"))

    weather = (window.get("weather") or {}).get("status")
    if weather in (None, "unavailable", "outside"):
        found.append(("fail", "weather", f"天气预报不可用（status={weather}）"))
    elif weather == "partial":
        found.append(("warn", "weather", "天气预报只覆盖部分时段"))

    if city in ROAD_CITIES:
        roads = (window.get("roads") or {}).get("status")
        if roads != "ok":
            found.append(("fail", "roads", f"道路施工/封路数据不可用（status={roads}）"))
    return found


def judge_events(data):
    if data.get("status") != "ok":
        return [("fail", "events", f"会展中心活动日历不可用（status={data.get('status')}），网站格式可能变了")]
    return []


def judge_deploy(status, head_sha, head_time, current):
    """Flag Render serving an old commit well after main moved on."""
    live = status.get("commit")
    if not live or not head_sha or head_sha.startswith(live):
        return []
    if head_time and current - head_time < DEPLOY_GRACE:
        return []
    return [("fail", "deploy", f"Render 仍在运行旧版本 {live[:7]}，main 最新是 {head_sha[:7]}（CI 未通过或自动部署失败）")]


def fetch_json(url, timeout):
    request = Request(url, headers={"User-Agent": "citybranch-health-check"})
    with urlopen(request, timeout=timeout) as response:
        return json.loads(response.read())


def window_url(base, city, current):
    local = current.astimezone(ZoneInfo(ZONES[city]))
    start = local.hour * 60 + local.minute // 15 * 15
    return f"{base}/api/future/window?" + urlencode({"city": city, "date": local.date().isoformat(), "start": start})


def wake(base, fetch, sleep, attempts=8):
    """Render's free plan sleeps when idle; the first request can take about a minute."""
    for attempt in range(attempts):
        try:
            return fetch(f"{base}/api/status", 90), None
        except (OSError, ValueError) as error:
            last = error
            if attempt + 1 < attempts:
                sleep(20)
    return None, f"服务器没有响应 /api/status：{describe(last)}"


def describe(error):
    if isinstance(error, HTTPError):
        return f"HTTP {error.code}"
    if isinstance(error, URLError):
        return f"连接失败（{error.reason}）"
    return type(error).__name__


def check_city(base, city, fetch, current):
    try:
        return judge(city, fetch(window_url(base, city, current), 150))
    except HTTPError as error:
        if error.code == 400:
            return [("warn", "server", "当前时段跨越夏令时切换，本次跳过")]
        return [("fail", "server", f"数据接口出错：{describe(error)}")]
    except (OSError, ValueError) as error:
        return [("fail", "server", f"数据接口出错：{describe(error)}")]


def run(base, *, fetch=fetch_json, sleep=time.sleep, clock=None, head_sha=None, head_time=None, retry_wait=60):
    clock = clock or (lambda: datetime.now(timezone.utc))
    status, error = wake(base, fetch, sleep)
    if error:
        return {"base": base, "status": None, "results": {"server": [("fail", "server", error)]}}
    results = {}
    for city in ZONES:
        results[city] = check_city(base, city, fetch, clock())
    failing = [city for city, found in results.items() if any(level == "fail" for level, *_ in found)]
    if failing:
        # One retry: a slow upstream download often succeeds on the next request.
        sleep(retry_wait)
        for city in failing:
            results[city] = check_city(base, city, fetch, clock())
    try:
        results["events"] = judge_events(fetch(f"{base}/api/toronto/events", 90))
    except (OSError, ValueError) as error:
        results["events"] = [("fail", "events", f"活动日历接口出错：{describe(error)}")]
    results["deploy"] = judge_deploy(status, head_sha, head_time, clock())
    return {"base": base, "status": status, "results": results}


def failures(report):
    return sorted(f"{key}/{source}: {message}" for key, found in report["results"].items()
                  for level, source, message in found if level == "fail")


def signature(report):
    return hashlib.sha256("\n".join(failures(report)).encode()).hexdigest()[:12]


def render(report, run_url=None):
    lines = []
    fails = failures(report)
    lines.append("❌ 有数据源出错" if fails else "✅ 所有数据源正常")
    lines.append("")
    status = report.get("status") or {}
    lines.append(f"检查对象：{report['base']}" + (f"，线上版本 `{status['commit'][:7]}`" if status.get("commit") else ""))
    lines.append("")
    lines.append("| 地点 | 结果 |")
    lines.append("| --- | --- |")
    for key, found in report["results"].items():
        name = NAMES.get(key, {"events": "多伦多活动日历", "deploy": "部署", "server": "服务器"}.get(key, key))
        if not found:
            cell = "✅ 正常"
        else:
            cell = "<br>".join(("❌ " if level == "fail" else "⚠️ ") + message for level, _, message in found)
        lines.append(f"| {name} | {cell} |")
    if run_url:
        lines += ["", f"[查看本次运行]({run_url})"]
    lines += ["", f"<!-- health-signature: {signature(report)} -->"]
    return "\n".join(lines)


class GitHub:
    def __init__(self, repo, token, api="https://api.github.com"):
        self.repo, self.token, self.api = repo, token, api

    def call(self, method, path, body=None):
        request = Request(f"{self.api}/repos/{self.repo}{path}", method=method,
                          data=json.dumps(body).encode() if body is not None else None,
                          headers={"Authorization": f"Bearer {self.token}", "Accept": "application/vnd.github+json",
                                   "User-Agent": "citybranch-health-check"})
        with urlopen(request, timeout=30) as response:
            raw = response.read()
            return json.loads(raw) if raw else None


def last_signature(github, issue):
    texts = [issue.get("body") or ""]
    texts += [comment.get("body") or "" for comment in github.call("GET", f"/issues/{issue['number']}/comments?per_page=100")]
    for text in reversed(texts):
        marker = text.rfind("<!-- health-signature: ")
        if marker >= 0:
            return text[marker + 23:].split(" ", 1)[0]
    return None


def sync_issue(github, report, body, assignee=None):
    """Open, update or close the health-check issue. Returns what it did."""
    issues = github.call("GET", f"/issues?state=open&labels={LABEL}&per_page=10")
    issue = issues[0] if issues else None
    if not failures(report):
        if issue:
            github.call("POST", f"/issues/{issue['number']}/comments", {"body": "已恢复。\n\n" + body})
            github.call("PATCH", f"/issues/{issue['number']}", {"state": "closed"})
            return "closed"
        return "healthy"
    if issue is None:
        new = {"title": TITLE, "body": body, "labels": [LABEL]}
        if assignee:
            new["assignees"] = [assignee]
        github.call("POST", "/issues", new)
        return "opened"
    if last_signature(github, issue) != signature(report):
        github.call("POST", f"/issues/{issue['number']}/comments", {"body": "出错的数据源有变化：\n\n" + body})
        return "updated"
    return "unchanged"


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--base", default=os.environ.get("CITYBRANCH_URL") or DEFAULT_BASE)
    parser.add_argument("--github", action="store_true", help="open/update/close the health-check issue")
    args = parser.parse_args()
    head_time = os.environ.get("HEAD_TIME")
    report = run(args.base.rstrip("/"), head_sha=os.environ.get("GITHUB_SHA"),
                 head_time=datetime.fromtimestamp(int(head_time), timezone.utc) if head_time else None)
    server = os.environ.get("GITHUB_SERVER_URL", "https://github.com")
    run_url = (f"{server}/{os.environ['GITHUB_REPOSITORY']}/actions/runs/{os.environ['GITHUB_RUN_ID']}"
               if os.environ.get("GITHUB_RUN_ID") else None)
    body = render(report, run_url)
    print(body)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as summary:
            summary.write(body + "\n")
    if args.github:
        github = GitHub(os.environ["GITHUB_REPOSITORY"], os.environ["GITHUB_TOKEN"])
        print("issue:", sync_issue(github, report, body, os.environ.get("HEALTH_ASSIGNEE")))
        # The issue is the alert; a red hourly run would also email on every run of an outage.
        return 0
    return 1 if failures(report) else 0


if __name__ == "__main__":
    sys.exit(main())
