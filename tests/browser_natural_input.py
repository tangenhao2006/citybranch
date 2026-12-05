#!/usr/bin/env python3
"""Browser acceptance tests: python tests/browser_natural_input.py.

Install the Python playwright package and run playwright install chromium,
or set CHROMIUM_PATH to an existing Chromium binary.
"""
import os
from pathlib import Path
import re

from playwright.sync_api import expect, sync_playwright


ROOT = Path(os.environ.get("CITYBRANCH_ROOT", Path(__file__).resolve().parents[1])).resolve()
REOPENINGS = ("20 分钟后地铁恢复", "20 分钟后车站照常运营", "22:20 重新开站")
COMBINED = "给北门加一辆接驳车，20 分钟后恢复地铁，再过 10 分钟下暴雨"
UNCLEAR = "给北门加一辆接驳车，晚一点恢复地铁"
PARTIAL = "给北门加一辆接驳车，地铁每 5 分钟发一班"


def submit_b(page, text):
    page.locator("#intervention").fill(text)
    page.locator("#intervention-form button[type=submit]").click()


def configs(page):
    return page.evaluate("() => [baseline.config, variant?.config ?? null]")


def expect_north_bus_only(page, origin):
    a, b = configs(page)
    assert a == origin, "Applying B must leave A unchanged"
    assert b["fleet"] == [*a["fleet"][:2], a["fleet"][2] + 1], b
    return b


def set_time(page, elapsed):
    slider = page.locator("#timeline")
    assert int(slider.get_attribute("max")) >= elapsed
    slider.evaluate(
        "(slider, elapsed) => {slider.value = elapsed; slider.dispatchEvent(new Event('input', {bubbles:true}));}",
        elapsed,
    )


def b_condition(page, name):
    return page.locator("#map-conditions .condition-row").filter(
        has=page.locator(".condition-side").get_by_text("B", exact=True)
    ).locator(".condition-" + name)


def reopen(page, text):
    initial, _ = configs(page)
    assert initial["start"] == 22 * 3600
    submit_b(page, text)
    page.wait_for_function("variant?.config.railReopensAt === 1200")
    a, b = configs(page)
    assert a == initial and not a["metro"]
    assert b["fleet"] == a["fleet"]
    expect(page.locator("#command-review")).to_be_hidden()
    # UI uses the shared timeline. Verify the exact transition, not just config.
    set_time(page, 1199)
    expect(b_condition(page, "rail")).to_have_text("地铁 22:20 恢复")
    set_time(page, 1200)
    expect(b_condition(page, "rail")).to_have_text("地铁已于 22:20 恢复")


def combined(page):
    initial, _ = configs(page)
    submit_b(page, COMBINED)
    page.wait_for_function("variant?.config.railReopensAt === 1200")
    b = expect_north_bus_only(page, initial)
    assert b["rainPlan"] == [{"at": 1800, "intensity": 1}], b
    assert not b["metro"]
    assert page.evaluate("""() => {
      const origin = person => [person.id, person.start, person.exit];
      return baseline.agents.every((person, i) =>
        JSON.stringify(origin(person)) === JSON.stringify(origin(variant.agents[i])));
    }"""), "The same people and starts feed A and B"
    applied = page.locator("#command-applied")
    expect(applied).to_be_visible()
    for pattern in (r"北门\s*\+\s*1\s*辆", r"地铁\s*22:20\s*恢复", r"22:30\s*暴雨"):
        expect(applied).to_contain_text(re.compile(pattern))
    set_time(page, 1799)
    expect(b_condition(page, "next")).to_contain_text("22:30")
    set_time(page, 1800)
    expect(b_condition(page, "weather")).to_contain_text("暴雨")


def clarify(page):
    before = configs(page)
    submit_b(page, UNCLEAR)
    expect(page.locator("#command-review")).to_be_visible()
    expect(page.locator("#command-question")).to_contain_text("晚多久")
    expect(page.locator("#command-question")).to_have_count(1)
    prompt = page.locator("#command-prompt")
    expect(prompt).to_be_focused()
    expect(page.locator("#intervention")).to_have_value(UNCLEAR)
    expect(page.locator("#command-confirm-partial")).to_be_hidden()
    assert configs(page) == before
    prompt.fill("20分钟")
    page.locator("#command-continue").click()
    page.wait_for_function("variant?.config.railReopensAt === 1200")
    expect_north_bus_only(page, before[0])
    expect(page.locator("#command-review")).to_be_hidden()


def partial(page):
    # Keep an existing B visible until the user chooses what to do.
    submit_b(page, REOPENINGS[0])
    page.wait_for_function("variant?.config.railReopensAt === 1200")
    before = configs(page)
    submit_b(page, PARTIAL)
    expect(page.locator("#command-review")).to_be_visible()
    expect(page.locator("#command-review")).to_contain_text("地铁每 5 分钟发一班")
    assert configs(page) == before
    page.locator("#command-cancel").click()
    expect(page.locator("#command-review")).to_be_hidden()
    assert configs(page) == before
    submit_b(page, PARTIAL)
    confirm = page.locator("#command-confirm-partial")
    expect(confirm).to_be_visible()
    assert configs(page) == before
    confirm.click()
    page.wait_for_function(
        "variant?.config.fleet[2] === baseline.config.fleet[2] + 1"
    )
    b = expect_north_bus_only(page, before[0])
    assert b.get("railReopensAt") == before[0].get("railReopensAt")
    assert b["metro"] == before[0]["metro"]


def direct_rail_open(page):
    a, _ = configs(page)
    submit_b(page, "地铁开放")
    page.wait_for_function("variant?.config.metro === true")
    a_now, b = configs(page)
    assert a == a_now and b["fleet"] == a["fleet"]
    expect(page.locator("#command-review")).to_be_hidden()


def scenario_a(page):
    page.locator("#scenario").fill("演唱会晚上9点散场，500人需要接驳车，21:20 重新开站")
    page.locator("#scenario-form button[type=submit]").click()
    page.wait_for_function("baseline.config.start === 21 * 3600 && baseline.config.railReopensAt === 1200")
    a, b = configs(page)
    assert a["people"] == 500 and a["profile"] == "concert" and b is None
    expect(page.locator("#command-review")).to_be_hidden()


def published_sample(page, language):
    page.locator("#language").select_option(language)
    source = page.evaluate("sample('intervention', language, venue)")
    a, _ = configs(page)
    submit_b(page, source)
    page.wait_for_function("variant?.config.fleet.reduce((a,b)=>a+b,0) === baseline.config.fleet.reduce((a,b)=>a+b,0) + 3")
    a_now, b = configs(page)
    assert a_now == a and b["fleet"][1] == a["fleet"][1] + 1, (language,b)
    expect(page.locator("#command-review")).to_be_hidden()


def main():
    cases = [(phrase, lambda page, p=phrase: reopen(page, p)) for phrase in REOPENINGS]
    cases += [("multiple changes and applied summary", combined),
              ("single clarification", clarify), ("unsupported partial", partial),
              ("direct rail opening regression", direct_rail_open),
              ("A scenario start and reopening", scenario_a)]
    cases.extend((f"published B sample {code}", lambda page, language=code: published_sample(page, language))
                 for code in ("en", "zh", "fr", "es", "ru", "ar"))
    binaries = {}
    if os.environ.get("CHROMIUM_PATH"):
        binaries["executable_path"] = os.environ["CHROMIUM_PATH"]
    entry = os.environ.get("CITYBRANCH_ENTRYPOINT")
    # CityBranch.html is a build output (python3 scripts/build_offline.py); test it when present.
    entrypoints = [entry] if entry else [path for path in ("dist/index.html", "CityBranch.html") if Path(path).exists()]
    failures = []
    expect.set_options(timeout=2000)
    with sync_playwright() as playwright:
        chromium = playwright.chromium.launch(headless=True, **binaries)
        try:
            for path in entrypoints:
                for name, run in cases:
                    page = chromium.new_page(reduced_motion="reduce")
                    page.set_default_timeout(2000)
                    errors = []
                    page.on("pageerror", lambda error: errors.append(str(error)))
                    try:
                        page.goto((ROOT / path).as_uri(), wait_until="load")
                        page.locator("#language").select_option("zh")
                        run(page)
                        assert not errors, errors
                        print(f"PASS {path} | {name}")
                    except Exception as error:
                        detail = (str(error).strip() or type(error).__name__).split("\n\nAria snapshot:", 1)[0]
                        if errors:
                            detail += f" (JS errors: {errors})"
                        feedback = page.locator("#feedback").text_content(timeout=2000) if page.locator("#feedback").count() else None
                        if feedback:
                            detail += f" [feedback: {feedback.strip()}]"
                        failures.append(f"{path} | {name}: {detail}")
                        print(f"FAIL {path} | {name}: {detail}")
                    finally:
                        page.close()
        finally:
            chromium.close()
    print(f"{len(cases) * len(entrypoints) - len(failures)} passed; {len(failures)} failed")
    return bool(failures)


if __name__ == "__main__":
    raise SystemExit(main())
