"""The AI choir's take (Hillel's "Choir Onboarding", 2026-12-08, screens 2a to 5a; components/sing/choir-take.js and
choir-review.js), on the mock:
1. (A guest's page: own_choir_guest. The finished choir: own_choir.)
2. The take's screen (2a): every line, Hear the tune (in their key, its line lit), one red button, and one switch for the tune.
3. While it records: the count down to 1 (3a), then the melody, their pitch in words and the words lit (4a). Cancel keeps
   nothing; Start over shows only while they sing, and counts in again.
4. A kind way on: stopped early, a mic refused (the mic help), and Back to the choir's page.
5. The tune off: nothing plays, and the whole song becomes its opening. A friend's choir says so.
6. Sung to the end it stops by itself: the review (5a). Nothing is sent until they tap; the take waits on this device for
   whoever sang it, and only them; Make my choir sends it, and the choir's page shows it being made.
Screens are checked for accessibility as they're shown. SHORT=1 leaves out the sung take (6); SHOTS=1 the checks,
which change the theme; ES=1 is in Spanish.
"""
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import AUDIO, SESSION, clear_projects, t  # noqa: E402
from own_choir import checked as check_theme  # noqa: E402

FLAGS = "sessionStorage.setItem('stackapella.mockOwnChoir', '1'); sessionStorage.setItem('stackapella.mockChoirState', 'fresh'); sessionStorage.removeItem('stackapella.mockChoir'); sessionStorage.setItem('stackapella.mockChoirMaking', '1');"
PAGE = "/t/amazing-grace/choir"
LANG = "&lang=es" if os.environ.get("ES") else ""
READY = "document.querySelector('[data-choir-ready]')"
TAKING = "document.querySelector('[data-choir-recording]')"
OTHERS = "[...document.querySelectorAll('[data-play], [data-settings-open], [data-ui=view-switch], [aria-pressed][aria-label], [data-sing-view], .btn-pill')].filter((e) => e.getClientRects().length).map((e) => e.textContent.trim() || e.getAttribute('aria-label'))"
SWITCH = "document.querySelector('[data-choir-tune-switch]')"
STORE = "(await import('/js/stores/session.js'))"


def checked(f, screen, failures):
    if not os.environ.get("SHOTS"):
        check_theme(f, screen, failures)


def to_take(f, headphones=True, whole=False):
    """From the choir's page to the take's screen."""
    f.go("/settings?api=mock&scenario=&as=member", "document.querySelector('h1')")
    f.run(FLAGS)
    f.run("await (await import('/js/stores/account.js')).loadAccount()")  # a waiting take is listed only for whoever sang it
    clear_projects(f)
    f.run(f"localStorage.setItem('stackapella.clipHeadphones', '{'yes' if headphones else 'no'}')")
    f.go(f"{PAGE}?api=mock&scenario=&as=member{LANG}", "document.querySelector('[data-choir-agree], [data-choir-start]')")
    f.run("document.querySelector('[data-choir-agree]')?.click()")
    f.wait("document.querySelector('[data-choir-start]')", what="Start singing")
    f.run(f"(await import('/js/own-choir.js')).clipPick.wholeOff = {str(not whole).lower()}")  # You + choir's own switch
    f.run("document.querySelector('[data-choir-start]').click()")
    f.wait("document.querySelector('[data-first-note-usual]')", what="the first-note step")
    f.run("document.querySelector('[data-first-note-usual]').click()")
    f.wait(READY, what="the take's screen")
    f.wait(f"{SESSION}.session.guidesVersion > 0", timeout=30, what="the guides")


# The tune sung alone (the mock's mic hears every part that plays, so no one tune) with a hiss 15 dB under it that comes and goes as talk does (a steady one is turned down), the whole at `gain`; asSung() puts
# the take back. The review measures it afresh each time.
NOISY = """const find = (v) => { const p = v?.component?.proxy; if (p?.checkChoirTake) return p; for (const c of [v?.component?.subTree, ...(Array.isArray(v?.children) ? v.children : [])]) { const hit = c && typeof c === 'object' && find(c); if (hit) return hit; } return null; };
    const view = find(document.querySelector('#app')._vnode), store = await import('/js/stores/session.js'), take = store.takeOf(view.recorded.part), was = take.slice();
    const part = view.recorded.part, rate = part.sampleRate, late = part.offsetSeconds + (part.nudgeSeconds || 0), level = 0.2 * GAIN, hiss = level * Math.sqrt(3 / 2) * 10 ** (-15 / 20);
    for (let i = 0; i < take.length; i++) take[i] = hiss * (Math.floor(i / rate / 0.17) % 2 ? 1.3 : 0.55) * (2 * Math.random() - 1);
    for (const note of store.templatePart(part).guide.notes) { const from = Math.round((note.beat * view.fullBeatSeconds - late) * rate), to = Math.round(((note.beat + note.length) * view.fullBeatSeconds - late) * rate), step = 2 * Math.PI * 440 * 2 ** ((note.pitch - 69) / 12) / rate;
        for (let i = Math.max(0, from); i < Math.min(take.length, to); i++) take[i] += level * Math.sin(step * i); }
    window.asSung = () => { take.set(was); view.checkChoirTake(view.recorded); }; view.checkChoirTake(view.recorded);"""


# Two notes in turn in place of what was sung.
OTHER = NOISY.split("const part = ")[0] + """const rate = view.recorded.part.sampleRate; for (let i = 0; i < take.length; i++) take[i] = 0.2 * Math.sin((2 * Math.PI * (Math.floor(i / rate / 0.7) % 2 ? 330 : 392) * i) / rate);
    window.asSung = () => { take.set(was); view.checkChoirTake(view.recorded); }; view.checkChoirTake(view.recorded);"""


# The tune an octave and a fourth down and three seconds late, in a quiet room.
FAR = NOISY.replace("GAIN", "1").replace("* 10 ** (-15 / 20)", "* 10 ** (-45 / 20)").replace("note.pitch - 69", "note.pitch - 17 - 69").replace("- late) * rate", "- late + 3) * rate")


def loopback(f):
    f.run(f"""const a = {AUDIO}; await a.unlock(); a.engine.setLoopback(true); await a.openMic();
        for (const route of ['speakers', 'wired', 'bluetooth']) localStorage.setItem(`stackapella.latency.${{a.audio.mic?.label ?? 'default'}}.${{route}}.${{a.engine.sampleRate}}`, '0');
        a.chooseRoute('wired');""")


def sent(f):
    """A take sung, stopped 22 s in, and sent: on the choir's page while it's made."""
    f.run("document.querySelector('[data-choir-record]').click()")
    singing(f)
    f.wait(f"{STORE}.session.position > 22", timeout=45, what="22 s sung")
    f.run("document.querySelector('[data-stop]').click()")
    f.wait("document.querySelector('[data-choir-make]:enabled, [data-choir-force]:enabled')", timeout=30, what="the review")
    f.run("document.querySelector('[data-choir-make]:enabled, [data-choir-force]:enabled').click()")
    f.wait("document.querySelector('[data-choir-wait]')", timeout=30, what="the choir being made")


def singing(f):
    f.wait(f"{TAKING} && {STORE}.session.countIn === null && {STORE}.session.recording", what="the singing")


def journey(f):
    failures = []
    f.go("/settings?api=mock&scenario=&as=signedOut", "document.querySelector('h1')")
    f.run(FLAGS)

    # 2. The take's screen.
    to_take(f)
    f.mic_checked()
    loopback(f)
    said = f.js(f"{READY}.innerText").lower()
    for words in ("Amazing Grace", t(f, "ownChoir.take.record"), t(f, "ownChoir.take.countHint", {"n": "3"}), t(f, "ownChoir.take.tuneOn")):
        assert words.lower() in said, f"{words!r} not on the take's screen: {said}"
    assert f.js("document.querySelectorAll('[data-choir-word-line]').length") == 3, "every line they'll sing"
    assert f.js("[...document.querySelectorAll('.bubble-record')].filter((e) => e.getClientRects().length).length") == 1, "one Record"
    assert f.js(OTHERS) == [], f"something else to press: {f.js(OTHERS)}"
    box = f.js("(() => { const r = document.querySelector('[data-choir-record]').getBoundingClientRect(); return { bottom: r.bottom, height: innerHeight }; })()")
    assert box["bottom"] <= box["height"], f"Start recording is off the screen: {box}"
    f.no_sideways("the take's screen")
    f.shot("ready")
    checked(f, "own_choir_take-ready", failures)
    assert f.js("document.querySelectorAll('[data-choir-hear]').length") == 1, "one way to hear it"
    # The tune first, its words lit; then off again.
    f.run("document.querySelector('[data-choir-hear]').click()")
    f.wait(f"{STORE}.session.playing && document.querySelector('[data-choir-word-line=now]')", timeout=30, what="the tune, its line lit")
    f.shot("hearing")
    f.run("document.querySelector('[data-choir-hear]').click()")
    f.wait(f"!{STORE}.session.playing && !document.querySelector('[data-choir-word-line=now]')", what="stopped")
    # The tune while they sing: on with headphones; off, nothing plays; on again.
    assert f.js(f"{STORE}.session.hearing.recordGuide") is True, "the guide isn't on for a first take"
    f.run(f"{SWITCH}.click()")
    f.wait(f"{STORE}.session.project.choir.noHeadphones === true && {READY}.innerText.includes({json.dumps(t(f, 'ownChoir.take.tuneOff'))})", what="the tune off")
    f.shot("tune-off")
    f.run(f"{SWITCH}.click()")
    f.wait(f"{STORE}.session.project.choir.noHeadphones === false && {SWITCH}.getAttribute('aria-checked') === 'true'", what="the tune on")

    # In their key: a take moved to the note they sang (three semitones down here) plays its tune there too.
    moved = f.js("""(async () => { const { clipTemplate, tunePart } = await import('/js/own-choir.js'); const { startFromTemplate } = await import('/js/stores/projects.js');
        const clip = await clipTemplate(); const p = await startFromTemplate(clip, { transpose: -3, keyChosen: true, focusKey: tunePart(clip), choir: { requestId: null, forTemplateId: 'amazing-grace', noHeadphones: false, whole: false } });
        (await import('/js/router.js')).navigate(`/p/${p.id}/sing`); return p.id; })()""")
    f.wait(f"{STORE}.session.project?.id === {json.dumps(moved)} && {READY}", what="a take in another key")
    f.run("document.querySelector('[data-choir-hear]').click()")
    f.wait(f"{STORE}.session.playing && document.querySelector('[data-choir-word-line=now]')", timeout=30, what="its tune")
    heard = f.js(f"""(async () => {{ const {{ session }} = {STORE}; const {{ engine }} = await import('/js/audio.js'); const {{ guideId }} = await import('/js/practice.js'); const {{ trackInWorker }} = await import('/js/pitchtrack.js');
        const focus = session.parts.find((p) => p.id === session.practice.focus); const note = session.project.template.parts.find((p) => p.key === focus.templatePartKey).guide.notes[0];
        const buffer = engine.parts.get(guideId(focus.id)).buffer; const from = Math.round(note.beat * session.beatSeconds * buffer.sampleRate); const samples = buffer.getChannelData(0).slice(from, from + Math.round(note.length * session.beatSeconds * buffer.sampleRate));
        const track = await trackInWorker(samples, buffer.sampleRate); const hz = [...track.hz].filter((v) => v > 0).sort((a, b) => a - b);
        return [note.pitch, 69 + 12 * Math.log2(hz[hz.length >> 1] / 440)]; }})()""")
    assert abs(heard[1] - (heard[0] - 3)) < 0.6, f"the tune isn't in their key: written {heard[0]}, heard {heard[1]}"
    f.run("document.querySelector('[data-choir-hear]').click()")
    f.wait(f"!{STORE}.session.playing", what="stopped")
    to_take(f)
    loopback(f)

    # 3. The take: the count, the words, Cancel, Start over.
    f.run("sessionStorage.removeItem('stackapella.headphones'); document.querySelector('[data-choir-record]').click()")
    f.wait(f"{TAKING} && document.querySelector('[data-count-big] span')", what="the count")
    assert not f.js("!!document.querySelector('[data-headphones]')"), "headphones asked again"
    assert not f.js("document.querySelector('[data-choir-start-over]')"), "Start over through the count"
    f.wait("document.querySelector('[data-count-big] span')?.textContent.trim() === '1'", timeout=15, what="counted down to 1")
    f.shot("count-in")
    singing(f)
    f.wait(f"document.querySelector('[data-choir-line]') && {STORE}.session.position > 2", timeout=15, what="the words")
    assert f.js("!!document.querySelector('[data-choir-line-of]') && !!document.querySelector('[data-choir-next]')"), "which line, or the next one, missing"
    assert f.js("!!document.querySelector('[data-choir-lane] canvas') && !document.querySelector('[data-settings-open]')"), "the melody, and no settings"
    assert f.js("document.querySelectorAll('[data-choir-take-progress]').length") == 1, "one progress bar"
    f.no_sideways("the take")
    f.shot("singing")
    checked(f, "own_choir_take-singing", failures)
    f.run("document.querySelector('[data-choir-start-over]').click()")
    f.wait(f"{STORE}.session.countIn !== null && {STORE}.session.recording", timeout=15, what="counted in again")
    f.run("document.querySelector('[data-choir-cancel]').click()")
    f.wait(f"{READY} && !{STORE}.session.recording", what="back, nothing kept")
    assert not f.js(f"{STORE}.session.parts.some((p) => p.frames > 0)"), "a cancelled take was kept"

    # 4. A kind way on: stopped in the count-in, and a mic that hears nothing.
    f.run("document.querySelector('[data-choir-record]').click()")
    f.wait(f"{TAKING} && document.querySelector('[data-count-big] span')", what="the count")
    f.run("document.querySelector('[data-stop]').click()")
    f.wait(f"document.querySelector('[data-choir-take-problem]')?.innerText.includes({json.dumps(t(f, 'ownChoir.take.stopped'))})", what="stopped before singing, said")
    f.shot("stopped")
    f.run(f"const a = {AUDIO}; a.engine.setLoopback(false); window.realInput = a.engine.inputLevel;")
    # A mic refused: the mic help, and Back still goes to the choir's page.
    f.run(f"""const a = {AUDIO}; a.closeMic(); window.realGet = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
        navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('Permission denied', 'NotAllowedError'));
        document.querySelector('[data-choir-record]').click();""")
    f.wait("document.querySelector('[data-mic-help]')", what="the mic help")
    f.shot("mic-refused")
    f.run("navigator.mediaDevices.getUserMedia = window.realGet; (await import('/js/mic-help.js')).closeMicHelp();")
    f.run(f"{READY}.querySelector('[data-header-btn]').click()")
    f.wait(f"location.pathname === '{PAGE}' && document.querySelector('[data-choir-start]')", what="back on the choir's page")

    # 5. The tune off; a friend's choir; the whole song.
    to_take(f, headphones=False)
    assert f.js(f"{SWITCH}.getAttribute('aria-checked')") == "false", "no headphones, and the tune on"
    f.run(f"(await import('/js/own-choir.js')).keepJoin({STORE}.session.project.id, {{ token: 'abc', owner: 'Ada', parts: ['alto'] }}); window.take = '/p/' + {STORE}.session.project.id + '/sing'; (await import('/js/router.js')).navigate('/settings');")
    f.wait("location.pathname === '/settings'", what="away")
    f.run("(await import('/js/router.js')).navigate(window.take)")
    f.wait(f"{READY}?.innerText.toLowerCase().includes({json.dumps(t(f, 'ownChoir.take.eyebrowFor', {'name': 'Ada'}).lower())})", what="joining a friend's choir")
    to_take(f, whole=True)
    f.wait("document.querySelectorAll('[data-choir-word-line]').length === 4", what="the whole song")
    f.shot("whole")
    before = f.js("location.pathname")
    f.run(f"{SWITCH}.click()")
    f.wait(f"location.pathname !== {json.dumps(before)} && {SWITCH}?.getAttribute('aria-checked') === 'false' && document.querySelectorAll('[data-choir-word-line]').length === 3", timeout=20, what="its opening, with nothing playing")
    assert f.js(f"{STORE}.session.project.choir.whole") is False, "still the whole song"
    f.wait(f"(async () => {{ const db = await import('/js/db.js'); return (await db.all('projects')).filter((p) => p.choir && !p.deleted).length === 1; }})()", what="one take's project, not two")

    # 6. Sung to its end.
    if not os.environ.get("SHORT"):
        to_take(f)
        loopback(f)
        f.run("document.querySelector('[data-choir-record]').click()")
        singing(f)
        f.wait("document.querySelector('[data-choir-review]')", timeout=60, what="stopped by itself at the song's end")
        f.wait("document.querySelector('[data-choir-next-parts]')", what="what it becomes")
        f.no_sideways("the review")
        f.shot("review")
        checked(f, "own_choir_take-review", failures)
        # Nothing happens until they tap.
        f.pause(12) if hasattr(f, "pause") else f.run("await new Promise((r) => setTimeout(r, 12000))")
        assert not f.js("!!globalThis.mockChoirClip") and f.js("!!document.querySelector('[data-choir-review]')"), "the take was sent by itself"
        # Talk behind it (in place of the take just sung, then put back): said before it's sent, with what to do, and Sing again first.
        for problem, gain in (("noisy", 1), ("noisyQuiet", 0.25)):
            f.run(NOISY.replace('GAIN', str(gain)))
            f.wait(f"document.querySelector('[data-choir-check={problem}]')?.innerText.includes({json.dumps(t(f, 'ownChoir.check.' + problem))})", timeout=30, what=f"{problem}, said")
            assert f.js("!!document.querySelector('.btn-primary[data-choir-again]') && !!document.querySelector('[data-choir-force]') && !document.querySelector('[data-choir-make]')"), "Sing again isn't the way on"
            f.no_sideways(problem)
            f.shot(problem)
            checked(f, f"own_choir_take-{problem}", failures)
            f.run("window.asSung()")
        # Another tune in it (two notes, in turn): said before the room, with the tune to hear right there, which their take keeps out of.
        f.run(OTHER)
        f.wait(f"document.querySelector('[data-choir-check=tune]')?.innerText.includes({json.dumps(t(f, 'ownChoir.check.tune', {'song': 'Amazing Grace'}))})", timeout=30, what="no tune in it, said")
        assert f.js("!!document.querySelector('.btn-primary[data-choir-again]') && !document.querySelector('[data-choir-make]')"), "Sing again isn't the way on"
        f.no_sideways("tune")
        f.shot("tune")
        checked(f, "own_choir_take-tune", failures)
        hear = "document.querySelector('[data-choir-hear-tune]')"
        f.run(f"{hear}.click()")
        f.wait(f"{STORE}.session.playing && {STORE}.session.position > 0.5 && {hear}.innerText.trim() === {json.dumps(t(f, 'ownChoir.take.stop'))}", timeout=30, what="the tune, from the review")
        heard = f.js(f"""(async () => {{ const {{ engine }} = await import('/js/audio.js'), {{ guideId }} = await import('/js/practice.js'), {{ session }} = {STORE}; const id = session.practice.focus;
            const loud = (x) => engine.parts.get(x)?.gain?.gain.value ?? null; return [session.reviewing, session.practice.mode, loud(guideId(id)), loud(id)]; }})()""")
        assert heard[0] is False and heard[1] == "singAlong", f"the take plays over the tune: {heard}"
        f.run("document.querySelector('[data-choir-listen-take]').click()")
        f.wait(f"{STORE}.session.playing && {STORE}.session.reviewing && {hear}.innerText.trim() === {json.dumps(t(f, 'ownChoir.take.hearTune'))}", timeout=20, what="their take in its place")
        f.run("document.querySelector('[data-choir-listen-take]').click()")
        f.wait(f"!{STORE}.session.playing", what="stopped")
        f.run("window.asSung()")
        # As it was sung there's no one tune in it: the mock's mic hears every part that plays.
        f.wait("document.querySelector('[data-choir-check=tune]') && document.querySelector('[data-choir-force]:enabled')", timeout=30, what="the take as it was sung")
        # Listen, and move about in it.
        f.run("const r = document.querySelector('[data-choir-seek]'); r.value = '10'; r.dispatchEvent(new Event('input')); r.dispatchEvent(new Event('change'));")
        f.wait(f"Math.abs({STORE}.session.position - 10) < 0.2", what="moved to 10 s")
        f.run("document.querySelector('[data-choir-listen-take]').click()")
        f.wait(f"{STORE}.session.playing && {STORE}.session.position > 10.4", timeout=20, what="playing from there")
        f.run("document.querySelector('[data-choir-listen-take]').click()")
        f.wait(f"!{STORE}.session.playing && {STORE}.session.position > 10", what="paused there")
        # Singing it again, given up: the take they had is still there.
        f.run("document.querySelector('[data-choir-sing-again], [data-choir-again]').click()")
        f.wait(f"{TAKING} && document.querySelector('[data-count-big] span')", timeout=20, what="the count")
        f.run("document.querySelector('[data-choir-cancel]').click()")
        f.wait("document.querySelector('[data-choir-review]')", what="the take they had")
        take = f.js("location.pathname")
        # Left: it waits. The choir's page brings them back to it, after a reload too, and it isn't saved to the account as a song is.
        f.run("document.querySelector('[data-choir-review] [data-header-btn]').click()")
        f.wait("document.querySelector('[data-choir-waiting-take]')", what="the take waiting")
        f.go(f"{PAGE}?api=mock&scenario=&as=member{LANG}", "document.querySelector('[data-choir-agree], [data-choir-waiting-take]')")
        f.run("document.querySelector('[data-choir-agree]')?.click()")
        f.wait("document.querySelector('[data-choir-waiting-take]')", what="the take still waiting")
        f.no_sideways("the take waiting")
        f.shot("waiting")
        checked(f, "own_choir_take-waiting", failures)
        kept = f.js(f"""(async () => {{ const db = await import('/js/db.js'); const {{ staysOnDevice }} = await import('/js/sync.js');
            const p = (await db.all('projects')).find((x) => x.choir && !x.choir.requestId); return [staysOnDevice(p), p.choir.whose, (await import('/js/stores/account.js')).account.me.id]; }})()""")
        assert kept[0] is True and kept[1] == kept[2] and kept[1] is not None, f"whose take it is, and that it stays here: {kept}"
        # Anywhere else in the app, the choir's banner brings them back to it.
        f.go(f"/settings?api=mock&scenario=&as=member{LANG}", "document.querySelector('h1')")
        f.run("await (await import('/js/stores/projects.js')).loadProjects(); await (await import('/js/own-choir-state.js')).loadOwnChoir({ force: true })")
        f.wait("document.querySelector('[data-choir-banner][data-state=take]')", what="the banner")
        f.shot("banner")
        f.run("document.querySelector('[data-choir-banner-open]').click()")
        f.wait("document.querySelector('[data-choir-review]')", timeout=20, what="the review, from the banner")
        f.go(f"{PAGE}?api=mock&scenario=&as=member{LANG}", "document.querySelector('[data-choir-waiting-take]')")
        # Someone else signed in here: not listed, not heard, not sent. Back as themselves: it's there.
        hidden = f.js(f"""(async () => {{ const {{ account }} = await import('/js/stores/account.js'); const s = await import('/js/stores/projects.js'); const me = account.me;
            const id = {json.dumps(take)}.split('/')[2]; const seen = async () => [s.projects.all.some((p) => p.id === id), s.projects.list.some((p) => p.id === id), !!(await s.openProject(id))];
            account.me = {{ ...me, id: 'someone-else' }}; await s.loadProjects(); const theirs = await seen();
            account.me = null; await s.loadProjects(); const nobody = await seen();
            account.me = me; await s.loadProjects(); return [theirs, nobody, await seen()]; }})()""")
        assert hidden == [[False, False, False], [False, False, False], [True, True, True]], f"another account's take: {hidden}"
        # Sing it again asks first.
        f.run("document.querySelector('[data-choir-take-drop]').click()")
        f.wait(f"document.querySelector('[role=dialog]')?.textContent.includes({json.dumps(t(f, 'ownChoir.waiting.dropTitle'))})", what="asked first")
        f.click(t(f, "ownChoir.waiting.dropNo"))
        f.run("document.querySelector('[data-choir-take-open]').click()")
        f.wait("document.querySelector('[data-choir-review]')", timeout=20, what="back at the review")
        # The tune sung an octave and a fourth down, begun three seconds late: nothing said against it, and it's sent with the key and the start it has.
        f.run(FAR)
        f.wait("document.querySelector('[data-choir-make]:enabled') && !document.querySelector('[data-choir-check]')", timeout=30, what="the tune found, low and late")
        f.shot("far")
        f.run("document.querySelector('[data-choir-make]:enabled').click()")
        f.wait("document.querySelector('[data-choir-wait]')", timeout=30, what="the choir being made")
        sent_as = f.js("(({ clipTranspose, octave, frames, sampleRate }) => [clipTranspose, octave, frames / sampleRate])(globalThis.mockChoirClip)")
        assert sent_as[:2] == [-5, -12] and sent_as[2] < 25.5, f"sent as it was played, not as it was sung: {sent_as}"
        assert f.js("!!globalThis.mockChoirClip?.sha256 && !globalThis.mockChoirClip.auto"), "not sent by the tap"
        f.wait("document.querySelectorAll('[data-choir-wait] [data-choir-part]').length === 4", what="each part's state")
        f.no_sideways("the wait")
        f.shot("wait")
        checked(f, "own_choir_take-wait", failures)
        f.run("document.querySelector('[data-choir-email-off]').click()")
        f.wait("document.querySelector('[data-choir-email-done]')", what="the email turned off")
        f.wait("(async () => !(await (await import('/js/db.js')).all('projects')).some((p) => p.choir && !p.choir.requestId))()", what="the take gone from here once sent")
        counted = f.js("(async () => { (await import('/js/usage.js')).send(); return (globalThis.countsSent ?? []).flatMap((b) => b.events.map((e) => e.kind ?? e)); })()")
        assert "choir_take_sent" in counted and "choir_auto_started" not in counted, counted
        assert f.js("!!localStorage.getItem('stackapella.ocStep.review')"), "the review's step wasn't counted"
    clear_projects(f)
    assert not failures, failures


if __name__ == "__main__":
    run("own_choir_take", journey)
