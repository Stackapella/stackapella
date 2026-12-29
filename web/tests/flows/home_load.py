"""Home as it loads (Hillel, 2026-12-04: "I don't like how the main app home page looks as it loads ... Things move too
much"): a returning visit's load (the app's files cached, as a singer who came before has them) on a slow line (a 150 ms
round trip, about 1.6 Mbit/s) with the CPU at a quarter, every layout shift recorded with what moved, and the
load's total shift (CLS) held under 0.05. The cases: a signed-in singer with data (a range, the singing test taken, AI
on), the same one whose course Home's Start never dated (js/first-week.js), a signed-out new singer, a regular whom Home asks its one question (js/home-question.js: the band holds its height), and the singer again with their singing tests and the AI choir arriving two seconds late.

FILM=<dir> also keeps a frame about every 100 ms and writes, per case, a contact sheet and the list of jumps there (the
before and after films). BEFORE=1 records without failing on the total.
"""
import base64
import json
import os
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from home_courses import seed  # noqa: E402
from home_plan import UNIT1  # noqa: E402

HOME = "/?api=mock&scenario=&as={as_}"
EXAMPLE = json.loads((Path(__file__).parents[3] / "contract/examples/singingTests.list.200.json").read_text())["data"][0]
TAKEN = [{**EXAMPLE, "id": f"00000000-0000-4000-8000-00000000000{i}", "total": total, "band": "inTune", "takenAt": f"2026-12-0{i}T18:00:00Z"} for i, total in ((3, 72), (2, 64), (1, 58))]
LIMIT = 0.05  # the load's CLS, held (the goal is under 0.02)
LONGEST = 14  # seconds: a slow line's whole load
QUIET = 1.5  # seconds with the page drawn and nothing moving: settled
LINE_QUIET = 1  # seconds with nothing on its way: the page may be left
LINE_LONGEST = 30  # seconds: left anyway, and said

# Every layout shift from the first paint, with the elements that moved (before and after), for the jump list.
SHIFTS = """(() => {
    window.__shifts = [];
    const name = (n) => {
        if (!n || n.nodeType !== 1) return n?.nodeName ?? '?';
        const data = Object.keys(n.dataset || {}).slice(0, 3).map((k) => 'data-' + k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()));
        return n.tagName.toLowerCase() + (n.id ? '#' + n.id : '') + (data.length ? '[' + data.join('][') + ']' : '') + (data.length || n.id ? '' : '.' + String(n.className || '').split(' ').filter(Boolean).slice(0, 2).join('.'));
    };
    const box = (r) => [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
    new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
            if (e.hadRecentInput) continue;
            window.__shifts.push({ at: Math.round(e.startTime), value: e.value, moved: (e.sources || []).map((s) => ({ el: name(s.node), from: box(s.previousRect), to: box(s.currentRect) })) });
        }
    }).observe({ type: 'layout-shift', buffered: true });
    // Every row of courses drawn, in turn (Home's next courses never change under someone).
    window.__rows = [];
    const look = () => { const row = [...document.querySelectorAll('[data-home-courses] [data-course-card]')].map((e) => e.dataset.courseCard).join(' ');
        if (row && row !== window.__rows.at(-1)) window.__rows.push(row);
        requestAnimationFrame(look); };
    requestAnimationFrame(look);
})();"""

CASES = {
    "singer": {"as": "member", "data": True, "ai": True, "slow": {}},
    "undated": {"as": "member", "data": True, "ai": True, "undated": True, "slow": {}},
    "new": {"as": "signedOut", "data": False, "ai": False, "slow": {}},
    "question": {"as": "member", "data": True, "ai": False, "question": True, "slow": {}},
    "courses": {"as": "admin", "data": True, "ai": False, "courses": True, "slow": {}},
    "path": {"as": "member", "data": True, "ai": True, "path": True, "slow": {}},  # past week one, the day the six weeks are offered
    "late": {"as": "member", "data": True, "ai": True, "slow": {"singingTests.list": 2000, "ownChoir.show": 2000, "ownChoir.requests": 2000}},
}


def watch_line(f):
    """Keeps what's on its way for the page (f.on_its_way), from the browser's own events."""
    f.on_its_way = {}
    before = f.chrome.on_event

    def on_event(message):
        method, params = message.get("method"), message.get("params", {})
        if method == "Network.requestWillBeSent":
            f.on_its_way[params["requestId"]] = params["request"]["url"]
        elif method in ("Network.loadingFinished", "Network.loadingFailed"):
            f.on_its_way.pop(params["requestId"], None)
        before(message)

    f.chrome.on_event = on_event
    f.chrome.send("Network.enable", {})


def line_quiet(f):
    """Before Home is left: what it fetches once idle (the dialogs) is in. Cut off by the next page, its modules were an error in
    the console, "Failed to fetch dynamically imported module", now and then (2026-12-26)."""
    start = quiet_since = time.time()
    while time.time() - quiet_since < LINE_QUIET:
        f.js("1")  # reads the events so far
        if f.on_its_way:
            quiet_since = time.time()
        if time.time() - start > LINE_LONGEST:
            print(f"     left with {len(f.on_its_way)} still on their way after {LINE_LONGEST} s: {list(f.on_its_way.values())[:5]}")
            break
        time.sleep(0.1)
    f.on_its_way.clear()


def prepare(f, case):
    """The case's data, set on an ordinary load: the progress, the singing tests, AI and the late answers."""
    f.go(HOME.format(as_=case["as"]), "document.querySelector('#app header')")
    progress = "null" if not case["data"] else f"""{{ ...emptyProgress(), startedAt: {"null" if case.get("undated") else "Date.now() - 12 * 86400000"}, home: 57, range: {{ low: 50, high: 67 }}, rangeAt: Date.now() - 3 * 86400000,
        lessons: Object.fromEntries({json.dumps(UNIT1)}.map((id, i) => [id, {{ stars: 2, bestPercent: 80, at: Date.now() - 9 * 86400000 + i * 60000 }}])), xp: {{ total: 300, days: {{}} }} }}"""
    f.run(f"""const {{ emptyProgress }} = await import('/js/course.js'); const db = await import('/js/db.js');
        const p = {progress}; if (p) await db.put('learning', p, 'progress'); else await db.remove?.('learning', 'progress');
        localStorage.setItem('stackapella.weekSongAsked', '1'); localStorage.removeItem('stackapella.singingTests');
        sessionStorage.setItem('stackapella.mockSingingTest', '1');
        sessionStorage.setItem('stackapella.mockSingingTests', {json.dumps(json.dumps(TAKEN if case["data"] else []))});
        sessionStorage.{'setItem' if case['ai'] else 'removeItem'}('stackapella.mockOwnChoir'{", '1'" if case['ai'] else ''});
        sessionStorage.{'setItem' if case['ai'] else 'removeItem'}('stackapella.mockAiFeatures'{", '1'" if case['ai'] else ''});
        sessionStorage.setItem('stackapella.mockSlow', {json.dumps(json.dumps(case['slow']))});""")
    if case.get("courses"):
        # A singer with one course finished and one under way: Home's next courses are these, drawn once.
        f.run(f"{seed(done=['breath'], under=['counterpoint'])} const p = await db.get('learning', 'progress'); await db.put('learning', {{ ...p, courses }}, 'progress');")
    # With an AI choir ready to hear (as production, the mock member has one) Home leads with that, and asks nothing.
    f.run("sessionStorage.setItem('stackapella.mockOwnChoir', '0')" if case.get("question") else "0")
    if case.get("question"):
        # A regular, sung today: asked. Seen once already today, so the film is the same each run.
        f.run("""const { dayOf } = await import('/js/course.js'); const db = await import('/js/db.js'); const p = await db.get('learning', 'progress');
            const ago = (n) => dayOf(Date.now() - n * 86400000);
            await db.put('learning', { ...p, practice: { [ago(0)]: 240, [ago(2)]: 240, [ago(5)]: 240 } }, 'progress');
            localStorage.setItem('stackapella.funnel', JSON.stringify({ ...JSON.parse(localStorage.getItem('stackapella.funnel') || '{}'), arrived: ago(12) }));
            localStorage.setItem('stackapella.asks', JSON.stringify({ day: null, today: null, nots: 0, notAt: 0, accountAt: 0, riskAt: 0, seenAt: {}, stopped: ['install', 'remind', 'plus_high'] }));
            localStorage.setItem('stackapella.arcadeRetired', '1'); // Home has already said that the old look is gone
            localStorage.removeItem('stackapella.homeQuestion');""")
    else:
        f.run("localStorage.removeItem('stackapella.homeQuestion'); localStorage.removeItem('stackapella.funnel');")
    if not case["data"]:
        f.wait("(async () => (await import('/js/stores/account.js')).account.loaded)()", what="the account asked for")
        f.run("for (const k of ['homePlanSeen', 'directsChoir']) localStorage.removeItem('stackapella.' + k);")  # a device whose Home hasn't had a plan yet, nor a director
    if case["data"]:
        # A returning singer: this device has had their plan, and (the mock member directs a choir) their Your choir card.
        line_quiet(f)
        f.go(HOME.format(as_=case["as"]), "document.querySelector('#app header')")
        f.wait("localStorage.getItem('stackapella.homePlanSeen') === '1' && localStorage.getItem('stackapella.directsChoir') === '1'", timeout=20, what="a returning visit's Home remembered")


def slow_line(f, on):
    """A slow line and a quarter of the CPU (on), or back to normal. Switched on a blank page, so nothing in flight is cut
    (ERR_NETWORK_CHANGED). The cache stays: a cold load on such a line is the boot logo for longer than the film."""
    line_quiet(f)
    f.chrome.send("Page.navigate", {"url": "about:blank"})
    time.sleep(0.3)
    f.chrome.send("Network.enable", {})
    f.chrome.send("Network.emulateNetworkConditions", {"offline": False, "latency": 150 if on else 0, "downloadThroughput": 200 * 1024 if on else -1, "uploadThroughput": 90 * 1024 if on else -1})
    f.chrome.send("Emulation.setCPUThrottlingRate", {"rate": 4 if on else 1})


def film(f, case_name, case, out):
    """A cold load of Home on the slow line: frames (with FILM), the shifts, and when it settled."""
    slow_line(f, True)
    script = f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": SHIFTS})
    frames = []
    try:
        start = time.time()
        f.chrome.send("Page.navigate", {"url": f.base + HOME.format(as_=case["as"])})
        last_count, last_change, drawn = 0, None, None
        while time.time() - start < LONGEST:
            at = time.time() - start
            if out:
                try:
                    shot = f.chrome.send("Page.captureScreenshot", {"format": "jpeg", "quality": 55})
                    frames.append((round(at * 1000), shot["data"]))
                except Exception:  # noqa: BLE001 (between documents: no page to draw yet)
                    pass
            try:
                count = f.js("(window.__shifts ?? []).length")
                ready = f.js("!!document.querySelector('[data-plan] [data-plan-grid], [data-lead] h1, [data-home-songs]') && document.readyState === 'complete' && !document.querySelector('[data-plan-featured][data-loading]')" + (" && !!document.querySelector('[data-home-courses] [data-course-card]')" if case.get("courses") else ""))
            except Exception:  # noqa: BLE001 (the page between documents)
                count, ready = last_count, False
            if ready and drawn is None:
                drawn = at
            if count != last_count or last_change is None:
                last_count, last_change = count, at
            if drawn is not None and at - max(drawn, last_change) > QUIET:
                break
            time.sleep(max(0, 0.1 - (time.time() - start - at)))
        shifts = f.js("window.__shifts ?? []")
        if case.get("courses"):
            rows = f.js("window.__rows")
            assert len(rows) == 1 and rows[0].startswith("counterpoint ") and "breath" not in rows[0], f"the courses changed as Home loaded: {rows}"
        if case.get("question"):
            assert f.js("!!document.querySelector('[data-plan-featured] [data-home-question=ask]')"), "Home didn't ask its question"
        if case.get("path"):
            assert f.js("document.querySelector('[data-one-path]')?.dataset.onePathState") == "offer", "the six weeks weren't offered"
    finally:
        f.chrome.send("Page.removeScriptToEvaluateOnNewDocument", {"identifier": script["identifier"]})
        slow_line(f, False)
    cls = round(sum(s["value"] for s in shifts), 4)
    if out:
        write_film(out, f"{case_name}-{f.size}", frames, shifts, cls)
    return cls, shifts


def write_film(out, name, frames, shifts, cls):
    """The frames (named by their time) and the jumps, in `out`; contact sheets are made from them afterwards."""
    folder = Path(out) / name
    folder.mkdir(parents=True, exist_ok=True)
    for ms, data in frames:
        (folder / f"{ms:05d}.jpg").write_bytes(base64.b64decode(data))
    (folder / "shifts.json").write_text(json.dumps({"cls": cls, "shifts": shifts}))
    lines = [f"{name}: CLS {cls}, {len(shifts)} shifts, {len(frames)} frames"]
    for s in shifts:
        lines.append(f"  {s['at']} ms  {s['value']:.4f}")
        for m in s["moved"][:5]:
            lines.append(f"      {m['el']}  {m['from']} -> {m['to']}")
    (Path(out) / f"{name}-jumps.txt").write_text("\n".join(lines) + "\n")


def journey(f):
    f.path_offered()  # past week one, without the plan (js/one-path.js)
    f.as_production(choir="")  # what Home holds a place for follows the switches (Fly the Song's card, on for everyone)
    out = os.environ.get("FILM")
    watch_line(f)
    for case_name, case in CASES.items():
        prepare(f, case)
        if case.get("path"):
            f.go("/settings?api=mock&scenario=&as=member", "document.querySelector('#app header')")  # off Home, whose install card would take the day again
            f.path_offered(False)
            f.run("localStorage.removeItem('stackapella.asks')")
        cls, shifts = film(f, case_name, case, out)
        if case.get("path"):
            f.path_offered()
        print(f"CLS {case_name} {f.size}: {cls} ({len(shifts)} shifts)")
        if not os.environ.get("BEFORE"):
            assert cls <= LIMIT, f"Home moves as it loads ({case_name}): CLS {cls} over {LIMIT}: {[(s['at'], round(s['value'], 3), [m['el'] for m in s['moved'][:3]]) for s in shifts if s['value'] > 0.005]}"


if __name__ == "__main__":
    run("home_load", journey)
