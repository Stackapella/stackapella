"""Play along (docs/play-along-plan.md; Hillel's approval, 2026-12-01), the app's half, on the mock with its switch on:
- off for everyone until chosen: no I play row while the switch is off;
- Settings' I play, with Left-handed under a chosen instrument;
- a ?play=guitar link turns it on, said with Undo, and Undo puts back what was there;
- the song sheet's Play along row (asking the instrument first) and its facts' Easy chords and capo, opening the whole
  song in Words view;
- Session settings' Playing along: Easy or As written, the capo with its suggestion, Count me in, I play while I record,
  and the 55% speed;
- the arrow keys move to the next line and back;
- Record asks Playing while you sing? once, and the played take says its stars are off and goes up marked played.
The chord strip and the chords over the words are ai-design's (components/sing/chord-strip.js), checked in their flow.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from song_sheet import SHEET, past_first_week, sheet  # noqa: E402

AUDIO = "(await import('/js/audio.js'))"
SESSION = "(await import('/js/stores/session.js'))"
PREFS = "(await import('/js/stores/prefs.js')).prefs"


def t(f, key, values=None):
    return f.js(f"(await import('/js/i18n.js')).t({json.dumps(key)}, {json.dumps(values or {})})")


def journey(f):
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    f.run(f"sessionStorage.removeItem('stackapella.mockPlayAlong'); {PREFS}.play = null;")
    # Off: Settings has no I play.
    f.go("/settings?api=mock&scenario=&as=member", "document.querySelector('[data-settings-range]')")
    assert not f.js("!!document.querySelector('[data-settings-play]')"), "I play shown with the switch off"

    # The switch on: I play, Left-handed under a chosen instrument.
    f.run("sessionStorage.setItem('stackapella.mockPlayAlong', '1')")
    f.go("/settings?api=mock&scenario=&as=member", "document.querySelector('[data-settings-play]')")
    assert not f.js("!!document.querySelector('[data-settings-play-left]')"), "Left-handed before an instrument"
    f.run("const s = document.querySelector('[data-settings-play-instrument]'); s.value = 'ukulele'; s.dispatchEvent(new Event('change'));")
    f.wait("document.querySelector('[data-settings-play-left]')", what="Left-handed under Ukulele")
    f.run("document.querySelector('[data-settings-play-left]').click()")
    f.wait(f"{PREFS}.play?.instrument === 'ukulele' && {PREFS}.play.leftHanded === true", what="ukulele, left-handed, kept")
    f.run("document.querySelector('[data-settings-play]').scrollIntoView({ block: 'center' })")
    f.no_sideways("Settings' I play")
    f.shot("settings")

    # A ?play=guitar link: on, said with Undo; Undo puts the ukulele back.
    f.go("/?api=mock&scenario=&as=member&play=guitar", "document.querySelector('#app header')")
    f.wait(f"{PREFS}.play?.instrument === 'guitar'", what="the link's guitar")
    said = t(f, "settings.play.linkGuitar")
    f.wait(f"[...document.querySelectorAll('[data-toast-tone]')].some((e) => e.textContent.includes({json.dumps(said)}))", what="the link said")
    assert "play=" not in f.js("location.search"), f"?play= left in the address: {f.js('location.search')}"
    sent = f.js("(async () => { (await import('/js/usage.js')).send(); return (globalThis.countsSent ?? []).flatMap((b) => b.events.map((e) => e.kind)); })()")
    assert "pa_on:guitar" in sent, [k for k in sent if k.startswith("pa_")]
    f.shot("link")
    undo = t(f, "settings.play.undo")
    f.run(f"[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === {json.dumps(undo)}).click()")
    f.wait(f"{PREFS}.play?.instrument === 'ukulele'", what="Undo: the ukulele again")

    # The song sheet: its facts say the Easy chords and the capo; Play along opens the whole song in Words view.
    f.run(f"{PREFS}.play = {{ instrument: 'guitar', leftHanded: false, since: '2026-12-01' }};")
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#home-songs [data-song-card]') || document.querySelector('[data-browse-all]')")
    past_first_week(f)
    sheet(f, "Amazing Grace")
    facts = f.js(f"{SHEET}.querySelector('[data-song-facts]').textContent")
    assert "G C D" in facts and "capo 0" in facts, f"the sheet's facts: {facts}"
    f.wait(f"{SHEET}.querySelector('[data-song-play]')", what="Play along under More ways")
    f.shot("sheet")
    f.run(f"{SHEET}.querySelector('[data-song-play]').click()")
    f.wait("location.pathname.endsWith('/sing')", timeout=20, what="Sing")
    f.wait(f"({SESSION}).session.practice?.sing?.way === 'whole' && ({SESSION}).session.practice?.sing?.view === 'words'", timeout=20, what="the whole song in Words view")
    # Its part: the alto, as other flows choose it.
    f.run(f"""const s = {SESSION}; s.session.practice.sing = {{ ...(s.session.practice.sing ?? {{}}), fitSaid: true, keyChosen: true }};
        s.practise(s.session.parts.find((p) => p.templatePartKey === 'alto')); s.savePractice();""")

    # Session settings: Playing along.
    f.wait("document.querySelector('header [data-settings-open]')", what="Sing's header")
    f.run("document.querySelector('[data-settings-open]').click()")
    f.wait("document.querySelector('[data-play-settings]')", what="Playing along in Session settings")
    capo = f.js("document.querySelector('[data-play-capo-value]').textContent.trim()")
    assert capo == "0", f"Amazing Grace in G: capo {capo}"
    f.run("document.querySelector('[data-play-capo-up]').click()")
    f.wait("document.querySelector('[data-play-capo-value]').textContent.trim() === '1'", what="the capo up a fret")
    # Off the suggestion: one tap back.
    f.wait("document.querySelector('[data-play-capo-use]')", what="Use capo 0")
    f.shot("capo-moved")
    f.run("document.querySelector('[data-play-capo-use]').click()")
    f.wait("document.querySelector('[data-play-capo-value]').textContent.trim() === '0' && !document.querySelector('[data-play-capo-use]')", what="back on capo 0")
    f.run("document.querySelector('[data-play-capo-up]').click()")
    f.wait("document.querySelector('[data-play-capo-value]').textContent.trim() === '1'", what="the capo up again")
    speeds = f.js("[...document.querySelectorAll('[data-session-settings] [role=radio], [data-session-settings] [aria-pressed]')].map((b) => b.textContent.trim())")
    assert any("55" in s for s in speeds), f"no 55% for a player: {speeds}"
    assert f.js("!!document.querySelector('[data-play-count] [aria-checked=true], [data-play-count][aria-checked=true]')"), "Count me in not on for a player"
    f.run("document.querySelector('[data-play-settings]').scrollIntoView({ block: 'center' })")
    f.no_sideways("Playing along")
    f.shot("session-settings")
    f.press("Escape")
    f.wait("!document.querySelector('[data-session-settings]')", what="Session settings closed")

    # The arrow keys: the next line and back.
    first = f.js(f"({SESSION}).session.position")
    f.run("document.activeElement?.blur()")
    f.press("ArrowRight")
    f.wait(f"({SESSION}).session.position > {first} + 0.5", what="the next line")
    f.press("ArrowLeft")
    f.press("ArrowLeft")
    f.wait(f"({SESSION}).session.position <= {first} + 0.05", what="back a line")

    # Record: Playing while you sing? once, then the played take.
    f.run(f"const a = {AUDIO}; await a.unlock(); a.engine.setLoopback(true); sessionStorage.setItem('stackapella.headphones', '1');")
    f.mic_checked()
    record = t(f, "sing.recordPart", {"name": "Alto"})
    f.run(f"[...document.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === {json.dumps(record)}).click()")
    f.wait("document.querySelector('[data-played-ask], [role=dialog]') || (await import('/js/stores/session.js')).session.recording", timeout=15, what="a dialog or recording after Record")
    seen = f.js("(async () => document.querySelector('[role=dialog]')?.innerText.slice(0, 200) ?? 'recording: ' + String((await import('/js/stores/session.js')).session.recording))()")
    assert f.js("!!document.querySelector('[data-played-ask]')"), f"not Playing while you sing?: {seen}"
    f.shot("played-ask")
    f.run("document.querySelector('[data-played-yes]').click()")
    f.wait(f"({SESSION}).session.recording", timeout=30, what="recording")
    f.js("new Promise((r) => setTimeout(r, 4000))")
    f.run("(document.querySelector('[data-recording-disc]') ?? document.querySelector('[data-recording-stage] button.bubble-record')).click()")
    f.wait("document.querySelector('[data-played-take]')", timeout=30, what="the played take said")
    hint = t(f, "sing.play.reviewHint")
    assert f.js(f"document.body.innerText.includes({json.dumps(hint)})"), "the played take's hint"
    part = f.js(f"(async () => {{ const s = ({SESSION}).session; return s.parts.find((p) => p.takeId && p.playedTakes?.includes(p.takeId))?.id ?? null; }})()")
    assert part, "the take isn't marked played"
    sent = f.js("(async () => { (await import('/js/usage.js')).send(); return (globalThis.countsSent ?? []).flatMap((b) => b.events.map((e) => e.kind)); })()")
    assert {"pa_take", "pa_capo", "pa_pedal"} <= set(sent), [k for k in sent if k.startswith("pa_")]
    f.shot("played-take")
    f.run(f"sessionStorage.removeItem('stackapella.mockPlayAlong'); {PREFS}.play = null;")


if __name__ == "__main__":
    run("play_along", journey)
