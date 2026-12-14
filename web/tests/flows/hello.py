"""Our host's hello (docs/human-voice-plan.md, task C; js/components/hear-first.js) on lesson 1's first screen, Hear it
first. Play gives the hello when it's recorded, in the language and ready, then the chord by itself; until it's pressed the screen is the
same either way, and playing it moves nothing. Its captions are read out, with Skip beside them, which goes on to the chord.
Beginner unit 1's clips were held until their switch (js/unit1-voices.js, on since 2026-12-14); ?hello=1 opens Hear it first. The mic's button is there throughout, and pressing it ends the hello before anything listens. Both skins.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from first_week_a11y import checked  # noqa: E402
from flow import run  # noqa: E402
from mic2 import NOT_ASKED, t  # noqa: E402
from voice_clips import prepare  # noqa: E402

SLOT = "stackapella-course.hello"
SAY = "Hey. This can feel a bit silly, so I'll go first. Ooo. That's mine. Yours is next: any easy note, high or low. And don't worry, I can't hear you. I'm a recording."
CARD = "document.querySelector('[data-hear-first]')"
SAYING = f"{CARD}.dataset.saying !== undefined"
CHORD = f"{CARD}.dataset.playing === 'true' && {CARD}.dataset.saying === undefined"
PLACES = "JSON.stringify(['[data-hear-first]', '[data-mic2-tip]', '[data-cant-sing-open]', '[data-go-on]'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [s, Math.round(r.top), Math.round(r.height)]; }))"
MIC = "(() => { const b = document.querySelector('[data-go-on]'); const r = b.getBoundingClientRect(); return !b.disabled && r.height > 0 && document.elementFromPoint(r.left + r.width / 2, Math.min(innerHeight - 2, r.top + r.height / 2)) !== null; })()"
VISIT = iter(range(1000))


def open_lesson(f, kind="ok", listed="kept", lang="en", held=False):
    """Lesson 1's first screen on a fresh page. `kind`: the file (ok, broken, slow) or None for nothing recorded; `listed`: the
    clip list is 'kept' from an earlier visit, comes 'late' (after the screen, as a new guest's does), or 'never'."""
    clip = kind and {"slot": SLOT, "url": f"/voice-test/hello-{next(VISIT)}-{kind}", "durationSeconds": 3, "credit": "Sarah K.", "creditHandle": None, "creditStyle": "spoken", "language": "en", "say": SAY, "asked": True}
    f.run("sessionStorage.removeItem('stackapella.lesson.1-comfortable'); localStorage.removeItem('stackapella.voiceClips')")
    f.go(f"/learn?lang={lang}&" + ("hello=0&x=mic2-b" if held else "hello=1"), "document.querySelector('#app header')")
    prepare(f)
    made = json.dumps([clip] if clip else [])
    f.run(f"""window.clipData = null; window.made = {made}; const {{ voices }} = await import('/js/voice-clips.js');
        if ({json.dumps(listed == 'kept')}) voices.lists = {{ 'stackapella-course': window.made }};
        (await import('/js/router.js')).navigate('/learn/1-comfortable');""")
    f.wait(CARD, what="Hear it first")
    f.wait("!document.querySelector('[data-game-title]')", timeout=12, what="the title card gone")
    f.run("await new Promise((r) => setTimeout(r, 900)); window.scrollTo(0, 0)")
    if listed == "late":
        f.run("const { voices } = await import('/js/voice-clips.js'); voices.lists = { 'stackapella-course': window.made }; voices.fresh = { 'stackapella-course': true }; await new Promise((r) => setTimeout(r, 500))")


def press(f, fetch=True):
    """Play, its file in hand first, as a reader's usually is by then: under a loaded test machine the fetch can pass the one
    second Play gives it, and then the chord plays instead (the rule, not a fault)."""
    if fetch:
        f.run("const { voices, voiceFile } = await import('/js/voice-clips.js'); const clip = (voices.lists['stackapella-course'] ?? []).find((c) => c?.slot?.endsWith('.hello')); if (clip) await voiceFile(clip.url).catch(() => {});")
    f.run("document.querySelector('[data-hear-first-play]').click()")


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": NOT_ASKED})
    f.go("/?api=mock&scenario=&as=signedOut", "document.querySelector('#app header')")
    # Nothing recorded, or nothing that may play: the chord, as ever.
    for kind, listed, lang, why in ((None, "kept", "en", "nothing recorded"), ("ok", "never", "en", "no list"), ("broken", "kept", "en", "its file won't load"), ("ok", "kept", "es", "English speech, in Spanish")):
        open_lesson(f, kind, listed, lang)
        if why == "its file won't load":
            f.js("new Promise((r) => setTimeout(r, 600))")
        press(f)
        f.wait(CHORD, timeout=4, what=f"the chord: {why}")
        assert f.js("!document.querySelector('[data-hello-captions]').textContent"), f"captions: {why}"
    # Recorded, and held (only while the switch is: ?hello=0 can't hold them once it's on, 2026-12-14): the chord, and no file fetched.
    if not f.js("(await import('/js/unit1-voices.js')).UNIT_1_VOICES"):
        open_lesson(f, held=True)
        press(f, fetch=False)
        f.wait(CHORD, timeout=4, what="the chord: unit 1's clips are held")
        assert f.js("window.fetched.length") == 0 and not f.js("!!document.querySelector('[data-hello-captions]')"), "held, yet fetched"
    # A slow file: the chord within about a second, never a wait.
    open_lesson(f, "slow", "kept")
    f.run("window.pressed = performance.now(); window.sounded = 0; const look = () => { if (document.querySelector('[data-hear-first]')?.dataset.playing === 'true') window.sounded = performance.now() - window.pressed; else requestAnimationFrame(look); }; document.querySelector('[data-hear-first-play]').click(); look();")
    f.wait(CHORD, timeout=5, what="the chord, the hello being slow")
    waited = f.js("window.sounded")
    assert waited < 2000, f"waited {waited} ms for a slow hello"

    # Recorded, for a new guest whose list comes while they read: the screen is the one with nothing recorded.
    open_lesson(f, None)
    bare, words = f.js(PLACES), f.js(f"{CARD}.innerText")
    open_lesson(f, "ok", "late")
    assert (f.js(PLACES), f.js(f"{CARD}.innerText")) == (bare, words), f"the screen says there's a hello: {f.js(PLACES)} vs {bare}"
    f.shot("before")
    press(f)
    f.wait(SAYING, timeout=5, what="the hello")
    assert f.js("document.querySelector('[data-hello-captions]').textContent") == SAY, "its captions"
    assert f.js("document.querySelector('[data-hello-captions]').getAttribute('role') === 'status' && document.querySelector('[data-hello-captions]').lang === 'en'"), "read out, in English"
    who = f.js("document.querySelector('[data-hello-who]').innerText")
    assert "Sarah" in who and "Sarah K." not in who, f"who's speaking, by first name: {who}"
    assert f.js(PLACES) == bare, f"playing it moved the screen: {f.js(PLACES)} vs {bare}"
    assert f.js(MIC), "the mic's button isn't there while it plays"
    over = f.js("""(() => { const c = document.querySelector('[data-hello-captions]').getBoundingClientRect(); const k = document.querySelector('[data-hello-skip]').getBoundingClientRect(); const card = document.querySelector('[data-hear-first]').getBoundingClientRect();
        const p = document.querySelector('[data-hello-captions]');
        return c.bottom > card.bottom || k.right > card.right || k.bottom > c.top || k.height < 44 || p.scrollHeight > p.clientHeight + 1; })()""")
    assert not over, "the captions and Skip don't fit the card"
    f.no_sideways("the hello")
    f.shot("playing")
    # Then the chord, straight on, as the card said: nothing to press.
    f.wait(CHORD, timeout=15, what="the chord, straight after the hello")
    assert f.js("getComputedStyle(document.querySelector('[data-hear-first] ol')).visibility") == "visible", "the bars are back for the chord"
    f.wait(f"{CARD}.dataset.heard === 'true'", timeout=20, what="the chord heard")
    assert f.js("document.querySelector('[data-hear-first-line]').textContent") == t(f, "mic2.gapLine")
    # Play again: the chord. The hello is said once.
    press(f)
    f.wait(CHORD, timeout=4, what="the chord again")

    # Skip: on to the chord, the focus on Play, by the keyboard alone.
    open_lesson(f)
    f.run("document.querySelector('[data-hear-first-play]').focus()")
    f.press("Enter")
    f.wait(SAYING, timeout=5, what="the hello, from the keyboard")
    f.run("document.querySelector('[data-hello-skip]').focus()")
    f.press("Enter")
    f.wait(f"{CHORD} && document.activeElement === document.querySelector('[data-hear-first-play]')", timeout=4, what="skipped to the chord, the focus on Play")

    # The mic pressed, in the hello or in the chord: everything has stopped before anything listens, and no chord follows.
    for during in ("the hello", "the chord"):
        open_lesson(f, "ok" if during == "the hello" else None)
        press(f)
        f.wait(SAYING if during == "the hello" else CHORD, timeout=5, what=during)
        f.run("""window.stops = 0; window.starts = 0; const start = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { window.starts++; return start.apply(this, a); };
            const get = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = (...a) => { window.stoppedFirst ??= window.stops > 0; window.startsBefore ??= window.starts; return get(...a); }; document.querySelector('[data-go-on]').click()""")
        f.wait("window.stops > 0", timeout=8, what=f"{during} ended by the mic")
        f.wait("window.stoppedFirst !== undefined || !document.querySelector('[data-hear-first]')", timeout=8, what="on to the mic")
        assert f.js("window.stoppedFirst !== false") and not f.js("window.startsBefore > 0"), f"the mic opened over {during}: {f.js('[window.stops, window.startsBefore]')}"

    # The page hidden while it plays: over, and no chord.
    open_lesson(f)
    press(f)
    f.wait(SAYING, timeout=5, what="the hello")
    f.run("Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); await new Promise((r) => setTimeout(r, 400)); delete document.hidden")
    assert f.js(f"{CARD}.dataset.playing") == "false", "it plays on with the page hidden"

    # Left while it plays.
    open_lesson(f)
    press(f)
    f.wait(SAYING, timeout=5, what="the hello")
    f.run("window.stops = 0; (await import('/js/router.js')).navigate('/learn'); await new Promise((r) => setTimeout(r, 500))")
    assert f.js("window.stops") > 0, "it plays on after the lesson's left"

    # Accessible while it plays.
    open_lesson(f)
    press(f)
    f.wait(SAYING, timeout=5, what="the hello")
    checked(f, "the hello")


if __name__ == "__main__":
    run("hello", journey)
