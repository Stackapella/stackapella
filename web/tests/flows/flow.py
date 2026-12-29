"""Helpers for the flow scripts: whole journeys through the app in muted headless Chrome, driven
by tool/cdp.py (Python standard library only, no npm).

Each flow script is `tests/flows/<name>.py`, run by tool/flows.sh (or on its own:
`python3 -I tests/flows/<name>.py http://127.0.0.1:8081`). It runs at phone size (390 x 844) and
desktop size (1440 x 900), and saves a screenshot of each step to tests/flows/shots/.
"""
import json
import os
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tool"))
from cdp import Chrome, ChromeDied  # noqa: E402

# FLOW_BROWSER=firefox or safari runs a flow in that browser over WebDriver BiDi (tool/bidi.py), for
# the cross-browser pass; Chrome is the default and the gate.
BROWSER = os.environ.get("FLOW_BROWSER", "chrome")
if BROWSER != "chrome":
    from bidi import BROWSERS  # noqa: E402
    if BROWSER not in BROWSERS:
        sys.exit(f"FLOW_BROWSER={BROWSER}: chrome, " + " or ".join(BROWSERS))
    Chrome = BROWSERS[BROWSER]  # noqa: F811

SIZES = {"phone": (390, 844, True), "desktop": (1440, 900, False), "small": (375, 667, True), "laptop": (1050, 700, False), "narrow": (360, 780, True), "se": (320, 568, True)}  # small, laptop, narrow: FLOW_SIZES=small
SHOTS = Path(__file__).resolve().parent / "shots"


class Flow:
    """One browser at one size. Fails loudly: every step raises with what it was waiting for."""

    def __init__(self, base, size="desktop", name="flow", skin="serious", stored=None):
        width, height, mobile = SIZES[size]
        self.base = base.rstrip("/")
        self.size = size
        # One look since 2026-12-24 (docs/one-look-plan.md): every flow runs in it, once a size, with stars and badges on as they
        # are for anyone (js/stores/appearance.js). `skin` stays "serious" whatever is passed. `stored`: the choice a device kept from
        # before (as {"skin": "game", "gameMode": "dark"}), there before the first page's scripts and never put back.
        self.skin = "serious"
        self.name = name
        if BROWSER != "chrome":
            self.name = f"{self.name}-{BROWSER}"
        self.chrome = Chrome(None, width, height, mobile)
        if stored is not None:
            self.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": f"""try {{ if (!localStorage.getItem('flow.stored')) {{ localStorage.setItem('flow.stored', '1'); localStorage.setItem('stackapella.appearance', JSON.stringify({{ ...{json.dumps(stored)}, at: Date.now() }})); }} }} catch (e) {{}}"""})
        # A person's browser, as the counts see it: js/automated.js sends nothing when navigator.webdriver is true, which
        # headless Chrome sets, and the flows check what a person's visit sends. as_robot() puts it back.
        # Also as someone who has already interacted (js/automated.js holds counts until a real press; the flows press by
        # script, which isn't one).
        self.as_person()
        self.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": self.OUTSIDE})
        if os.environ.get("FLOW_PRODUCTION") == "1":
            self.as_production()
        # The device's light or dark (FLOW_SCHEME=light or dark), as a phone or laptop set to it: serious mode follows it
        # until a choice (Hillel, 2026-11-17: "Auto everywhere, calm"). Dark unless asked, the look every flow was written
        # against; the gate runs the flows that care under both.
        self.scheme(os.environ.get("FLOW_SCHEME", "dark"))
        # Nine in the morning, whenever the flows run: the home's first painting follows the visitor's clock (App/Support/Site/GamePreload).
        self.hour_pin = None
        self.hour(int(os.environ.get("FLOW_HOUR", "9")))
        self.step = 0
        # Substrings of console errors this journey causes on purpose. Without a server, the
        # app's start-up calls (the catalogue, the account, coming soon, Admin > Live's heartbeat) are 404s, all handled.
        self.expected_errors = ["404 (Not Found) " + self.base + "/api/templates", "404 (Not Found) " + self.base + "/api/account", "404 (Not Found) " + self.base + "/api/auth/config", "404 (Not Found) " + self.base + "/api/boards/daily", "404 (Not Found) " + self.base + "/api/live/beat",
                                # The beginner course's recorded voices, asked for by every one of its lessons.
                                "404 (Not Found) " + self.base + "/api/courses/stackapella-course/clips", "404 (Not Found) " + self.base + "/api/courses/vibrato/clips"]

    # What can stop a song from outside the page, and when: the page hidden, the sound's own clock, the Mac's Pause. Said when a flow fails (2026-12-28: four flights
    # had paused by themselves, and nothing said why).
    OUTSIDE = """window.__outside = []; { const say = (what) => window.__outside.push(`${(performance.now() / 1000).toFixed(1)} s ${what}`);
        document.addEventListener('visibilitychange', () => say(document.visibilityState), true);
        const { info } = console; // what the page put down as no fault, such as a browser that makes no video
        console.info = (...told) => { say(`said "${told.map((one) => (one?.message ? `${one.name}: ${one.message}` : String(one))).join(' ').slice(0, 160)}"`); return info(...told); };
        const start = globalThis.MediaRecorder?.prototype.start;
        if (start) MediaRecorder.prototype.start = function (...how) { let bytes = 0; this.addEventListener('dataavailable', ({ data }) => (bytes += data.size)); this.addEventListener('error', ({ error }) => say(`a recording failed, ${error?.name}`)); this.addEventListener('stop', () => say(`a recording of ${bytes} bytes`)); return start.apply(this, how); };
        const known = new WeakSet(); const { resume } = AudioContext.prototype;
        AudioContext.prototype.resume = function () { if (!known.has(this)) { known.add(this); this.addEventListener('statechange', () => say(`sound ${this.state}`)); } return resume.call(this); };
        const set = globalThis.MediaSession?.prototype.setActionHandler;
        if (set) MediaSession.prototype.setActionHandler = function (action, handler) { return set.call(this, action, handler && ((...told) => { say(`the Mac's ${action}`); return handler(...told); })); }; }"""

    PERSON = "Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false, configurable: true }); window.__stackapellaPerson = true;"

    def as_person(self):
        """From the next page on: a person's browser, who has interacted (js/automated.js sends their counts at once)."""
        self.person = self.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": self.PERSON})["identifier"]
        return self

    def as_production(self, choir="fresh"):
        """From the next page on, every switch as it stands on the live site (js/api-mock.js, "As production"): for a picture of
        the app, and for a check of what people really see. FLOW_PRODUCTION=1 runs any flow so. The examples'
        AI choir, ready to hear, would put its notice on every screen: there's none, unless `choir` is ''."""
        if BROWSER == "chrome":
            self.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": f"try {{ sessionStorage.setItem('stackapella.mockProduction', '1'); if (sessionStorage.getItem('stackapella.mockChoirState') === null) sessionStorage.setItem('stackapella.mockChoirState', '{choir}'); }} catch (e) {{}}"})
        return self

    def path_offered(self, had=True):
        """From the next page on, One path's offer has had its three days (js/one-path.js OFFER_DAYS): for a journey about Home as
        it is past week one without the plan. Its own journey is one_path.py. `had` False: it's still to come (again)."""
        if not had:
            self.chrome.send("Page.removeScriptToEvaluateOnNewDocument", {"identifier": self.path_days})
            return self.run("localStorage.removeItem('stackapella.onePathShownDays')")
        self.path_days = self.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": """try { const day = (n) => { const at = new Date(Date.now() - n * 86400000);
            return new Date(at - at.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
            localStorage.setItem('stackapella.onePathShownDays', JSON.stringify([day(5), day(4), day(3)])); } catch { /* a page with no storage has no Home either */ }"""})["identifier"]
        return self

    def as_robot(self):
        """From the next page on, navigator.webdriver is true again: a crawler's visit, as js/automated.js sees it."""
        self.chrome.send("Page.removeScriptToEvaluateOnNewDocument", {"identifier": self.person})
        return self

    def scheme(self, value):
        """From now on the device prefers `value` ('light' or 'dark'; '' is the browser's own), on this page and the next."""
        if BROWSER == "chrome":
            self.chrome.send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-color-scheme", "value": value or ""}]})
        return self

    def hour(self, value):
        """From the next page on it's `value` o'clock for the painted pages (0 to 23; None is the machine's own clock)."""
        if BROWSER == "chrome":
            if self.hour_pin:
                self.chrome.send("Page.removeScriptToEvaluateOnNewDocument", {"identifier": self.hour_pin})
            self.hour_pin = None if value is None else self.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": f"window.__stackapellaHour = {value};"})["identifier"]
        return self

    def go(self, path, wait=None):
        self.chrome.goto(self.base + path, wait)
        return self

    def mic_checked(self):
        """Marks this browser's mic as heard (the mic check, js/mic-check.js, comes up the first time
        anything needs the mic): for journeys about something else."""
        return self.run("""const a = await import('/js/audio.js'); const had = !!a.audio.mic; await a.openMic();
            (await import('/js/mic-check.js')).rememberMic(); if (!had) a.closeMic();""")

    def js(self, expression):
        """Evaluates `expression` in the page and returns its JSON value. It may use `await`, so
        `(await import('/js/audio.js')).engine` reaches the app's own module instances."""
        return self.chrome.evaluate(f"(async () => ({expression}))()")

    def run(self, statements):
        """Runs JavaScript statements in the page (they may use await); returns nothing."""
        self.chrome.evaluate(f"(async () => {{ {statements} }})()")
        return self

    def type(self, selector, text):
        """Types `text` into the field `selector` (sets its value and tells Vue)."""
        return self.run(f"const el = document.querySelector({json.dumps(selector)}); el.value = {json.dumps(text)}; el.dispatchEvent(new Event('input', {{ bubbles: true }}));")

    def wait(self, condition, timeout=20, what=None):
        """Polls `condition` until it's true. It may be (or end in) a promise: its value is what counts,
        so `x && loadIt().then((v) => v.ok)` waits for `v.ok` (a promise itself is always truthy)."""
        deadline = time.time() + timeout
        while time.time() < deadline:
            try:
                # Each poll capped, so a promise that never settles fails at `timeout` instead of hanging.
                if self.js(f"!!(await Promise.race([({condition}), new Promise((r) => setTimeout(() => r(false), 5000))]))"):
                    return self
            except RuntimeError:
                pass
            time.sleep(0.1)
        raise AssertionError(f"[{self.name}, {self.size}] timed out waiting for {what or condition}")

    def song_settings(self):
        """The studio's song settings: the gear, or the phone's More menu."""
        self.run("const words = (await import('/js/i18n.js')).t('studio.menu.settings'); [...document.querySelectorAll('#app header button')].find((b) => [b.textContent.trim(), b.getAttribute('aria-label')].includes(words)).click()")

    def wait_text(self, text, timeout=20):
        # A title may stand on two lines (its last words apart): any run of white space reads as one space.
        return self.wait(f"document.body.innerText.replace(/\\s+/g, ' ').includes({json.dumps(' '.join(text.split()))})", timeout, f'the text "{text}"')

    def click(self, text, selector="button, a, [role=button], [role=radio], summary, label", timeout=5):
        """Clicks the first visible, enabled element of `selector` whose text or aria-label is `text`,
        waiting up to `timeout` seconds for it: a button that renders or enables a moment late (a slower
        phone run's Continue) is clicked, not failed on."""
        deadline = time.time() + timeout
        while True:
            if self._click_now(text, selector):
                return self
            if time.time() >= deadline:
                raise AssertionError(f'[{self.name}, {self.size}] no button or link "{text}"')
            time.sleep(0.1)

    def _click_now(self, text, selector):
        return self.js(f"""(() => {{
            const want = {json.dumps(text)}.toLowerCase();
            const visible = (el) => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
            const named = (el) => [el.innerText, el.getAttribute('aria-label'), el.title].filter(Boolean).map((s) => s.trim().toLowerCase());
            const el = [...document.querySelectorAll({json.dumps(selector)})].find((e) => visible(e) && !e.disabled && named(e).some((n) => n === want))
                ?? [...document.querySelectorAll({json.dumps(selector)})].find((e) => visible(e) && !e.disabled && named(e).some((n) => n.includes(want)));
            if (!el) return false;
            el.click();
            return true;
        }})()""")

    def go_on(self):
        """Clicks a lesson's way on (Continue, Finish, or "Turn on my mic" before the note step), once
        it's there: a lesson an experiment varies waits up to 1.5 s for its arm (js/experiments.js)."""
        self.wait("document.querySelector('[data-go-on]:not(:disabled)')", what="the way on")
        self.run("document.querySelector('[data-go-on]:not(:disabled)').click()")
        return self

    def click_t(self, key, values=None):
        """Clicks the button whose words are t(key) in the page's language, so a flow works in
        the pseudo-language (and any other) as it does in English."""
        # A lesson's main button names what comes next (the UX review, item 5b: Try it, Sing it, On to recording), so a
        # flow's Continue in a lesson presses that button by its hook; elsewhere Continue is found by its words.
        if key == "course.continue" and self.js("(() => { const b = document.querySelector('[data-go-on]'); return !!b && !!b.getClientRects().length; })()"):
            # As click() does, a moment for it to enable (a slower phone's take).
            self.wait("document.querySelector('[data-go-on]') && !document.querySelector('[data-go-on]').disabled", timeout=5, what="the lesson's main button")
            self.run("document.querySelector('[data-go-on]').click()")
            return self
        label = self.js(f"(await import('/js/i18n.js')).t({json.dumps(key)}, {json.dumps(values or {})})")
        return self.click(label)

    KEYS = {"Enter": (13, "\r"), "Escape": (27, ""), "Tab": (9, ""), " ": (32, " "), "n": (78, "n"), "m": (77, "m"), "r": (82, "r"), "ArrowLeft": (37, ""), "ArrowUp": (38, ""), "ArrowRight": (39, ""), "ArrowDown": (40, "")}

    def sing_view(self, view):
        """Sing's view (words, notes or staff), chosen on Sing's header (Hillel, 2026-11-22)."""
        self.wait("document.querySelector('[data-ui=view-switch]')", what="Sing's Words / Notes / Staff")
        self.run(f"document.querySelector('[data-sing-view={view}]').click()")
        return self.wait(f"document.querySelector('[data-sing-view={view}]').getAttribute('aria-pressed') === 'true'", what=f"the {view} view")

    def press(self, key):
        """Presses a key for real (the browser's own input, so Enter activates the focused button)."""
        code, text = self.KEYS[key]
        name = "Space" if key == " " else key
        for kind in ("keyDown", "keyUp"):
            params = {"type": kind, "key": key, "code": name, "windowsVirtualKeyCode": code, "nativeVirtualKeyCode": code}
            if kind == "keyDown" and text:
                params["text"] = text
            self.chrome.send("Input.dispatchKeyEvent", params)
        # A real key press can leave headless Chrome's page "hidden", which pauses animation frames.
        self.chrome.send("Page.bringToFront")
        return self

    def no_sideways(self, where):
        """The page doesn't scroll sideways (Hillel: the take's review scrolled left and right on his phone)."""
        over = self.js("document.documentElement.scrollWidth - document.documentElement.clientWidth")
        # A box that scrolls up and down scrolls sideways too when a child is too wide (overflow-x
        # follows overflow-y): Sing's screens scroll inside such boxes, not the page. Rows meant to
        # scroll sideways hide their scrollbar ([scrollbar-width:none]) or say so (data-scrolls-sideways), and are left out.
        inner = self.js("""[...document.querySelectorAll('body *')].filter((e) => { const cs = getComputedStyle(e);
            return ['auto', 'scroll'].includes(cs.overflowX) && cs.scrollbarWidth !== 'none' && !('scrollsSideways' in e.dataset) && e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0; })
            .map((e) => `${e.tagName.toLowerCase()}.${[...e.classList].slice(0, 5).join('.')} by ${e.scrollWidth - e.clientWidth}px`)""")
        if inner:
            raise AssertionError(f"[{self.name}, {self.size}] {where} has a box scrolling sideways: {inner[:4]}")
        if over > 0:
            wide = self.js("""(() => { const w = document.documentElement.clientWidth;
                return [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > w + 1).slice(-5)
                    .map((e) => `${e.tagName.toLowerCase()}.${[...e.classList].slice(0, 5).join('.')} to ${Math.round(e.getBoundingClientRect().right)}`); })()""")
            raise AssertionError(f"[{self.name}, {self.size}] {where} scrolls sideways by {over}px: {wide}")
        return self

    def shot(self, label):
        SHOTS.mkdir(exist_ok=True)
        self.step += 1
        path = SHOTS / f"{self.name}-{self.size}-{self.step:02d}-{label}.png"
        time.sleep(0.3)
        self.chrome.screenshot(str(path))
        return self

    def close(self):
        self.chrome.close()
        errors = [e for e in self.chrome.errors if "favicon" not in e and not any(x in e for x in self.expected_errors)]
        if errors:
            raise AssertionError(f"[{self.name}, {self.size}] page errors: {errors}")


def once_more_if_chrome_dies(what, attempt):
    """Runs attempt(), and once more on a fresh Chrome if Chrome itself died under it (cdp.ChromeDied: the machine's
    doing, as on 2026-11-12 at a load near 200, never the page's). Said in the log; a second death fails. `attempt`
    starts its own Chrome and keeps what it finds to itself until it ends, so a dead first try leaves nothing behind."""
    try:
        return attempt()
    except ChromeDied as error:
        print(f"again {what}: {str(error).splitlines()[0]}; once more on a fresh Chrome", flush=True)
        return attempt()


def run(name, journey, sizes=("phone", "desktop")):
    """Runs `journey(flow)` at each size against the server in argv[1]; exits 1 on a failure."""
    base = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8081"
    failed = False
    # FLOW_SIZES=small,phone runs other sizes (a small phone, 375 x 667, isn't run by default).
    sizes = os.environ.get("FLOW_SIZES", ",".join(sizes)).split(",")
    for size in sizes:
        label = size
        for last_try in (False, True):
            flow = Flow(base, size, name)
            try:
                journey(flow)
                flow.close()
                print(f"ok   {name} ({label})")
                break
            except ChromeDied as error:
                flow.chrome.close()
                if not last_try:
                    # The browser went, not the app: this size once more on a fresh Chrome (once_more_if_chrome_dies).
                    print(f"again {name} ({label}): {str(error).splitlines()[0]}; once more on a fresh Chrome", flush=True)
                    continue
                failed = True
                print(f"FAIL {name} ({label}): {error}")
            except Exception as error:  # report every size, then fail
                failed = True
                try:
                    # Where the page was: a screen that stayed up looks the same whether its address moved on or not (kite_guest, 2026-12-25).
                    print(f"     the page: {flow.js('location.pathname + location.search')}", flush=True)
                    kept = flow.js("localStorage.getItem('stackapella.flightFilm')")
                    print(f"     from outside it: {flow.js('(window.__outside ?? []).slice(-14).join(`, `)') or 'nothing'}; now {flow.js('(performance.now() / 1000).toFixed(1)')} s; the video trial: {kept}", flush=True)
                    flow.shot("failed")
                    flow.chrome.close()
                except Exception:
                    pass
                print(f"FAIL {name} ({label}): {error}")
                for message in flow.chrome.errors[-5:]:
                    print(f"     page error: {message[:300]}")
                break
    sys.exit(1 if failed else 0)
