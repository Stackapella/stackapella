"""Fly the Song (docs/kite-game-plan.md; js/views/kite.js; first called Evening Kite), a singing game's prototype at
/fly-the-song, staff only. It starts from the singer's own held note, which sets the song's key. A fake mic
(an oscillator on the page's own AudioContext, standing in for getUserMedia) sings: silent, the kite drifts down and no ring
is flown through; three semitones flat, the side view's word says Higher; singing Amazing Grace's melody on its beats, every ring is, and the end says so, links to the song's page
(counted) and offers Fly again. Anyone not staff goes Home. Counted: kite_start, kite_end, kite_song. Shots at every step.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

ROOT = "document.querySelector('[data-kite]')"
PHASE = f"{ROOT}?.dataset.kite"
SENT = "(async () => { (await import('/js/usage.js')).send(); return (globalThis.countsSent ?? []).flatMap((b) => b.events.map((e) => e.kind)); })()"
# The mic, faked before the page asks for it: an oscillator on voices.js's AudioContext (the one live-mic.js reads with),
# silent until the flow schedules notes on it.
FAKE_MIC = r"""(() => {
    navigator.mediaDevices.getUserMedia = async () => {
        const { engine } = await import('/js/audio.js'); // the flight records through the app's own engine
        const c = engine.ctx;
        const osc = c.createOscillator();
        const gain = c.createGain();
        gain.gain.value = 0;
        const out = c.createMediaStreamDestination();
        osc.connect(gain).connect(out);
        osc.start();
        window.fakeSinger = { c, osc, gain, out };
        return out.stream;
    };
    // A flow that sings nothing only listens: it taps on at the one question about it (kite_unheard.py is what looks at that, and says so).
    setInterval(() => !window.asksUnheard && document.querySelector('[data-flight-unheard]') && document.querySelector('[data-flight-held]')?.click(), 100);
})()"""
# Headphones, as the game's question ("headphones or a speaker?", asked once a visit, as Sing asks) would be answered.
HEADPHONES = "(await import('/js/audio.js')).chooseRoute('wired'); sessionStorage.setItem('stackapella.headphones', '1')"
# The singer's own note before the count-in (D4: Amazing Grace starts on C4 then, a whole step under it, so its top is C5), hummed for 1.6 seconds: the count waits until it's over.
TONE = r"""(() => { const { c, osc, gain } = window.fakeSinger; osc.frequency.cancelScheduledValues(0); gain.gain.cancelScheduledValues(0);
    osc.frequency.setValueAtTime(293.66, c.currentTime); gain.gain.setValueAtTime(0.3, c.currentTime); gain.gain.setValueAtTime(0, c.currentTime + 1.6); })()"""
# A device that makes the short video badly: a flight's video is the whole song alone, as these flows look at it (kite_short.py looks at the short one).
WHOLE_ONLY = "localStorage.setItem('stackapella.flightShort', JSON.stringify({ browser: navigator.userAgent, at: Date.now(), times: 2 }));"
# Silence from now on.
HUSH = "(() => { const { c, gain } = window.fakeSinger; gain.gain.cancelScheduledValues(0); gain.gain.setValueAtTime(0, c.currentTime); })()"
# The melody sung on its beats from the page's own start: each note's pitch at its beat, a short breath only where the
# tune rests.
SING = r"""(() => {
    const root = document.querySelector('[data-kite]');
    const start = Number(root.dataset.kiteStart);
    const spb = Number(root.dataset.kiteSpb);
    const notes = JSON.parse(root.dataset.kiteNotes);
    const { c, osc, gain } = window.fakeSinger;
    gain.gain.cancelScheduledValues(0);
    gain.gain.setValueAtTime(0, c.currentTime);
    const hz = (m) => 440 * 2 ** ((m - 69) / 12);
    notes.forEach(([beat, length, midi], i) => {
        const at = start + beat * spb;
        osc.frequency.setValueAtTime(hz(midi), at);
        gain.gain.setValueAtTime(0.3, at);
        const next = notes[i + 1];
        if (!next || next[0] > beat + length + 0.01) gain.gain.setValueAtTime(0, start + (beat + length) * spb);
    });
    return notes.length;
})()"""


def lift_off(f, label=None, tone=TONE):
    """Start, then the first moment: the plane on the grass until the singer's note (D4, or `tone`) is held; it lifts, a ring draws
    round it, and the song is placed where that note is its start. The count-in begins once the note has stopped."""
    if f.js("!!document.querySelector('[data-kite-over]')"):  # over their last flight is offered first: here, on their own
        f.run("document.querySelector('[data-kite-alone]').click()")
    else:
        assert f.js("document.querySelector('[data-kite-start-button]').innerText").split("\n") == ["Turn on the mic", "Then hum your starting note"], "the button says what a tap does, and what comes then"
        f.run("document.querySelector('[data-kite-start-button]').click()")
    # A minute: the first page the offline worker looks after fetches three.js from the CDN once more, 21 s once on a busy line.
    f.wait(f"{PHASE} === 'tone'", timeout=60, what="the first moment: sing any note")
    assert f.js("document.querySelector('[data-kite-tone]').textContent").strip().startswith("Hum your starting note Low and easy")
    if label:
        f.shot(label)
    f.run(tone)
    f.wait(f"{PHASE} === 'flying' && Number({ROOT}.dataset.kiteStart) > 0", timeout=10, what="the held note set the key and the count-in began")
    f.run(HUSH)


def listen_on(f, route):
    """The question before the mic, answered as a singer does: a speaker, or headphones and then which kind."""
    pick = lambda key: f"document.querySelector('[data-kite-route-choice={key}]')"  # noqa: E731
    f.wait(pick("speakers"), timeout=60, what="how are you listening?")
    if route != "speakers" and not f.js(f"!!{pick(route)}"):
        f.run(f"{pick('headphones')}.click()")
        f.wait(pick(route), timeout=60, what="which kind of headphones")  # before a flight, once the mic is open and no name has told
    f.run(f"{pick(route)}.click()")


def fly_again(f):
    """From the end card: Fly again asks how (over the flight just kept), and here it's on their own."""
    f.run("document.querySelector('[data-kite-again]').click()")
    f.wait(f"{PHASE} === 'ready' && document.querySelector('[data-kite-over]')", timeout=30, what="their last flight to sing over")
    f.run("document.querySelector('[data-kite-alone]').click()")


# Every link and button in sight, by how tall what answers a finger is through its middle, px: what's drawn may be smaller, or lie half under something else.
SMALL = """[...document.querySelectorAll('[data-kite] :is(a, button), .fly-sheet :is(a, button), [role=dialog] :is(a, button)')].filter((b) => !b.disabled && b.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !b.closest('[inert]')).map((b) => {
    const r = b.getClientRects()[0]; if (!r || r.width < 2 || r.height < 2) return null; const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
    const mine = (y) => { const at = document.elementFromPoint(x, y); return !!at && b.contains(at); }; if (y - 22 < 0 || y + 22 > innerHeight || !mine(y)) return null;
    let [up, down] = [0, 0]; while (up < 60 && mine(y - up - 1)) up++; while (down < 60 && mine(y + down + 1)) down++; return [(b.getAttribute('aria-label') ?? b.textContent).trim().replace(/\\s+/g, ' ').slice(0, 40), up + down + 1]; }).filter((one) => one && one[1] < 43)"""


def touched(f, what):
    small = f.js(SMALL)
    assert not small, f"{what}: under 44 px to the touch: {small}"


def quiet_moment(f, caught, what):
    """Waits for `caught` rings and then for the next ring to be over a second off (a long note held, or a rest): a shot stops
    the page for a moment, and on a busy machine a short note could go by inside it unheard."""
    f.wait(f"""(() => {{ const r = {ROOT}; if (!r || Number(r.dataset.kiteThrough) < {caught}) return false;
        const next = JSON.parse(r.dataset.kiteNotes).find((note) => note[3] === r.dataset.kiteRingStates.indexOf('a')); // its ring
        return !next || Number(r.dataset.kiteStart) + next[0] * Number(r.dataset.kiteSpb) - window.fakeSinger.c.currentTime > 1; }})()""", timeout=120, what=what)


def clear_view(f):
    """Nothing is laid over the picture (Hillel, 2026-12-22 and 23): no strip while it's drawn, and no word for a voice off its note,
    which a screen reader hears; in the picture the plane says it itself (flight-middle.js)."""
    seen = f.js("(() => { const { width, height } = document.querySelector('[data-kite-hint]').getBoundingClientRect(); return [width, height]; })()")
    assert max(seen) <= 1, f"a word over the picture: {seen}"


def simple_start(f):
    """The start is the song's name, one button, and the sound: the mic, a choice only with two (tests/flows/kite_mic.py), and what they listen on (Hillel, 2026-12-22: "simplify the start panel, just song and mic
    choice"; 2026-12-23: "control both the microphone and speaker settings"), nothing else to choose, and the plane in sight between them."""
    seen = f.js("[...document.querySelectorAll('[data-kite-intro] button')].map((b) => Object.keys(b.dataset).join())")
    assert seen[:2] == ["flightChoose", "kiteStartButton"] and seen[2:] in (["kiteListenChange"], ["kiteMicChange", "kiteListenChange"], ["kiteListenChange,kiteBest"], ["kiteListenChange,kiteBest", "kiteMicChange"]), f"the song, Start, the mic once a second one is known, and what they listen on, nothing more: {seen}"
    boxes = f.js("""(() => { const box = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.top / innerHeight, r.bottom / innerHeight]; };
        return { name: box('[data-kite-name]'), foot: box('[data-kite-foot]') }; })()""")
    # One line each under the button: how it's flown, and headphones; a first visit's whole start is a glance (Hillel's "simplify").
    words = f.js("document.querySelector('[data-kite-intro]').innerText.split(/\\s+/).filter((w) => /[\\p{L}\\p{N}]/u.test(w)).length")
    assert words <= 45, f"too much to read on the start: {words} words"
    assert boxes["name"][1] < 0.45 and 0.62 < boxes["foot"][0] and boxes["foot"][1] <= 1, f"the painting between them is covered: {boxes}"
    small = f.js("[...document.querySelectorAll('[data-kite-intro] button')].map((b) => b.getBoundingClientRect()).filter((r) => r.height < 44 || r.width < 44).length")
    assert small == 0, f"{small} buttons under 44 px"


def leave(f):
    """Back from a flight: the game's start, the same song chosen; and from there out of the game (tests/flows/fly_back.py has the rest)."""
    song = f.js(f"{ROOT}.dataset.kiteSongId")
    f.run("document.querySelector('[data-kite-back]').click()")
    f.wait(f"{PHASE} === 'ready'", what="Back leads to the game's start")
    assert f.js(f"{ROOT}.dataset.kiteSongId") == song, "the same song"
    f.js("new Promise((r) => setTimeout(r, 500))")  # a second tap of the same press never leaves
    f.run("document.querySelector('[data-kite-back]').click()")
    f.wait("!document.querySelector('[data-kite]')", what="Back leaves the game from its start")


def all_songs(f):
    """From the four songs offered first to the list of all of them."""
    f.wait("document.querySelector('[data-flight-all]') || document.querySelector('[data-flight-list]')", what="the songs to choose from")
    f.run("document.querySelector('[data-flight-all]')?.click()")
    f.wait("document.querySelector('[data-flight-list]')", what="all the songs")


def open_kite(f):
    f.go("/fly-the-song?song=amazing-grace", f"{PHASE} === 'ready' || {PHASE} === 'noDrawing'")
    f.run(HEADPHONES)
    assert f.js(PHASE) == "ready", f"the game couldn't be drawn: {f.js(ROOT + '.dataset.kiteError')}"


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    # Not staff: Home, never the game.
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    f.run("(await import('/js/router.js')).navigate('/fly-the-song')")
    f.wait("location.pathname === '/' && !document.querySelector('[data-kite]')", what="a singer who isn't staff sent Home")

    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    open_kite(f)
    assert f.js("document.querySelector('meta[name=robots]')?.content") == "noindex", "the game's page isn't noindex"
    assert f.js("JSON.parse(document.querySelector('[data-kite]').dataset.kiteNotes).length") == 35, "Amazing Grace's 35 melody notes aren't all to be sung"
    assert f.js(f"{ROOT}.dataset.kiteRings") == "28", "a word that slides is one ring"
    f.no_sideways("the start")
    f.shot("start")
    simple_start(f)

    # Silence after the first note: the plane drifts down, nothing is flown through.
    # A musician's count, up with the clicks: 1 2 3 in three, never a countdown (Hillel, 2026-12-22).
    f.run("""window.counted = []; const look = () => { const n = document.querySelector('[data-kite-count]')?.dataset.kiteCount; if (n && n !== counted.at(-1)) counted.push(n);
        if (n || !counted.length) requestAnimationFrame(look); else window.countOver = true; }; look();""")
    lift_off(f, "sing-any-note")
    # Measured first and shot later (below): a shot stops the page, and on a busy machine a beat of the count went by inside it.
    f.wait("window.counted.length === 2", what="the count-in's second beat")
    # Written in the picture, over where the first word will be sung (js/flight-words.js; its places are measured in tests/flight-lyrics.test.js).
    assert f.js("(() => { const c = document.querySelector('[data-kite-words] canvas'); return c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((x, i) => i % 4 === 3 && x > 200); })()"), "nothing is written in the picture in the count-in"
    # The first word is waited for, never marked as sung before anyone sings.
    assert f.js("document.querySelector('[data-kite-words] [data-word]')?.textContent") == "Amazing", "the first words, in the count-in"
    assert f.js("window.countOver || !document.querySelector('[data-word=now]')"), "a word marked as sung in the count-in"
    f.wait("window.countOver", timeout=10, what="the count-in's end")
    counted = f.js("window.counted.join(' ')")
    assert counted == "1 2 3", f"the count-in read {counted}"
    high = f.js(f"Number({ROOT}.dataset.kiteY)")
    assert f.js(f"JSON.parse({ROOT}.dataset.kiteNotes)[0][2]") == 60, "the held D set the key: the first note as near it as a child's voice can go on from, C4"
    f.run("await new Promise((r) => setTimeout(r, 2000))")
    low = f.js(f"Number({ROOT}.dataset.kiteY)")
    assert low < high - 2.5, f"in silence the plane should drift down: {high} then {low}"
    assert f.js(f"{ROOT}.dataset.kiteThrough") == "0", "a ring was flown through in silence"
    clear_view(f)
    assert f.js("document.querySelector('[data-flight-way]')") is None, "silence is never told a way"
    f.shot("silent-drifts-down")
    leave(f)

    # Sung three semitones under: the picture shows the way up, and a screen reader is told it.
    open_kite(f)
    lift_off(f)
    assert f.js(SING.replace("hz(midi)", "hz(midi - 3)")) == 35
    f.wait("document.querySelector('[data-flight-way=higher]')", timeout=15, what="the way to the note, for a flat voice")
    assert f.js("document.querySelector('[data-kite-hint]').textContent").strip() == "Higher"
    clear_view(f)
    f.no_sideways("flat")
    f.shot("flat-higher")
    leave(f)

    # Sung: every ring flown through, over a country of its own.
    open_kite(f)
    lands = {f.js(f"{ROOT}.dataset.kiteLand")}
    lift_off(f)
    f.wait("document.querySelector('[data-kite-count]')", what="the count-in")
    f.shot("count-in")
    leave(f)
    open_kite(f)
    lands.add(f.js(f"{ROOT}.dataset.kiteLand"))
    assert len(lands) == 2, f"two flights over the same country: {lands}"
    lift_off(f)
    assert f.js(SING) == 35
    # Every word is marked once, in its turn, and the picture they're written over never changes size.
    f.run("""window.sung = []; window.cards = new Set(); let was = null; const look = () => { const card = document.querySelector('[data-kite-words]'); const now = card?.querySelectorAll('[data-word=now]') ?? [];
        if (now.length > 1) sung.push('two at once'); if (now[0] && now[0] !== was) { was = now[0]; sung.push(was.textContent); }
        if (card?.offsetWidth) cards.add(`${card.offsetWidth} x ${card.offsetHeight}`); if (document.querySelector('[data-kite]')) requestAnimationFrame(look); }; look();""")
    f.run("const won = () => { const r = document.querySelector('[data-kite]'); if (r?.dataset.kite === 'done') window.won ??= performance.now(); const told = r?.querySelector('[data-kite-told]'); if (told && document.activeElement === told) window.told ??= told.textContent.trim(); const tally = r?.querySelector('[inert] [data-tally]'); if (tally && Number(getComputedStyle(tally.closest('[inert]')).opacity) > 0) { const n = Number(tally.textContent); if (n !== window.tallied?.at(-1)) (window.tallied ??= []).push(n); } if (r?.querySelector('[data-kite-end]')) return void (window.carded = performance.now()); if (r) requestAnimationFrame(won); }; won();")
    quiet_moment(f, 5, "the first phrase's rings")
    f.wait("document.querySelector('[data-kite-words] [data-word=now]')", what="the word being sung, on the staff")
    clear_view(f)
    assert f.js("document.querySelector('[data-flight-way]')") is None, "on the notes, nothing tells you a way"
    f.shot("flying")
    f.wait(f"{PHASE} === 'done'", timeout=60, what="the end of the song")
    # The win has the page first, then the card settles in and takes the focus.
    f.wait("document.activeElement?.hasAttribute('data-kite-end')", timeout=10, what="the end card, focus with it")
    f.wait("window.carded", what="the frame that has the card")
    waited = f.js("window.carded - window.won")
    assert waited >= 1400, f"the end card came over the win, {waited} ms after it"
    covers = f.js("document.querySelector('[data-kite-end]').getBoundingClientRect().right > innerWidth * 0.6")
    moving = not f.js("matchMedia('(prefers-reduced-motion: reduce)').matches")
    assert not (covers and moving) or 5200 <= waited <= 9000, f"on a phone the sky is seen whole first: the card after {waited} ms"
    assert "28 of 28 rings" in f.js("window.told ?? ''"), f"a screen reader is told at once: {f.js('window.told')}"
    # The rings are counted as they go up, on the end card itself while it's small (kite_paper.py looks at every frame of it).
    tallied = f.js("window.tallied ?? []")
    if not f.js("matchMedia('(prefers-reduced-motion: reduce)').matches"):
        assert tallied and tallied == sorted(set(tallied)) and tallied[-1] == 28 and len(tallied) >= 6, f"the rings counted: {tallied}"
    through = f.js(f"{ROOT}.dataset.kiteThrough")
    assert through == "28", f"sung on its beats, every ring should be flown through: {through} of 28, {f.js(ROOT + '.dataset.kiteRingStates')} ({f.js('document.querySelector(\"[data-kite-result]\")?.textContent')})"
    sung = f.js("window.sung.join(' ')")
    assert sung == "Amazing grace, how sweet the sound that saved a wretch like me. I once was lost, but now am found, was blind but now I see.", f"the words marked: {sung}"
    assert f.js("window.cards.size") == 1, f"the words' card changed size: {f.js('[...window.cards].join()')}"
    result = f.js("document.querySelector('[data-kite-result]').textContent")
    assert result == "28 of 28", result
    assert "Amazing Grace" in f.js("document.querySelector('[data-kite-end]').textContent")
    # One line of rings, the tune's (Hillel, 2026-12-22: "turn the green rings off by default"); its harmony is sung with themselves, from a button of its own (kite_alto.py).
    assert f.js(f"{ROOT}.dataset.kiteForks") == "0", "green rings nobody asked for"
    assert f.js("document.querySelector('[data-kite-fly-part]')?.textContent.trim()") == "Add the alto", "the harmony that suits the voice, over what they just sang"
    f.run("await new Promise((r) => setTimeout(r, 3200))")
    f.no_sideways("the end")
    f.shot("end-trail")
    sent = f.js(SENT)
    for kind in ("kite_start", "kite_end"):
        assert kind in sent, f"{kind} wasn't counted: {sent}"
    assert sent.count("kite_end") == 1, sent
    assert f.js("document.querySelector('[data-kite-again]')") is not None, "Fly again"
    # The flight is a take of the song's tune, kept as Sing keeps one. Watched again: kite_watch.py.
    f.wait("document.querySelector('[data-kite-watch]:not(:disabled)')", timeout=15, what="Watch and listen, once the take is kept")
    # Scored as Sing scores a take, and sent to no board (kite_songs.py).
    f.wait("document.querySelector('[data-kite-take-score]')", timeout=30, what="the take's own score")
    percent = f.js("Number(document.querySelector('[data-kite-take-score]').dataset.kiteTakeScore)")
    assert percent > 50, f"the take's own score: {percent}"
    assert f.js("(await import('/js/stores/session.js')).session.parts.some((p) => p.templatePartKey === 'soprano' && p.frames > 0 && p.recordedAt)"), "the tune's take, kept"

    speaker_bleed(f)


def speaker_bleed(f):
    """On a speaker (Sing's rule): only the count-in and the starting note sound, then nothing while they sing, so the mic
    never takes the game's own sound for the singer. Here the fake mic hears everything the engine plays, and the singer
    is silent after the first note: no ring is caught, no boost comes, the plane drifts down."""
    open_kite(f)
    f.run("(await import('/js/audio.js')).chooseRoute('speakers')")
    lift_off(f)
    f.run("const { engine } = await import('/js/audio.js'); engine.playBus.connect(window.fakeSinger.out)")  # the speaker heard by the mic
    f.wait(f"Number({ROOT}.dataset.kiteStart) > 0 && window.fakeSinger.c.currentTime > Number({ROOT}.dataset.kiteStart) + 0.3", timeout=10, what="the song under way")
    high = f.js(f"Number({ROOT}.dataset.kiteY)")
    boosted = False
    for _ in range(10):
        f.run("await new Promise((r) => setTimeout(r, 500))")
        boosted = boosted or f.js(f"{ROOT}.dataset.kiteBoost") in ("small", "full")
    low = f.js(f"Number({ROOT}.dataset.kiteY)")
    assert f.js(f"{ROOT}.dataset.kiteThrough") == "0", "on a speaker, the game's own sound caught a ring"
    assert not boosted, "on a speaker, the game's own sound gave a boost"
    assert low < high - 2.5, f"silent on a speaker, the plane drifts down: {high} then {low}"
    f.shot("speaker-silent-drifts")
    leave(f)


if __name__ == "__main__":
    run("kite", journey)
