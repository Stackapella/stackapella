"""A human voice in the lessons (docs/human-voice-plan.md, task A; js/voice-clips.js, components/voice-clips.js): a learn
step's clips, each an extra. None: the step is exactly as it is without. Some, all, a file that fails, a slow one, no list,
offline, Spanish, the mic pressed mid-clip, Skip, the step left, the keyboard alone with the captions read out. Nothing ever
moves the screen, and Continue works throughout. Both skins, in every theme.
"""
import itertools
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from first_song_day1 import sing_note  # noqa: E402
from first_week_a11y import checked  # noqa: E402
from flow import run  # noqa: E402

LESSON = "2-hold"
HARMONY = "stackapella-course.song-harmony"
UNHEARD = "stackapella-course.unheard"
LINE, SUNG = "stackapella-course.unit-2", "stackapella-course.hold"
VOLUNTEER = "stackapella-course.vowels"
SAY = "Let's hold one note, nice and steady. If it wobbles, so does mine."
CARD = "document.querySelector('[data-voice-clips]')"
STATES = "[...document.querySelectorAll('[data-voice-clip]')].map((r) => r.dataset.voiceClip.split('.')[1] + ' ' + r.dataset.state).join(', ')"
# Where everything that isn't the card is: what must not move.
PLACES = "JSON.stringify([...document.querySelectorAll('[data-step-line], [data-step-points], [data-go-on], [data-voice-clips]')].map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height)]; }))"
BOTH = {LINE: "ok", SUNG: "ok"}
VISITS = itertools.count()  # each step's files are its own: a file is fetched once


def clips(files):
    visit = next(VISITS)

    def clip(slot):
        spoken = any(name in slot for name in (".unit-", ".song-", ".unheard"))
        return {"slot": slot, "url": f"/voice-test/{slot.split('.')[1]}-{visit}-{files[slot]}", "durationSeconds": 3, "credit": "Sarah K.", "creditHandle": None, "creditStyle": "spoken" if spoken else "plain",
                "language": "en" if spoken else "any", "say": SAY if spoken else None, "asked": slot != VOLUNTEER}
    return [clip(slot) for slot in files]


def prepare(f):
    """Files that load, fail or are slow; a list that answers with window.clipData or fails; what stops and when."""
    f.run("""const real = window.fetch; window.fetched = [];
        window.fetch = async (url, options) => {
            const path = String(url?.url ?? url);
            if (!path.startsWith('/voice-test/')) return real(url, options);
            window.fetched.push(path);
            if (path.endsWith('-broken')) return new Response('', { status: 404 });
            if (path.endsWith('-slow')) await new Promise((r) => setTimeout(r, 4000));
            return real('/tests/fixtures/guide-44100.m4a');
        };
        const { api } = await import('/js/api.js');
        api.courses.clips.list = async () => { if (window.clipData === null) throw new Error('no list'); return { data: window.clipData }; };
        window.stops = 0; const stop = AudioBufferSourceNode.prototype.stop; AudioBufferSourceNode.prototype.stop = function (...args) { window.stops++; return stop.apply(this, args); };""")


def step(f, files, named=(LINE, SUNG), listed=True):
    """The lesson's first step, naming `named`, with `files` ({ slot: ok | broken | slow }) kept from an earlier visit. Its
    learn card as written: SING2's variant (on since 2026-12-12) opens the lesson by singing, so it's set aside here."""
    made = json.dumps(clips(files))
    f.run(f"""const {{ emptyProgress }} = await import('/js/course.js'); const {{ learning, loadLearning }} = await import('/js/stores/learning.js'); const {{ navigate }} = await import('/js/router.js');
        const {{ voices }} = await import('/js/voice-clips.js');
        navigate('/learn'); await loadLearning(); await new Promise((r) => setTimeout(r, 400));
        window.clipData = {made if listed else 'null'}; window.stops = 0; window.fetched = [];
        voices.lists = {{ 'stackapella-course': {made} }}; voices.fresh = {{}};
        const all = learning.course.units.flatMap((u) => u.lessons); const at = all.findIndex((l) => l.id === {LESSON!r});
        delete all[at].variants; const first = all[at].steps[0]; {f'first.voice = {json.dumps(list(named))}' if named else 'delete first.voice'};
        learning.progress = {{ ...emptyProgress(), startedAt: Date.now() - 9 * 86400000, home: 57, range: {{ low: 50, high: 67 }}, lessons: Object.fromEntries(all.slice(0, at).map((l) => [l.id, {{ stars: 2, bestPercent: 80, at: Date.now() - 86400000 }}])) }};
        sessionStorage.removeItem('stackapella.lesson.{LESSON}'); navigate('/learn/{LESSON}');""")
    f.wait(f"location.pathname === '/learn/{LESSON}' && document.querySelector('[data-step-line]') && document.querySelector('[data-go-on]')", what="the lesson's first step")
    f.wait("!document.querySelector('[data-game-title]')", timeout=12, what="the title card gone")
    f.run("await new Promise((r) => setTimeout(r, 600)); window.scrollTo(0, 0)")


def play(f, slot):
    f.run(f"document.querySelector('[data-voice-clip=\"{slot}\"] [data-voice-play]').click()")


def playing(f, slot):
    f.wait(f"document.querySelector('[data-voice-clip=\"{slot}\"]')?.dataset.state === 'playing'", timeout=5, what=f"{slot} playing")


def can_go_on(f, where):
    assert f.js("!document.querySelector('[data-go-on]').disabled"), f"{where}: Continue waits"


def words(f, key, values=None):
    return f.js(f"(await import('/js/i18n.js')).t({json.dumps(key)}, {json.dumps(values or {})})")


def without(f):
    """No clip, or none that may play: the step is the one it'd be with none named."""
    whole = "document.querySelector('[data-step-line]').closest('section').outerHTML"
    step(f, {}, named=())
    plain = f.js(whole)
    step(f, {})
    assert f.js(whole) == plain, "none recorded: the step isn't as it was"
    f.run("Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false })")
    step(f, BOTH)
    f.run("delete navigator.onLine")
    assert f.js(whole) == plain and not f.js("window.fetched"), "offline: the step isn't as it was"


def some(f):
    step(f, {SUNG: "ok"})
    assert f.js(STATES) == "hold ready", f"the one recorded: {f.js(STATES)}"
    # A list that won't load keeps what was kept, and a lesson never notices.
    step(f, {SUNG: "ok"}, listed=False)
    assert f.js(STATES) == "hold ready", f"no list: {f.js(STATES)}"
    can_go_on(f, "no list")
    assert words(f, "choose.sungBy", {"name": "Sarah K."}) in f.js(f"{CARD}.innerText"), "one clip: its own credit"
    # Taken down in Admin: this visit's list hasn't got it.
    before = f.js(PLACES)
    f.run("const { voices } = await import('/js/voice-clips.js'); voices.lists = { 'stackapella-course': [] }; voices.fresh = { 'stackapella-course': true };")
    f.wait(f"{STATES} === 'hold gone'", what="the one taken down gone")
    assert f.js(PLACES) == before, f"taken down: the screen moved, {before} to {f.js(PLACES)}"


def both(f):
    step(f, BOTH)
    assert f.js(STATES) == "unit-2 ready, hold ready", f.js(STATES)
    assert f.js("window.fetched.length") == 2, f"its files fetched as it opens: {f.js('window.fetched')}"
    text = f.js(f"{CARD}.innerText")
    # One credit for the step, and no Report beside someone we asked.
    assert text.count("Sarah K.") == 1 and words(f, "voiceClip.by", {"names": "Sarah K."}) in text, text
    assert not f.js("document.querySelector('[data-report-clip]')"), "Report beside our own singer"
    f.no_sideways("both clips")
    f.shot("ready")
    before = f.js(PLACES)
    # The keyboard alone: Enter plays, the words are read out, Tab finds Skip, and Skip gives Play the focus back.
    f.run(f"document.querySelector('[data-voice-clip=\"{LINE}\"] [data-voice-play]').focus()")
    f.press("Enter")
    playing(f, LINE)
    caption = f"document.querySelector('[data-voice-clip=\"{LINE}\"] [data-voice-captions]')"
    assert f.js(f"{caption}.getAttribute('role')") == "status" and f.js(f"{caption}.textContent") == SAY and f.js(f"{caption}.lang") == "en", "the captions"
    assert f.js(PLACES) == before, f"playing: the screen moved, {before} to {f.js(PLACES)}"
    can_go_on(f, "playing")
    f.shot("playing")
    f.press("Tab")
    assert f.js("document.activeElement.hasAttribute('data-voice-skip')"), f"Tab from Play: {f.js('document.activeElement.outerHTML.slice(0, 200)')}"
    f.press("Enter")
    f.wait(f"{STATES} === 'unit-2 ready, hold ready'", what="skipped")
    assert f.js(f"document.activeElement.closest('[data-voice-clip]')?.dataset.voiceClip === {LINE!r} && document.activeElement.hasAttribute('data-voice-play')"), "Skip gives Play the focus"
    assert f.js(f"{caption}.textContent") == "" and f.js("window.stops") == 1, "skipped: silent, its words gone"
    # One at a time; and one heard out is there to hear again.
    play(f, LINE)
    playing(f, LINE)
    play(f, SUNG)
    playing(f, SUNG)
    assert f.js(STATES) == "unit-2 ready, hold playing", f.js(STATES)
    f.wait(f"{STATES} === 'unit-2 ready, hold ready'", timeout=12, what="heard out")
    checked(f, "a step with clips")


def stopped(f):
    # The mic: the clip has stopped before it's asked for.
    step(f, BOTH)
    play(f, LINE)
    playing(f, LINE)
    f.run("""const { engine, openMic } = await import('/js/audio.js'); const real = engine.openMic;
        engine.openMic = async (...args) => { window.atMic = window.stops; engine.openMic = real; return real.apply(engine, args); };
        localStorage.setItem('stackapella.micExplained', '1'); await openMic().catch((error) => console.info(error)); (await import('/js/audio.js')).closeMic();""")
    assert f.js("window.atMic") == 1, f"the mic opened with the clip playing: {f.js('window.atMic')}"
    assert f.js(STATES) == "unit-2 ready, hold ready", f"after the mic: {f.js(STATES)}"
    # The step left.
    step(f, BOTH)
    play(f, SUNG)
    playing(f, SUNG)
    f.run("document.querySelector('[data-go-on]').click()")
    f.wait(f"!{CARD}", what="the next step")
    assert f.js("window.stops") >= 1, "the step was left and the clip went on"


def failing(f):
    step(f, {LINE: "broken", SUNG: "ok"})
    f.wait(f"{STATES} === 'unit-2 gone, hold ready'", what="the broken one gone, the other as it was")
    assert f.js(f"getComputedStyle(document.querySelector('[data-voice-clip=\"{LINE}\"]')).visibility") == "hidden", "gone from sight"
    can_go_on(f, "a broken clip")
    # A slow one: pressed, it waits for its sound (TAPPED_MS, not a second: Safari's first start is slow) and then plays;
    # the step can go on meanwhile, and nothing moves.
    step(f, {SUNG: "slow"})
    before = f.js(PLACES)
    f.run(f"document.querySelector('[data-voice-clip=\"{SUNG}\"] [data-voice-play]').focus()")
    f.press("Enter")
    can_go_on(f, "a slow clip")
    f.wait(f"{STATES} === 'hold playing'", timeout=10, what="the slow one plays once it's here")
    assert f.js(PLACES) == before, f"a slow clip: the screen moved, {before} to {f.js(PLACES)}"


def spanish(f):
    f.run("await (await import('/js/i18n.js')).chooseLanguage('es')")
    f.wait("document.documentElement.lang === 'es'", what="Spanish")
    step(f, BOTH)
    assert f.js(STATES) == "hold ready", f"Spanish: {f.js(STATES)}"
    f.no_sideways("Spanish")
    f.shot("es-ready")
    step(f, {LINE: "ok"})
    assert not f.js(f"!!{CARD}"), "Spanish, with English speech only"
    f.run("await (await import('/js/i18n.js')).chooseLanguage('en')")


def line(n):
    return f"stackapella-course.unit-{n}"


def waits(f, slot, where):
    f.run("await new Promise((r) => setTimeout(r, 4200))")
    assert f.js(f"document.querySelector('[data-voice-clip=\"{slot}\"]').dataset.state") == "ready", f"{where}: it played by itself"


def voices(f, on):
    f.run(f"(await import('/js/stores/prefs.js')).prefs.voices = {'true' if on else 'false'}")


def tap_only(f):
    """Voices on, but this visit's three lines by themselves used up: each Play here is pressed by the check."""
    f.run("(await import('/js/stores/prefs.js')).prefs.voices = true; (await import('/js/voice-clips.js')).autoVisit.autos = 99")


def afresh(f):
    """A new visit's allowance: three lines by themselves, one a screen."""
    f.run("Object.assign((await import('/js/voice-clips.js')).autoVisit, { autos: 0, lastAt: -Infinity })")


def skip(f):
    f.run("document.querySelector('[data-voice-clip][data-state=playing] [data-voice-skip]').click()")


def shown(f, slot, what):
    return f.js(f"!!document.querySelector('[data-voice-clip=\"{slot}\"] [data-voice-{what}]')?.offsetParent")


def itself(f):
    """Spoken lines by themselves (Hillel, 2026-12-14): on unless turned off, once each on a device and then Replay, one a
    screen, three a visit, never over another sound or on saved data, and on the first harmless tap where nothing may sound yet."""
    f.run("localStorage.removeItem('stackapella.linesPlayed'); await (await import('/js/audio.js')).unlock()")
    voices(f, True)
    afresh(f)
    step(f, {line(3): "ok"}, named=[line(3)])
    playing(f, line(3))
    assert shown(f, line(3), "off"), "Turn off voices, by a line playing by itself"
    skip(f)
    f.wait(f"!!document.querySelector('[data-voice-clip=\"{line(3)}\"] [data-voice-replay]')", timeout=3, what="Replay, once it's been heard")
    # Once ever on this device: from then on it waits, with Replay, which plays it.
    afresh(f)
    step(f, {line(3): "ok"}, named=[line(3)])
    waits(f, line(3), "played by itself before")
    assert shown(f, line(3), "replay"), "Replay for a line heard before"
    f.run(f"document.querySelector('[data-voice-clip=\"{line(3)}\"] [data-voice-replay]').click()")
    playing(f, line(3))
    assert not shown(f, line(3), "off"), "Turn off voices on a line they chose to play"
    skip(f)
    # The next one, with its captions and Skip, moving nothing.
    afresh(f)
    step(f, {line(4): "ok", SUNG: "ok"}, named=[line(4), SUNG])
    before = f.js(PLACES)
    playing(f, line(4))
    assert f.js(PLACES) == before, f"by itself: the screen moved, {before} to {f.js(PLACES)}"
    assert f.js(f"document.querySelector('[data-voice-clip=\"{line(4)}\"] [data-voice-captions]').textContent") == SAY, "its captions"
    skip(f)
    # One a screen: another straight after waits.
    step(f, {line(5): "ok"}, named=[line(5)])
    waits(f, line(5), "straight after another")
    # Singing waits for a tap; so does a line over another sound, one on saved data, and one once the mic's asked for.
    afresh(f)
    step(f, {"stackapella-course.breath": "ok"}, named=["stackapella-course.breath"])
    waits(f, "stackapella-course.breath", "singing")
    f.run("const { engine } = await import('/js/audio.js'); window.tone = engine.ctx.createOscillator(); window.tone.connect(engine.playBus); window.tone.start()")
    step(f, {line(5): "ok"}, named=[line(5)])
    waits(f, line(5), "over another sound")
    f.run("window.tone.disconnect(); Object.defineProperty(navigator, 'connection', { configurable: true, get: () => ({ saveData: true }) })")
    step(f, {line(5): "ok"}, named=[line(5)])
    waits(f, line(5), "saving data")
    f.run("delete navigator.connection")
    step(f, {line(5): "ok"}, named=[line(5)])
    f.run("(await import('/js/audio.js')).hush()")
    playing_now = f.js("!!document.querySelector('[data-voice-clip][data-state=playing]')")
    assert not playing_now, "hushed"
    waits(f, line(5), "after the mic was asked for")
    # Where nothing may sound yet: not on a tap on a control, but on the first tap on the page itself.
    afresh(f)
    f.run("await (await import('/js/audio.js')).engine.ctx.suspend()")
    step(f, {line(8): "ok"}, named=[line(8)])
    waits(f, line(8), "before any tap")
    f.run("document.querySelector('[data-go-on]').dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))")
    waits(f, line(8), "a tap on the lesson's button")
    f.run("document.querySelector('[data-step-line]').dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))")
    playing(f, line(8))
    skip(f)
    # Turn off voices: stopped, and off from then on.
    afresh(f)
    step(f, {line(6): "ok"}, named=[line(6)])
    playing(f, line(6))
    f.run(f"document.querySelector('[data-voice-clip=\"{line(6)}\"] [data-voice-off]').click()")
    f.wait(f"document.querySelector('[data-voice-clip=\"{line(6)}\"]').dataset.state === 'ready'", timeout=3, what="stopped by Turn off voices")
    assert f.js("(await import('/js/stores/prefs.js')).prefs.voices") is False, "voices off"
    afresh(f)
    step(f, {line(7): "ok"}, named=[line(7)])
    waits(f, line(7), "voices off")
    # Voices off, a line played by a tap: Turn voices back on, where Turn off voices was, moving nothing.
    before = f.js(PLACES)
    play(f, line(7))
    playing(f, line(7))
    assert shown(f, line(7), "on"), "Turn voices back on, on a line played with voices off"
    assert f.js(PLACES) == before, f"Turn voices back on moved the screen: {before} to {f.js(PLACES)}"
    f.run(f"document.querySelector('[data-voice-clip=\"{line(7)}\"] [data-voice-on]').click()")
    assert f.js("(await import('/js/stores/prefs.js')).prefs.voices") is True, "voices back on from the line"
    skip(f)
    # Settings has the switch too: on now, and off with a tap.
    f.run("(await import('/js/router.js')).navigate('/settings')")
    f.wait("document.querySelector('[data-spoken-auto] [role=switch]')", what="the switch in Settings")
    f.run("document.querySelector('[data-spoken-auto]').scrollIntoView({ block: 'center' })")
    f.no_sideways("Settings")
    f.shot("settings")
    f.run("document.querySelector('[data-spoken-auto] [role=switch]').click()")
    assert f.js("(await import('/js/stores/prefs.js')).prefs.voices") is False, "turned off in Settings"
    # A volunteer's clip keeps Report (voices off doesn't hide a row).
    step(f, {VOLUNTEER: "ok"}, named=[VOLUNTEER])
    assert f.js("!!document.querySelector('[data-voice-clips] [data-report-clip]')"), "Report on a volunteer's clip"


def song_end(f):
    """The first song's day 1: the host's line at its end, by itself, and the way on still in view."""
    # Lesson 1's clips, held until their switch (js/unit1-voices.js), on every page from here (the lesson starts by clearing the tab).
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": "try { sessionStorage.setItem('stackapella.hello', '1'); } catch (e) {}"})
    # Voices off while the note is sung (a fresh page starts the visit's three by themselves again); on below for the line.
    voices(f, False)
    sing_note(f, "signedOut")
    prepare(f)
    f.run("localStorage.removeItem('stackapella.linesPlayed')")
    f.run(f"const {{ voices }} = await import('/js/voice-clips.js'); voices.lists = {{ 'stackapella-course': {json.dumps(clips({HARMONY: 'ok'}))} }}; voices.fresh = {{}}; (await import('/js/stores/prefs.js')).prefs.voices = true; Object.assign((await import('/js/voice-clips.js')).autoVisit, {{ autos: 0, lastAt: -Infinity }})")
    f.wait("document.querySelector('[data-song-line]')", timeout=20, what="the song")
    f.wait("document.querySelector('[data-song-end] [data-voice-clips]')", timeout=20, what="the host's line at day 1's end")
    playing(f, HARMONY)
    f.run("window.scrollTo(0, 0)")
    f.no_sideways("day 1's end")
    f.shot("song-end")
    ways = f.js("(() => { const p = document.querySelector('[data-song-end] .btn-primary').getBoundingClientRect(); return [Math.round(p.top), Math.round(p.bottom), innerHeight]; })()")
    assert ways[1] <= ways[2], f"the way on is out of view: {ways}"
    checked(f, "day 1's end with the host's line")
    # Hear yourself in it stops the line, and playing the line stops that.
    f.run("document.querySelector('[data-song-hear]').click()")
    f.wait(f"{STATES} === 'song-harmony ready'", what="the line stopped for the song")
    play(f, HARMONY)
    playing(f, HARMONY)
    f.wait(f"document.querySelector('[data-song-hear]').textContent.includes({json.dumps(words(f, 'yourSong.first.hear'))})", what="the song stopped for the line")


def unheard(f):
    """A lesson we couldn't hear: the host's line beside "Let's try that again", never by itself, with the ways on as they were."""
    f.run("localStorage.removeItem('stackapella.linesPlayed'); (await import('/js/stores/prefs.js')).prefs.voices = true")
    for files in ({}, {UNHEARD: "ok"}):
        step(f, {LINE: "ok", **files}, named=[])
        # The lesson's own screen, told it heard nothing.
        f.run("""const find = (v) => { if (!v || typeof v !== 'object') return null; if (Array.isArray(v)) { for (const x of v) { const hit = find(x); if (hit) return hit; } return null; }
            if (v.component) { if (v.component.data && 'songJust' in v.component.data) return v.component; return find(v.component.subTree); } return find(v.children); };
            find(document.getElementById('app')._vnode).proxy.done = { unheard: true, skipped: false };""")
        f.wait("document.getElementById('done-title')", what="Let's try that again")
        assert f.js("document.querySelectorAll('[data-voice-clip]').length") == len(files), f"the host's line with {files or 'nothing'} recorded"
    waits(f, UNHEARD, "just told it didn't work")
    f.no_sideways("couldn't hear")
    f.shot("unheard")
    play(f, UNHEARD)
    playing(f, UNHEARD)
    checked(f, "couldn't hear, with the host's line")


def journey(f):
    f.go("/learn?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.mic_checked()
    prepare(f)
    tap_only(f)  # each Play pressed by the check (by themselves: itself, below)
    without(f)
    some(f)
    stopped(f)
    failing(f)
    unheard(f)
    spanish(f)
    itself(f)
    tap_only(f)
    both(f)
    song_end(f)


if __name__ == "__main__":
    run("voice_clips", journey)
