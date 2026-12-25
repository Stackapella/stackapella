"""Nothing while singing (docs/one-look-ux.md, rule 3), in Sing and in a lesson's take: from the count-in to the last note, the notes, the words
and the pitch. No pop-up, no praise, no multiplier, no run counted under the lane, no toast (a badge earned meanwhile waits), and no
line of your best take, though one is kept (seeded here from the part's own notes) and stays kept.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import AUDIO, SESSION, clear_projects, new_song, t  # noqa: E402

SEED = """const s = (await import('/js/stores/session.js')); const g = await import('/js/game/ghost.js');
    const part = s.session.parts.find((p) => p.templatePartKey === 'alto'); const tp = s.templatePart(part);
    const bpm = s.session.project.bpm || 80; const notes = tp.guide.notes; const end = Math.max(...notes.map((n) => n.beat + n.length)) * 60 / bpm;
    const frames = Math.floor(end * 20); const values = new Int16Array(frames);
    for (let i = 0; i < frames; i++) { const beat = (i / 20) * bpm / 60; const n = notes.find((m) => beat >= m.beat && beat < m.beat + m.length); values[i] = n ? Math.round((n.pitch + 0.3 * Math.sin(i / 3)) * 100) : 0; }
    const bytes = new Uint8Array(values.buffer); let text = ''; for (const b of bytes) text += String.fromCharCode(b);
    const { SCORING_VERSION } = await import('/js/scoring.js');
    g.keepDeviceGhost({ templateId: s.session.project.template.id, templateVersion: s.session.project.template.version, partKey: 'alto', scoringVersion: SCORING_VERSION }, { score: 88, rate: 20, startSeconds: 0, keyOffset: 0, pitches: btoa(text) });"""


QUIET = "!document.querySelector('[data-game-popup], [data-toast-tone=badge], [data-combo], .ge-popup, .ge-combo, .ge-ghost, [data-ghost], canvas[data-confetti]')"


def record(f):
    f.wait(f"!{SESSION}.session.recording && !{SESSION}.session.busy", timeout=30, what="ready to record")
    f.press("r")
    f.wait(f"{SESSION}.session.recording && {SESSION}.session.countIn === null && {SESSION}.session.position > {SESSION}.session.recordFrom + 2.5", timeout=40, what="recording, 2.5 s in")


def journey(f):
    f.go("/voice?api=mock&as=signedOut", "document.querySelector('#app header, #app main')")
    f.mic_checked()
    f.js(f"{AUDIO}.unlock()")
    f.js(f"{AUDIO}.engine.setLoopback(true)")
    f.run("sessionStorage.setItem('stackapella.headphones', '1'); localStorage.removeItem('stackapella.ghosts')")
    f.run(f"""const a = {AUDIO}; await a.openMic();
        for (const route of ['speakers', 'wired', 'bluetooth']) localStorage.setItem(`stackapella.latency.${{a.audio.mic?.label ?? 'default'}}.${{route}}.${{a.engine.sampleRate}}`, '0');
        a.chooseRoute('wired');""")
    clear_projects(f)
    song = new_song(f)
    f.go(f"/p/{song}/sing", "document.querySelector('#app header')")
    f.wait(f"{SESSION}.session.parts.length > 3", what="the parts")
    f.run(SEED)  # before the part is chosen: choosing it loads the ghost
    f.run(f"""const s = {SESSION}; s.session.practice.sing = {{ ...(s.session.practice.sing ?? {{}}), way: 'whole', fitSaid: true, keyChosen: true }};
        s.practise(s.session.parts.find((p) => p.templatePartKey === 'alto')); s.savePractice();""")
    f.wait("!document.body.innerText.includes(" + repr(t(f, "sing.chooser.yourPart")) + ")", what="past the chooser")
    f.run("await new Promise((r) => setTimeout(r, 500))")
    record(f)
    before = f.js("localStorage.getItem('stackapella.ghosts')")
    f.run("(await import('/js/game/badge-news.js')).sayBadges(['threeStars'])")
    for _ in range(4):
        assert f.js(QUIET), "something over the singer's notes"
        f.run("await new Promise((r) => setTimeout(r, 400))")
    words = f.js("document.querySelector('#app').innerText")
    assert "XP" not in words and "×" not in words, f"a reward while singing: {words[:300]}"
    f.no_sideways("recording")
    f.shot("recording")
    f.run("document.querySelector('[data-stop]')?.click()")
    f.wait(f"!{SESSION}.session.recording", what="stopped")
    # Said once the singing is over, never lost.
    f.wait("document.querySelector('[data-toast-tone=badge]')", what="the badge earned meanwhile, said after the take")
    assert before and f.js("localStorage.getItem('stackapella.ghosts')"), "the best take's line is still kept"
    clear_projects(f)


if __name__ == "__main__":
    run("quiet_take", journey)
