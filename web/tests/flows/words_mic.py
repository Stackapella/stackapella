"""On your own in Sing's Words and Staff views opens the mic (js/words-mic.js; on since 2026-12-29), so the lane over
the words shows your voice. It opens before the song starts; someone who says no, or has no mic, sings on as before and isn't
asked again; it never opens where no lane shows, nor in a lesson's song or an AI choir's take. Opened mid-song instead (the mode changed as it plays), the other parts
keep their time and their loudness, and an iPhone whose audio has to be rebuilt plays on from where it was.
"""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import AUDIO, SESSION, clear_projects, new_song, t  # noqa: E402

NOT_ASKED = r"""(() => { const query = navigator.permissions.query.bind(navigator.permissions);
    navigator.permissions.query = async (d) => (d.name === 'microphone' ? { state: 'prompt', onchange: null } : query(d)); })()"""
# How each ask went, in order with the song's start: 'ask', then 'play' once something sounds.
WATCH = f"""const {{ engine }} = {AUDIO}; window.order = []; const get = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (c) => {{ window.order.push('ask'); if (window.refuse) throw new DOMException('no', window.refuse); return get(c); }};
    const play = engine.play.bind(engine); engine.play = (o) => {{ window.order.push('play' + (engine.mic ? ' with the mic' : '')); return play(o); }};"""
MIC = f"!!{AUDIO}.engine.mic"


def song(f, name, view="words", mode="own"):
    f.go(f"/p/{name}/sing", "document.querySelector('#app header')")
    f.wait(f"{SESSION}.session.parts.length > 3", what="the parts")
    f.run("sessionStorage.removeItem('stackapella.wordsMicNo')")
    f.run(f"""const s = {SESSION}; s.session.practice.sing = {{ ...(s.session.practice.sing ?? {{}}), way: 'whole', view: '{view}', fitSaid: true, keyChosen: true }};
        s.practise(s.session.parts.find((p) => p.templatePartKey === 'alto')); s.setMode('{mode}'); s.savePractice(); s.seek(0);""")
    f.wait("document.querySelector('[data-sing-view], [data-ui=view-switch]')", what="Sing")
    f.js(f"{AUDIO}.unlock()")
    f.run(WATCH)


def stop(f):
    f.run(f"await {SESSION}.stopPlayback(); {SESSION}.seek(0)")


def playing(f, why):
    f.wait(f"{SESSION}.session.playing && {AUDIO}.engine.playing", timeout=15, what=f"the song: {why}")


def voice(f):
    """A voice on your turn: the alto's own guide, over loopback, so the lane's dot is live."""
    f.js(f"{AUDIO}.engine.setLoopback(true)")
    f.run(f"""const {{ engine }} = {AUDIO}; const {{ renderPart }} = await import('/js/synth.js'); engine.preview(renderPart([{{ beat: 0, length: 4, pitch: 64 }}], {{ bpm: 60, sampleRate: engine.sampleRate }}), engine.sampleRate);""")


def journey(f):
    f.go("/voice", "document.querySelector('#app header, #app main')")
    f.mic_checked()
    clear_projects(f)
    name = new_song(f)

    # The mic allowed: it's open before the song, and the lane over the words has your dot; Staff too.
    for view in ("words", "staff"):
        song(f, name, view=view)
        f.run(f"{AUDIO}.closeMic()")
        f.click_t("studio.play")
        playing(f, view)
        assert f.js("window.order") == ["ask", "play with the mic"], f"{view}: {f.js('window.order')}"
        voice(f)
        f.wait("document.querySelector('[data-head=live]')", timeout=8, what=f"your dot over the {view}")
        # A bar before you come in, Get ready never stands on the lane your voice is drawn in.
        over = f.js("(() => { const card = document.querySelector('[data-get-ready]')?.getBoundingClientRect(); const lane = document.querySelector('[data-ui=sing-stage] canvas')?.getBoundingClientRect(); return card && lane ? card.top < lane.bottom && card.bottom > lane.top : null; })()")
        assert not over, f"{view}: Get ready over the lane"
        f.shot(f"{view}")
        stop(f)
        f.js(f"{AUDIO}.engine.setLoopback(false)")
    # Again: already open, so nothing is asked.
    f.run("window.order = []")
    f.click_t("studio.play")
    playing(f, "again")
    assert f.js("window.order") == ["play with the mic"], f"asked again: {f.js('window.order')}"
    stop(f)

    # Refused, or no mic here: the song plays, and the next turn doesn't ask.
    for refusal in ("NotAllowedError", "NotFoundError"):
        song(f, name)
        f.run(f"{AUDIO}.closeMic(); window.refuse = '{refusal}'")
        f.click_t("studio.play")
        playing(f, refusal)
        first = f.js("window.order")
        assert "ask" in first and first[-1] == "play", f"{refusal}: {first}"
        assert not f.js("!!document.querySelector('[role=dialog]')"), f"{refusal}: a message over the song"
        stop(f)
        f.run("window.order = []")
        f.click_t("studio.play")
        playing(f, f"{refusal}, again")
        f.js("new Promise((r) => setTimeout(r, 800))")
        assert f.js("window.order") == ["play"], f"{refusal}: asked again: {f.js('window.order')}"
        stop(f)

    # The view changed mid-turn, every way round: the mic stays open, nothing's asked twice, and the dot goes on.
    song(f, name)
    f.run(f"{AUDIO}.closeMic()")
    f.click_t("studio.play")
    playing(f, "before the view changes")
    for view in ("notes", "staff", "words"):
        f.run(f"const s = {SESSION}; s.session.practice.sing = {{ ...s.session.practice.sing, view: '{view}' }}")
        voice(f)
        f.wait("document.querySelector('[data-head=live]')", timeout=8, what=f"your dot, the view changed to {view}")
        assert f.js(MIC) and f.js("window.order") == ["ask", "play with the mic"], f"{view}: {f.js('window.order')}"
    assert f.js(f"{SESSION}.session.playing"), "the song stopped as the view changed"
    stop(f)
    f.js(f"{AUDIO}.engine.setLoopback(false)")

    # A lesson's song, and an AI choir's take, have their own mic: none from here, in Words.
    for what, project in (("a lesson's song", "{ course: { lessonId: '4-words' } }"), ("an AI choir's take", "{ choir: {} }")):
        other = new_song(f)  # its own, since what it's made into is kept with it
        song(f, other)
        f.run(f"{AUDIO}.closeMic(); Object.assign({SESSION}.session.project, {project}); window.order = []")
        f.run(f"await {SESSION}.togglePlay()")
        f.js("new Promise((r) => setTimeout(r, 1200))")
        assert not f.js(MIC) and "ask" not in f.js("window.order"), f"{what}: {f.js('window.order')}"
        stop(f)

    # Where nobody is to sing, it stays shut: Listen.
    song(f, name, mode="listen")
    f.run(f"{AUDIO}.closeMic()")
    f.click_t("studio.play")
    playing(f, "listening")
    f.js("new Promise((r) => setTimeout(r, 800))")
    assert f.js("window.order") == ["play"], f"listening: {f.js('window.order')}"

    # On your own chosen as it plays: the mic opens under the song, which keeps its time and its loudness.
    f.run(f"""const {{ engine }} = {AUDIO}; const s = {SESSION}; window.drift = []; window.gains = new Set(); const at = () => engine.positionSeconds() - engine.ctx.currentTime;
        const from = at(); const look = () => {{ if (!s.session.playing) return; const now = engine.positionSeconds(); if (now !== null) window.drift.push(Math.abs(at() - from)); window.gains.add(engine.playBus.gain.value + '/' + engine.voiceBus.gain.value); requestAnimationFrame(look); }}; look();
        s.setMode('own');""")
    f.wait(MIC, timeout=8, what="the mic, opened as it plays")
    f.js("new Promise((r) => setTimeout(r, 1500))")
    drift, gains = f.js("Math.max(...window.drift)"), f.js("[...window.gains]")
    assert f.js("window.drift.length") > 20 and drift < 0.03, f"the song moved {drift * 1000:.0f} ms as the mic opened"
    assert gains == ["1/1"], f"its loudness changed: {gains}"
    stop(f)

    # An iPhone whose mic opens at another rate: the audio is rebuilt, and the song plays on from where it was.
    song(f, name, mode="listen")
    f.run(f"{AUDIO}.closeMic()")
    f.run(f"""Object.defineProperty(navigator, 'userAgent', {{ get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', configurable: true }});
        const {{ engine, isAppleMobile }} = {AUDIO}; window.apple = isAppleMobile(); window.rate = engine.sampleRate; engine.micSampleRate = () => (window.rate === 48000 ? 44100 : 48000); {SESSION}.seek(3);""")
    assert f.js("window.apple"), "not taken for an iPhone"
    f.click_t("studio.play")
    playing(f, "on the iPhone")
    f.js("new Promise((r) => setTimeout(r, 900))")
    was = f.js(f"{SESSION}.session.position")
    f.run(f"{SESSION}.setMode('own')")
    f.wait(f"{AUDIO}.engine.sampleRate !== window.rate", timeout=10, what="the audio rebuilt at the mic's rate")
    f.js("new Promise((r) => setTimeout(r, 1500))")
    now, on = f.js(f"{SESSION}.session.position"), f.js(f"{SESSION}.session.playing && !!{AUDIO}.engine.playing")
    assert on and was < now < was + 4, f"the song after the rebuild: playing {on}, from {was} to {now}"
    stop(f)

    # The first time: why, before the song; Not now plays it without.
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": NOT_ASKED})
    f.run("localStorage.removeItem('stackapella.micExplained')")
    song(f, name)
    f.run("for (const k of Object.keys(localStorage)) if (/mic.*expl|expl.*mic/i.test(k)) localStorage.removeItem(k)")
    f.run(f"{AUDIO}.closeMic()")
    f.click_t("studio.play")
    f.wait("document.querySelector('[data-mic-primer]')", timeout=8, what="why, before the browser asks")
    assert f.js("window.order") == [], f"before they've answered: {f.js('window.order')}"
    f.shot("first-time")
    f.click_t("micHelp.notNow")
    playing(f, "after Not now")
    assert f.js("window.order") == ["play"], f"after Not now: {f.js('window.order')}"
    stop(f)


if __name__ == "__main__":
    run("words_mic", journey)
