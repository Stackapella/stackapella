"""The AI choir's first take sings with the guide (ai-voice, 2026-12-03, from ai-choir-page's funnel read: failed takes
outnumbered songs made 4 to 1, most "We couldn't follow the tune", and takes with the guide off failed far more): with
headphones, a song's first take starts with the guide on; the singer turns it off, and their choice is kept after that.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import clear_projects  # noqa: E402
from own_choir import tab  # noqa: E402

SESSION = "(await import('/js/stores/session.js'))"
STATE = f"(async () => {{ const {{ session }} = {SESSION}; return {{ guide: session.hearing.recordGuide, noHeadphones: !!session.project?.choir?.noHeadphones }}; }})()"


def journey(f):
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('h1')")
    tab(f, True)
    f.mic_checked()
    f.run("localStorage.setItem('stackapella.clipHeadphones', 'yes')")
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#home-songs [data-song-card]') || document.querySelector('[data-browse-all]')")
    clear_projects(f)
    f.go("/t/amazing-grace/choir", "document.querySelector('[data-choir-agree], [data-choir-start]')")
    f.run("document.querySelector('[data-choir-agree]')?.click()")
    f.wait("document.querySelector('[data-choir-start]')", what="Start singing")
    assert f.js("document.querySelector('[data-headphones-pick]')?.dataset.answer") == "yes", "headphones on"
    f.run("document.querySelector('[data-choir-start]').click()")
    f.wait("document.querySelector('[data-first-note] [data-first-note-usual]')", what="the first-note step")
    f.run("document.querySelector('[data-first-note-usual]').click()")
    f.wait("/^\\/p\\/[\\w-]+\\/sing$/.test(location.pathname)", what="Sing on the choir take")
    f.wait(f"{SESSION}.session.practice?.sing?.way === 'whole'", what="the take's way set")
    first = f.js(STATE)
    assert first == {"guide": True, "noHeadphones": False}, f"the first take, with headphones, sings with the guide: {first}"
    f.shot("first-take-guide")
    # The singer's choice: off, and kept for this song once they've made it.
    f.run(f"{SESSION}.setRecordGuide(false)")
    take = f.js("location.pathname")
    f.run("(await import('/js/router.js')).navigate('/')")
    f.wait("location.pathname === '/'", what="Home")
    f.run(f"(await import('/js/router.js')).navigate({take!r})")
    f.wait(f"location.pathname === {take!r} && {SESSION}.session.practice?.sing?.way === 'whole'", what="the take again")
    again = f.js(STATE)
    assert again["guide"] is False, f"the singer's choice kept after the first take: {again}"

    # Record, headphones chosen on the start screen, yes or no: never asked again, and nothing kept that stops other songs asking.
    for none in (False, True):
        f.run(f"""const {{ session, startRecording }} = {SESSION}; session.project.choir.noHeadphones = {str(none).lower()};
            sessionStorage.removeItem('stackapella.headphones'); localStorage.removeItem('stackapella.headphones.never'); localStorage.setItem('stackapella.route', 'wired');
            const a = await import('/js/audio.js'); await a.unlock(); a.engine.setLoopback(true); a.chooseRoute('{"wired" if none else "speakers"}');""")
        f.wait("document.querySelector('[data-record-disc], [data-choir-record]')", what="Record")
        f.run("document.querySelector('[data-record-disc], [data-choir-record]').click()")
        f.wait("document.querySelector('[data-recording-stage]') || document.querySelector('[data-headphones]')", what="the take")
        assert not f.js("!!document.querySelector('[data-headphones]')"), "headphones asked a second time"
        assert f.js("sessionStorage.getItem('stackapella.headphones')") is None, "the answer kept for every song"
        assert f.js("(await import('/js/audio.js')).audio.route") == "wired", "the device's own setting was changed, or headphones weren't believed"
        f.run(f"await {SESSION}.finishRecording({{ interrupted: true }})")
        f.wait("!document.querySelector('[data-recording-stage]')", what="the take stopped")
    sent = f.js("(async () => { (await import('/js/usage.js')).send(); return (globalThis.countsSent ?? []).flatMap((b) => b.events.map((e) => e.kind)); })()")
    assert sent.count("oc_step:take") == 1 and sent.count("oc_step:ready") <= 1, f"a take counted once a day, after the note step: {[k for k in sent if k.startswith('oc_')]}"


if __name__ == "__main__":
    run("own_choir_guide_first", journey)
