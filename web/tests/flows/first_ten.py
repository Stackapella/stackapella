"""A guest's first ten minutes say what's true (docs/design-rules.md, "Never call a stop optional"), against the mock. Lesson 1's card asks for the mic only where
the browser will: not once it's allowed, and as before where it can't tell. The note found is one short screen. The end says the next lesson opens with a free
account, and that is what's behind its button; the way back there is called what it is, and goes there. Sign-up from there never says optional. Home after it: no tick
over a lesson not sung, the lesson named once, their songs' keeping asked about once, except in part1, whose Home stays as it was in both arms.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402

AUDIO = "(await import('/js/audio.js'))"
GUEST = "/?api=mock&scenario=&as=signedOut"
LESSON = "/learn/1-comfortable"
WALL = "document.querySelector('[data-needs-account]')"
# What the browser says of the mic, by what the flow asks for: `stackapella.testMic` granted, prompt, refuses to say, or has no way to ask.
PERMISSION = """(() => { const says = sessionStorage.getItem('stackapella.testMic'); if (!says) return;
    if (says === 'absent') return Object.defineProperty(navigator, 'permissions', { value: undefined, configurable: true });
    const query = navigator.permissions.query.bind(navigator.permissions);
    navigator.permissions.query = async (d) => { if (d.name !== 'microphone') return query(d); if (says === 'refuses') throw new TypeError('microphone'); return { state: says }; }; })()"""
INSTALL = "(await import('/js/install-prompt.js')).install.prompt = { prompt() {}, userChoice: Promise.resolve({}) };"


def to_the_mic(f, says):
    f.run(f"sessionStorage.setItem('stackapella.testMic', '{says}')")
    f.go(LESSON, "document.querySelector('[data-go-on]')")
    f.wait("document.querySelector('[data-note-card-mic]')", what=f"lesson 1's card, the mic {says}")


def home(f, wait=WALL):
    f.go("/", "document.querySelector('#app header')")
    f.wait(wait, timeout=20, what="Home")
    f.run(INSTALL)
    f.run("await new Promise((r) => setTimeout(r, 1200))")


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": PERMISSION})
    f.go(GUEST, "document.querySelector('#app header')")
    f.mic_checked()

    # The card: what it says of the mic is what the browser does next.
    for says, asks in (("prompt", True), ("refuses", True), ("absent", True), ("granted", False)):
        to_the_mic(f, says)
        go, line = (t(f, "course.mic.turnOn"), t(f, "course.noteCard.mic")) if asks else (t(f, "course.noteCard.go"), t(f, "course.noteCard.stays"))
        f.wait(f"document.querySelector('[data-note-card-mic]')?.textContent.trim() === {json.dumps(line)}", timeout=8, what=f"the mic {says}: {line}")
        assert f.js("document.querySelector('[data-go-on]').textContent.trim()") == go, f"the mic {says}: {f.js('document.querySelector(`[data-go-on]`).textContent')}"
        f.no_sideways(f"the card, the mic {says}")
        f.shot(f"card-{says}")

    # The note found: the note, Finish and another try, nothing the next screen says again.
    f.js(f"{AUDIO}.unlock()")
    f.js(f"{AUDIO}.engine.setLoopback(true)")
    f.go_on()
    f.wait("['listening', 'hearing', 'holding'].includes(document.querySelector('[data-listening]')?.dataset.phase)", what="listening")
    f.js("(await import('/js/creator-audio.js')).hearNotes([{ beat: 0, length: 8, pitch: 57 }], { tempo: 60 })")
    f.wait("document.querySelector('[data-listening]')?.dataset.phase === 'found'", timeout=20, what="the note found")
    f.js(f"{AUDIO}.engine.setLoopback(false)")
    buttons = f.js("[...document.querySelectorAll('main button, main a')].filter((b) => b.getClientRects().length).map((b) => b.textContent.trim()).filter(Boolean)")
    assert t(f, "course.finish") in buttons and t(f, "capture.tryAnother") in buttons, buttons
    assert not [b for b in buttons if "A3" in b] and t(f, "capture.partsMay") not in f.js("document.querySelector('main').innerText"), f"said again before the end: {buttons}"
    f.no_sideways("the note found")
    f.shot("found")

    # The end: hear it, its chord and the parts are here, and the next lesson says what it needs before it's pressed.
    f.go_on()
    f.wait("document.querySelector('[data-next-stops]')", timeout=20, what="what the next lesson needs")
    assert f.js("document.querySelector('[data-next-stops]').textContent.trim()") == t(f, "course.nextNeedsAccount", {"number": 2})
    assert f.js("!!document.querySelector('[data-note-found]') && !!document.querySelector('[data-note-parts]') && !!document.querySelector('[data-disc=play]')"), "the note, the range and the parts"
    way = "document.querySelector('[data-end-sticky] .btn-primary')"
    assert f.js(f"{way}.getAttribute('aria-describedby')") == f.js("document.querySelector('[data-next-stops]').id"), "a screen reader isn't told"
    assert f.js("(() => { const r = document.querySelector('[data-next-stops]').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })()"), "off the screen"
    f.no_sideways("lesson 1's end")
    f.shot("end")
    f.run(f"{way}.click()")
    f.wait(f"location.pathname !== '{LESSON}' && {WALL}", what="the free account, as said")

    # Not right now: the way back is called what it is, and that's where it goes.
    f.run("document.querySelector('[data-wall-not-now]').click()")
    f.wait("document.querySelector('[data-needs-account-not]')", what="the way back")
    assert f.js("document.querySelector('[data-needs-account-not]').textContent.trim()") == t(f, "course.backToCourse")
    f.run("document.querySelector('[data-needs-account-not]').scrollIntoView({ block: 'center' })")
    f.shot("wall-back")
    f.run("document.querySelector('[data-needs-account-not]').click()")
    f.wait("location.pathname === '/learn'", what="the course's map")
    f.shot("back-at-the-course")

    # Sign-up from there: what comes with it, never optional.
    f.go("/learn/1-match", WALL)
    f.run("document.querySelector('[data-needs-account-yes]').click()")
    f.wait("location.pathname === '/signin'", what="sign-up")
    f.wait_text(t(f, "auth.introCourse"))
    assert t(f, "auth.intro") not in f.js("document.body.innerText"), "optional, where it isn't"
    f.no_sideways("sign-up for the course")
    f.shot("sign-up")
    f.go("/signin?mode=signup", "document.querySelector('form input[type=email]')")
    f.wait_text(t(f, "auth.intro"))  # where it is

    # Home, a lesson sung today and the next one still to sing, with a song of theirs here.
    f.go("/", "document.querySelector('#app header')")
    f.run("""const s = await import('/js/stores/projects.js'); const p = await s.createProject({ title: 'A song of mine' });
        await s.savePart({ id: crypto.randomUUID(), projectId: p.id, name: 'Lead', color: '#f59e6b', order: 0, volume: 1, pan: 0, muted: false, solo: false,
            offsetSeconds: 0, frames: 4800, sampleRate: 48000, peaks: [0.2, 0.4], createdAt: Date.now() }, new Float32Array(4800));""")
    home(f)
    text = f.js("document.querySelector('main').innerText")
    assert "✓" not in f.js("[...document.querySelectorAll('[data-plan-mark]')].map((m) => m.textContent).join('')"), "ticked over a lesson not sung"
    said = f.js("[...document.querySelectorAll('[data-plan-step-label], [data-plan-meta], [data-lead-eyebrow], [data-eyebrow-parts]')].map((e) => e.textContent.trim())")
    for words in (t(f, "home.plan.doneToday"), t(f, "home.plan.allDone")):
        assert words not in text and not [s for s in said if words in s], f"{words!r} over a lesson not sung: {said}"
    if f.js("!!document.querySelector('[data-plan-meta]')?.getClientRects().length"):
        assert f.js("document.querySelector('[data-plan-meta]').textContent.trim()") == t(f, "home.plan.lessonsToday", {"count": 1})
    assert not f.js("!!document.querySelector('[data-wall-next]')"), "the next lesson named twice"
    assert not f.js("!!document.querySelector('[data-install]')"), "that their songs are only here, beside the card that keeps them"
    f.no_sideways("Home after lesson 1")
    f.run("scrollTo(0, 0)")
    f.shot("home-after")
    f.run(f"{WALL}.scrollIntoView({{ block: 'center' }})")
    f.shot("home-after-wall")

    # part1: that card is there in either arm, as it was when the comparison began.
    for arm in ("a", "b"):
        f.go(f"/?x=part1-{arm}", "document.querySelector('#app header')")
        home(f, "document.querySelector('[data-fly-card], #home-songs')")
        assert f.js("(await import('/js/experiments/part1.js')).inPart1()"), f"arm {arm} isn't previewed"
        f.wait("document.querySelector('[data-install]')", timeout=10, what=f"arm {arm}'s card")
        assert f.js("document.querySelector('[data-install]').dataset.form") == "songs"


if __name__ == "__main__":
    run("first_ten", journey)
