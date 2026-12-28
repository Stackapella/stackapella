"""A shared flight's page (docs/fly-replay-plan.md, step 2), against the real server (API=http://127.0.0.1:8000 tool/flows.sh
flight_page_integration): a painting and one button, then the voice with the plane flown to it, kept together; held, on again, started over, to
the stars it was shared with and the way on. Play pressed before the picture is there: the voice waits for it, though not for ever, and the picture then
moves by itself, even where the browser asks for no frame. The drawing runs only while something moves: not before Play, not while it's held, not long after the
end. The page without its picture still sings, and without its script the browser's own player does. A version 1 flight, kept for good
(tests/fixtures/flight-v1.json): it always plays, with its own rings. The share is made in the database, its sound a plain tone.

It writes to a database, so it only ever uses the server of the checkout it's in (SERVER below): no FLOW_SERVER, no default to another
worktree's. Borrowing one (accounts_integration's LOG, share_page_integration's SERVER) puts test accounts in someone else's database.
"""
import json
import subprocess
import sys
import tempfile
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import SIZES, run  # noqa: E402
from kite_paper import no_seams  # noqa: E402
from kite_watch import turned  # noqa: E402

SERVER = Path(__file__).resolve().parents[3] / "server"  # this checkout's own, whatever else runs: never another's database
FLIGHT = SERVER.parent / "web/tests/fixtures/flight-v1.json"
PHASE = "document.querySelector('[data-flight]')?.dataset.flight"
AT = "document.querySelector('[data-audio]').currentTime"
CARD = "document.querySelector('[data-end] > .fly-sheet')"
TALLY = "document.querySelector('[data-end] [data-tally]')"
SHOWN = "(name) => { const el = document.querySelector(`[data-${name}]`); return !!el && getComputedStyle(el).display !== 'none'; }"
# How many frames the page asks for: what draws when nothing moves would drain a phone.
COUNTED = "(() => { const ask = window.requestAnimationFrame.bind(window); window.drawn = 0; window.requestAnimationFrame = (then) => ask((time) => { window.drawn += 1; then(time); }); })()"


def tinker(code):
    done = subprocess.run(["php", "artisan", "tinker", "--execute", code], cwd=SERVER, check=True, capture_output=True, text=True)
    return done.stdout.strip().splitlines()[-1].strip()


def switch(value, flag):
    """The switch `flag` for everyone, put to `value`; answers what it was."""
    return tinker(f"$was = App\\Models\\Flag::query()->where('name', '{flag}')->value('value') ?? 'off'; App\\Models\\Flag::query()->updateOrCreate(['name' => '{flag}'], ['value' => '{value}']); echo $was;")


def frames(f, seconds=1.0):
    return f.js(f"(async () => {{ const from = window.drawn; await new Promise((r) => setTimeout(r, {seconds * 1000})); return window.drawn - from; }})()")


def on_its_side(f, *names):
    """A phone on its side: each of these whole on the screen with nothing scrolled, under the site's bar (css/flight.css)."""
    if f.size != "phone":
        return
    try:
        for width, height in ((844, 390), (667, 375)):
            f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": height, "deviceScaleFactor": 1, "mobile": True})
            f.run("scrollTo(0, 0); await new Promise((r) => setTimeout(r, 400))")
            out = f.js(f"""(() => {{ const bar = document.querySelector('.s-top').getBoundingClientRect().bottom;
                return {json.dumps(names)}.filter((name) => {{ const r = document.querySelector(name).getBoundingClientRect();
                    return !r.height || r.top < bar || r.left < 0 || r.bottom > innerHeight || r.right > innerWidth; }}); }})()""")
            assert out == [], f"{width} x {height}: not whole on the screen: {out}"
            small = f.js("[...document.querySelectorAll('[data-play], [data-end] button, [data-end] a')].filter((b) => b.offsetHeight && b.offsetHeight < 44).length")
            assert small == 0, f"{width} x {height}: {small} buttons too small"
            f.shot(f"side-{width}-{names[0].strip('[]')}")
    finally:
        width, height, mobile = SIZES[f.size]
        f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": height, "deviceScaleFactor": 1, "mobile": mobile})
        f.run("await new Promise((r) => setTimeout(r, 400))")


def told_clear(f):
    """What went wrong stands clear of Play, the title and the way on, whole on the screen, at every size, by day and by night, and in Spanish."""
    spanish = json.loads((SERVER / "lang/es/sharing.json").read_text())
    said = {"en": f.js("document.querySelector('[data-note]').textContent"), "es": spanish["Couldn't play this. Try again."]}
    assert said["en"] == "Couldn't play this. Try again.", said
    sizes = ((390, 844), (320, 568), (844, 390), (667, 375), (568, 320)) if f.size == "phone" else ((1440, 900), (1280, 640), (820, 1180))
    try:
        for width, height in sizes:
            f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": height, "deviceScaleFactor": 1, "mobile": f.size == "phone"})
            for lang, words in said.items():
                for scheme in ("light", "dark"):
                    f.scheme(scheme)
                    f.run(f"document.querySelector('[data-note]').textContent = {json.dumps(words)}; scrollTo(0, 0); await new Promise((r) => setTimeout(r, 400))")
                    got = f.js("""(() => { const of = (name) => document.querySelector(name)?.getBoundingClientRect(), note = of('[data-note]'), bar = of('.s-top');
                        const near = ['.fs-ring', '.fs-play', '.fs-name', '[data-cover] .fs-way'].filter((name) => { const r = of(name); return r?.width && note.left < r.right + 4 && r.left < note.right + 4 && note.top < r.bottom + 4 && r.top < note.bottom + 4; });
                        const look = getComputedStyle(document.querySelector('[data-note]')); const el = document.querySelector('[data-note]');
                        return { near, whole: note.top >= bar.bottom && note.left >= 0 && note.right <= innerWidth && note.bottom <= innerHeight && el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth, ink: look.color, paper: look.backgroundColor, box: [note.left, note.top, note.right, note.bottom].map(Math.round) }; })()""")
                    assert got["near"] == [] and got["whole"], f"{width} x {height}, {lang}, {scheme}: what went wrong touches something, or isn't whole: {got}"
                    assert got["ink"] == "rgb(58, 43, 40)" and got["paper"].startswith("rgb(25"), f"dark words on their own paper, by day and by night: {got}"
                f.shot(f"told-{width}-{lang}")
    finally:
        width, height, mobile = SIZES[f.size]
        f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": height, "deviceScaleFactor": 1, "mobile": mobile})
        f.scheme("")
        f.run(f"document.querySelector('[data-note]').textContent = {json.dumps(said['en'])}; await new Promise((r) => setTimeout(r, 400))")


def moves(f, times=4):
    """Whether the sky moves by itself: `times` looks at its upper half, over the plane's own card and words, no two the same."""
    seen = []
    for _ in range(times):
        box = f.js("(({ left, top, width, height }) => ({ x: left + scrollX, y: top + scrollY, width: width - 120, height: height * 0.6, scale: 1 }))(document.querySelector('[data-sky]').getBoundingClientRect())")
        seen.append(f.chrome.send("Page.captureScreenshot", {"format": "png", "clip": box})["data"])
        f.run("await new Promise((r) => setTimeout(r, 700))")
    return len(set(seen)) == times


# What was there when the sound first moved, and how the wait's progress went.
HEARD = f"""(() => {{ window.wait = []; const root = document.querySelector('[data-flight]'); const audio = document.querySelector('[data-audio]');
    audio.addEventListener('timeupdate', () => {{ if (audio.currentTime > 0) window.heard ??= {{ drawn: root.hasAttribute('data-drawn'), painting: root.querySelector('picture').style.opacity }}; }});
    const look = () => {{ const bar = document.querySelector('[data-waits]'); if (bar) window.wait.push(+bar.getAttribute('aria-valuenow')); if (!window.heard) setTimeout(look, 30); }}; look(); }})()"""


def before_the_picture(f, page):
    # Pressed at once: answered at once, silent until the picture is there, and the two begin together. Nobody touches it again.
    f.go(page + "?early=1", f"{PHASE} === 'ready' && ({SHOWN})('play')")
    assert not f.js("document.querySelector('[data-flight]').hasAttribute('data-drawn')"), "its picture was there before Play could be pressed"
    f.run(HEARD)
    # Pressed before the page's own script has come, the tap is kept and answered as it does (82d5306aa): what's looked at is the very moment it's answered.
    answered = f.js(f"(async () => {{ const root = document.querySelector('[data-flight]'); const said = new Promise((done) => new MutationObserver(() => done([{PHASE}, document.querySelector('[data-waits]')?.checkVisibility() ?? false])).observe(root, {{ attributeFilter: ['data-flight'] }})); document.querySelector('[data-play]').click(); return Promise.race([said, new Promise((r) => setTimeout(() => r(['never answered', false]), 3000))]); }})()")
    assert answered == ["opening", True], f"Play is answered at once, and a screen reader told of the wait: {answered}"
    assert f.js(f"{PHASE} !== 'opening' || document.activeElement.hasAttribute('data-waits')"), "a screen reader isn't told of the wait"
    f.run("await new Promise((r) => setTimeout(r, 900))")
    if f.js(PHASE) == "opening":
        assert f.js(AT) == 0 and not f.js(f"({SHOWN})('cover')"), "a sound before its picture, or the card still over it"
        f.shot("waits")
    f.wait(f"{PHASE} === 'playing' && {AT} > 0.3", timeout=20, what="the voice, with its picture")
    wait = f.js("window.wait")
    assert f.js("window.heard?.drawn") is True, "the sound began without its picture"
    assert wait == sorted(wait), f"the painting went back: {wait}"
    assert not f.js("!!document.querySelector('[data-waits], .fs-waits')"), "the wait is over, and still told"
    f.wait(f"{AT} > 1.5", what="off the grass")
    assert moves(f), "the picture stands still while the voice sings"
    # A browser that asks for no frame though the page is seen: the sound's own word of where it is draws them.
    f.run("window.requestAnimationFrame = () => 0; await new Promise((r) => setTimeout(r, 600))")
    assert f.js(PHASE) == "playing" and moves(f), "the picture stands still where the browser asks for no frame"

    # Longer than anyone should wait (its 11 s, here 0.1): the voice over the whole painting, and the picture joins it.
    hurried = f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": "(() => { const wait = window.setTimeout.bind(window); window.setTimeout = (then, ms, ...more) => wait(then, ms === 11000 ? 100 : ms, ...more); })()"})["identifier"]
    f.go(page + "?slow=1", f"{PHASE} === 'ready' && ({SHOWN})('play')")
    f.chrome.send("Page.removeScriptToEvaluateOnNewDocument", {"identifier": hurried})
    f.run(HEARD)
    f.run("document.querySelector('[data-play]').click()")
    f.wait(f"{PHASE} === 'playing' && window.heard", what="the voice alone")
    assert f.js("window.heard") == {"drawn": False, "painting": "1"}, "the voice alone, over the whole painting"
    f.wait("document.querySelector('[data-flight]').hasAttribute('data-drawn')", timeout=60, what="the picture, come late")
    f.wait(f"{AT} > 1.5 && {PHASE} === 'playing'", what="still singing")
    assert moves(f), "the picture that came late stands still"

    # Nothing to draw it with (its files don't come, no WebGL): at once the voice, over the painting.
    f.chrome.send("Network.enable")
    f.chrome.send("Network.setBlockedURLs", {"urls": ["*/kite-watercolor.js"]})
    f.go(page + "?plain-line=1", f"{PHASE} === 'ready' && ({SHOWN})('play')")
    f.run("document.querySelector('[data-play]').click()")
    f.wait(f"{PHASE} === 'playing' && {AT} > 0.3 && document.querySelector('picture').style.opacity === '1'", timeout=8, what="the voice with no picture to be had")
    f.chrome.send("Network.setBlockedURLs", {"urls": []})
    f.chrome.errors[:] = [e for e in f.chrome.errors if "ERR_BLOCKED_BY_CLIENT" not in e]
    blind = f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": "HTMLCanvasElement.prototype.getContext = (get => function (kind, ...more) { return kind.startsWith('webgl') ? null : get.call(this, kind, ...more); })(HTMLCanvasElement.prototype.getContext)"})["identifier"]
    f.go(page + "?blind=1", f"{PHASE} === 'ready' && ({SHOWN})('play')")
    f.run("document.querySelector('[data-play]').click()")
    f.wait(f"{PHASE} === 'playing' && {AT} > 0.3", timeout=8, what="the voice where nothing can be drawn")
    assert not f.js("performance.getEntriesByType('resource').some((file) => /three|kite-watercolor/.test(file.name))"), "files for a picture that can't be drawn"
    f.chrome.send("Page.removeScriptToEvaluateOnNewDocument", {"identifier": blind})


def share(f, email):
    with tempfile.TemporaryDirectory() as folder:
        sound = Path(folder) / "voice.m4a"
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "sine=frequency=220:sample_rate=48000:duration=39", "-ac", "1", "-c:a", "aac", "-b:a", "48k", str(sound)], check=True)
        return tinker(f"""
            $u = App\\Models\\User::factory()->create(['email' => '{email}', 'name' => 'Ana Ruiz', 'adult_confirmed_at' => now(), 'birth_month' => 5, 'birth_year' => 1990]);
            App\\Models\\FlagUser::query()->forceCreate(['flag' => 'flight_shares', 'user_id' => $u->id]);
            $v = App\\Models\\TemplateVersion::query()->whereHas('template', fn ($q) => $q->where('slug', 'amazing-grace'))->latest('version')->firstOrFail();
            $h = App\\Models\\Harmony::factory()->create(['project_id' => null, 'user_id' => $u->id, 'title' => 'Amazing Grace', 'template_version_id' => $v->id, 'part_name' => 'Soprano', 'channels' => 1, 'frames' => 48000 * 39,
                'beat_zero_ms' => 1660, 'flight' => json_decode(file_get_contents({json.dumps(str(FLIGHT))}), true), 'tracks' => [['name' => 'Soprano', 'color' => '#e4a94b', 'peaks' => base64_encode(str_repeat(chr(180), 600))]]]);
            Illuminate\\Support\\Facades\\Storage::disk('private')->put($h->audio_key, file_get_contents({json.dumps(str(sound))}));
            Illuminate\\Support\\Facades\\Storage::disk('private')->put($h->card_key, 'jpg');
            app(App\\Support\\Sharing\\HarmonyFiles::class)->sync($h);
            echo $h->public_id;""")


def journey(f):
    email = f"flight-page-{f.size}-{int(time.time())}@example.com"
    page = f"/h/{share(f, email)}"
    rings = json.loads(FLIGHT.read_text())["rings"]
    try:
        counted = f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": COUNTED})["identifier"]
        f.go(page, f"{PHASE} === 'ready' && ({SHOWN})('play')")
        assert f.js("document.querySelector('h1').textContent.trim()") == "Amazing Grace"
        assert "Ana Ruiz" in f.js("document.querySelector('[data-cover]').innerText")
        assert not f.js(f"({SHOWN})('audio')"), "the browser's own player is still there beside ours"
        f.no_sideways("the flight's page")
        f.shot("cover")
        f.wait("document.querySelector('[data-flight]').hasAttribute('data-drawn')", timeout=60, what="its country, painted while the page is read")
        f.shot("cover-painted")
        f.run("await new Promise((r) => setTimeout(r, 3000))")  # it washes in over bare paper first (js/flight-wash.js, 2.2 s)
        assert frames(f) == 0, "it draws while nothing moves"
        on_its_side(f, "h1", "[data-play]")

        f.run("document.querySelector('[data-play]').click()")
        f.wait(f"{PHASE} === 'playing' && {AT} > 0.2", what="the voice")
        f.wait(f"{AT} > 7", timeout=20, what="a phrase of it")
        assert f.js("document.querySelector('[data-words] [data-word=now]')?.offsetWidth > 0"), "the word being sung"
        f.shot("flying")
        f.run("document.querySelector('[data-toggle]').click()")
        f.wait(f"{PHASE} === 'paused'", what="held")
        held = f.js(AT)
        assert frames(f) == 0 and f.js(AT) == held, "held, and nothing drawn"
        turned(f, "held", bar=60)  # css/flight.css, `.fs-page`
        assert f.js(AT) == held, "turning it moves nothing on"
        small = f.js("[...document.querySelectorAll('[data-controls] button')].filter((b) => { const r = b.getBoundingClientRect(); return r.height < 44 || r.width < 44 || !b.getAttribute('aria-label'); }).length")
        assert small == 0, f"{small} buttons too small, or with no name"
        f.run("document.querySelector('[data-toggle]').click()")
        f.wait(f"{PHASE} === 'playing' && {AT} > {held} + 0.5", what="on it goes")
        for says, x, y in (("paused", 0.3, 0.62), ("playing", 0.5, 0.5)):  # the whole picture is the button, as in any video
            f.run(f"document.elementFromPoint(innerWidth * {x}, innerHeight * {y}).click()")
            f.wait(f"{PHASE} === '{says}' && (document.querySelector('[data-held]').offsetWidth > 80) === {'true' if says == 'paused' else 'false'}", what=f"{says} by a tap on the picture")
        f.run("document.querySelector('[data-controls] [data-again]').click()")
        f.wait(f"{PHASE} === 'playing' && {AT} < 2", timeout=60, what="started over")
        # To its end: what the share says was caught.
        f.wait(f"{PHASE} === 'done'", timeout=60, what="the end")
        said = f"{rings.count('c')} of {len(rings)} rings"
        assert f.js("document.activeElement.textContent.trim()") == said, "a screen reader is told at once"
        # The rings are counted on the end card itself, small, its stars filling (js/flight-one-paper.js): nobody's to press until it's whole, and nothing jumps.
        f.wait(f"document.querySelector('[data-end]').inert && getComputedStyle(document.querySelector('[data-end]')).opacity === '1' && Number({TALLY}.textContent) >= 4", timeout=8, what="counting, on the small card")
        first = f.js(f"[Number({TALLY}.textContent), {CARD}.getBoundingClientRect().top, {CARD}.getBoundingClientRect().width, getComputedStyle(document.querySelector('[data-end] [data-late]')).opacity]")
        f.shot("counting")
        assert first[0] <= rings.count("c") and first[3] == "0", f"the card counting: {first}"
        f.wait("document.activeElement.hasAttribute('data-again')", timeout=8, what="the end card after the last ring, with the focus")
        f.run("await new Promise((r) => setTimeout(r, 300))")
        whole = f.js(f"[document.querySelector('[data-stars]').textContent.trim(), {CARD}.getBoundingClientRect().width, document.querySelector('[data-end]').inert, document.querySelector('[data-end]').childElementCount, document.querySelectorAll('[data-end] [data-paint]').length]")
        assert whole[0] == said and whole[1] > first[2] * 1.3 and whole[2:4] == [False, 2] and 1 <= whole[4] <= 3, f"the card whole: {whole}, from {first}"
        f.run("await new Promise((r) => setTimeout(r, 3000))")
        f.no_sideways("its end")
        on_its_side(f, "[data-stars]", "[data-end] [data-again]")
        f.shot("its-stars")
        no_seams(f, "the end card", "[data-end] > .fly-sheet")
        f.run("await new Promise((r) => setTimeout(r, 15500))")  # its END_SECONDS, and a little
        assert frames(f) == 0, "still drawing long after the end"

        # A phone that takes the picture away: heard on, over the painting.
        f.run("document.querySelector('[data-end] [data-again]').click()")
        f.wait(f"{PHASE} === 'playing' && {AT} > 1", timeout=60, what="watched again")
        assert not f.js(f"({SHOWN})('end') || ({SHOWN})('cover')"), "a card over the flight"
        f.run("const c = document.querySelector('[data-sky]'); (c.getContext('webgl2') ?? c.getContext('webgl')).getExtension('WEBGL_lose_context').loseContext()")
        f.wait(f"document.querySelector('[data-sky]').style.opacity === '0' && {AT} > 3", what="heard with no picture")
        f.shot("no-picture")

        before_the_picture(f, page)

        # Into the game with them: only once it's open to everyone, on the cover and after the stars, under their name.
        assert not f.js("!!document.querySelector('[data-sing], [data-fly]')"), "a way into a game a friend can't open"
        opened = {flag: switch("on", flag) for flag in ("flight_shares", "fly_song")}
        try:
            f.go(page + "?open=1", f"{PHASE} === 'ready' && ({SHOWN})('play')")
            ways = f.js("[...document.querySelectorAll('[data-sing], [data-fly]')].map((a) => [a.textContent.trim(), new URL(a.href).pathname + new URL(a.href).search])")
            shared = page.removeprefix("/h/")
            sing = ["Sing harmony with Ana Ruiz", f"/fly-the-song?with={shared}&song=amazing-grace&ref=h-{shared}"]
            assert ways == [sing, sing, ["Fly it yourself", f"/fly-the-song?song=amazing-grace&part=soprano&ref=h-{shared}"]] and not f.js("!!document.querySelector('[data-learn]')"), ways
            f.no_sideways("the way into the game")
            apart = f.js("(() => { const [play, sing, name] = ['[data-play]', '[data-cover] [data-sing]', '.fs-name'].map((one) => document.querySelector(one).getBoundingClientRect()); const over = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; return !over(play, sing) && !over(play, name) && !over(sing, name); })()")
            assert apart, "Play, the way to sing and the title lie over one another"
            on_its_side(f, "[data-cover] [data-sing]", "[data-play]", "h1")
            f.shot("sing")
        finally:
            for flag, was in opened.items():
                switch(was, flag)

        # A voice that couldn't be fetched as the page came (a weak line): Play says so, and once the line is back, Play again plays it.
        f.chrome.send("Network.enable")
        f.chrome.send("Network.setBlockedURLs", {"urls": ["*.m4a*"]})
        f.go(page + "?weak=1", f"{PHASE} === 'ready' && ({SHOWN})('play') && document.querySelector('[data-audio]').networkState === 3")
        f.run("document.querySelector('[data-play]').click()")
        f.wait(f"{PHASE} === 'ready' && ({SHOWN})('note') && ({SHOWN})('play')", timeout=20, what="that it couldn't be played, and Play again")
        f.no_sideways("a voice that won't load")
        f.shot("no-voice")
        told_clear(f)
        assert f.js("document.activeElement.hasAttribute('data-play') && document.activeElement.getAttribute('aria-describedby') === document.querySelector('[data-note]').id"), "the focus isn't on Play, with what went wrong"
        f.chrome.send("Network.setBlockedURLs", {"urls": []})
        f.run("document.querySelector('[data-play]').click()")
        f.wait(f"{PHASE} === 'playing' && {AT} > 0.5 && !({SHOWN})('note')", timeout=20, what="the voice, once the line is back")
        f.chrome.errors[:] = [e for e in f.chrome.errors if "ERR_BLOCKED_BY_CLIENT" not in e]

        # No script: the browser's own player, and everything to read.
        f.chrome.send("Page.removeScriptToEvaluateOnNewDocument", {"identifier": counted})
        f.chrome.send("Emulation.setScriptExecutionDisabled", {"value": True})
        f.chrome.send("Page.navigate", {"url": f.base + page + "?plain=1"})
        time.sleep(1.5)
        f.shot("no-script")
        f.chrome.send("Emulation.setScriptExecutionDisabled", {"value": False})
    finally:
        tinker(f"App\\Models\\User::query()->where('email', '{email}')->first()?->delete(); echo 'gone';")


if __name__ == "__main__":
    run("flight_page_integration", journey)
