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
from first_week_a11y import checked  # noqa: E402
from flow import run  # noqa: E402

LESSON = "2-hold"
LINE, SUNG = "stackapella-course.unit-2", "stackapella-course.hold"
SAY = "Let's hold one note, nice and steady. If it wobbles, so does mine."
CARD = "document.querySelector('[data-voice-clips]')"
STATES = "[...document.querySelectorAll('[data-voice-clip]')].map((r) => r.dataset.voiceClip.split('.')[1] + ' ' + r.dataset.state).join(', ')"
# Where everything that isn't the card is: what must not move.
PLACES = "JSON.stringify([...document.querySelectorAll('[data-step-line], [data-step-points], [data-go-on], [data-voice-clips]')].map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height)]; }))"
BOTH = {LINE: "ok", SUNG: "ok"}
VISITS = itertools.count()  # each step's files are its own: a file is fetched once


def clips(files):
    visit = next(VISITS)
    made = {
        LINE: {"slot": LINE, "url": f"/voice-test/line-{visit}-{files.get(LINE)}", "durationSeconds": 3, "credit": "Sarah K.", "creditHandle": None, "creditStyle": "spoken", "language": "en", "say": SAY},
        SUNG: {"slot": SUNG, "url": f"/voice-test/sung-{visit}-{files.get(SUNG)}", "durationSeconds": 3, "credit": "Sarah K.", "creditHandle": None, "creditStyle": "plain", "language": "any", "say": None},
    }
    return [made[slot] for slot in made if slot in files]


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
    """The lesson's first step, naming `named`, with `files` ({ slot: ok | broken | slow }) kept from an earlier visit."""
    made = json.dumps(clips(files))
    f.run(f"""const {{ emptyProgress }} = await import('/js/course.js'); const {{ learning, loadLearning }} = await import('/js/stores/learning.js'); const {{ navigate }} = await import('/js/router.js');
        const {{ voices }} = await import('/js/voice-clips.js');
        navigate('/learn'); await loadLearning(); await new Promise((r) => setTimeout(r, 400));
        window.clipData = {made if listed else 'null'}; window.stops = 0; window.fetched = [];
        voices.lists = {{ 'stackapella-course': {made} }}; voices.fresh = {{}};
        const all = learning.course.units.flatMap((u) => u.lessons); const at = all.findIndex((l) => l.id === {LESSON!r});
        const first = all[at].steps[0]; {f'first.voice = {json.dumps(list(named))}' if named else 'delete first.voice'};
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
    assert words(f, "voices.creditBy.spoken", {"name": "Sarah K."}) in text and words(f, "choose.sungBy", {"name": "Sarah K."}) in text, text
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
    # A slow one: Play gives it a second, then it goes, and the focus is the step's.
    step(f, {SUNG: "slow"})
    before = f.js(PLACES)
    f.run(f"document.querySelector('[data-voice-clip=\"{SUNG}\"] [data-voice-play]').focus()")
    f.press("Enter")
    can_go_on(f, "a slow clip")
    f.wait(f"{STATES} === 'hold gone'", timeout=3, what="the slow one gone")
    assert f.js(f"getComputedStyle({CARD}).visibility") == "hidden", "its card gone from sight"
    assert f.js(PLACES) == before, f"a slow clip: the screen moved, {before} to {f.js(PLACES)}"
    assert f.js("document.activeElement.hasAttribute('data-step-line')"), "the focus goes to the step's line"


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


def journey(f):
    f.go("/learn?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.mic_checked()
    prepare(f)
    without(f)
    some(f)
    stopped(f)
    failing(f)
    spanish(f)
    both(f)


if __name__ == "__main__":
    run("voice_clips", journey)
