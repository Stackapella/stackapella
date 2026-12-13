"""A song someone arrived at is their song (docs/first-song-plan.md, "People who don't fit the path"), in a preview
(?yoursong=1), against the mock. A part page's link opens Sing on that part; its take offers the next part by email, and says
how far they've got. Home then leads with the song's card: 1 part of its own N, in its colours, the next part the one primary,
and the song offered nowhere else. Its button opens Sing on the next part, over the one sung. With every part sung, and with
the preview off, Home has no card."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import clear_projects, t  # noqa: E402
from record_mix import heard_while_recording  # noqa: E402

AUDIO = "(await import('/js/audio.js'))"
SESSION = "(await import('/js/stores/session.js'))"
CARD = "document.querySelector('[data-your-song]')"
SONG = "michael-row"
HOME = "/?api=mock&scenario=&as=member&yoursong="
FOCUS = f"(async () => {{ const s = {SESSION}.session; return s.parts.find((p) => p.id === s.practice?.focus)?.templatePartKey ?? null; }})()"


def home(f, on="1"):
    f.go(HOME + on, "document.querySelector('#app header')")


def arrive(f):
    """The tenor's page's link, into Sing; the song's id."""
    f.go(f"{HOME}1&song={SONG}&part=tenor&ref=part-sung", "/^\\/p\\/[^/]+\\/sing$/.test(location.pathname)")
    f.wait(f"{SESSION}.session.practice?.sing?.way === 'whole' && {SESSION}.session.parts.length > 2", what="Sing on the whole song")
    return f.js("location.pathname.split('/')[2]")


def journey(f):
    home(f)
    clear_projects(f)
    f.run("localStorage.removeItem('stackapella.arrivalPart'); localStorage.removeItem('stackapella.arrivalSong'); localStorage.setItem('stackapella.weekSongAsked', '1')")
    f.mic_checked()
    f.run("sessionStorage.setItem('stackapella.headphones', '1')")
    f.run(f"""const a = {AUDIO}; await a.unlock(); await a.openMic();
        for (const route of ['speakers', 'wired', 'bluetooth']) localStorage.setItem(`stackapella.latency.${{a.audio.mic?.label ?? 'default'}}.${{route}}.${{a.engine.sampleRate}}`, '0');
        a.chooseRoute('wired');""")
    # From the tenor's page, into Sing: nothing is theirs until it's sung.
    project = arrive(f)
    assert f.js("localStorage.getItem('stackapella.arrivalSong')") == SONG, "the song they came for isn't kept"
    home(f)
    f.wait("(async () => (await import('/js/song-thread.js')).songThread.read)()", what="the thread read")
    assert not f.js(f"!!{CARD}"), "a card before a part is sung"

    # The take: its review offers the next part by email.
    assert arrive(f) == project, "a second copy of the song"
    f.js(f"{AUDIO}.unlock()")
    f.js(f"{AUDIO}.engine.setLoopback(true)")
    f.run(f"const s = {SESSION}; for (const p of s.session.parts) if (p.templatePartKey !== 'tenor' && !s.session.hearing.off.includes(p.id)) s.toggleHearing(p.id); s.setRecordGuide(true);")
    assert f.js(FOCUS) == "tenor", "not their part"
    f.press("r")
    heard_while_recording(f, "the song they came for", seconds=0.5)
    length = f.js(f"{SESSION}.session.contentLength")
    f.wait(f"!{SESSION}.session.recording && document.querySelector('[data-take-review]')", timeout=length + 40, what="the take's review")
    f.wait("document.querySelector('[data-take-review] [data-song-email]')", what="the next part by email")
    f.run("document.querySelector('[data-song-email]').scrollIntoView({ block: 'center' })")
    assert f.js("document.querySelector('[data-song-email-privacy]')?.href.endsWith('/legal/privacy#emails-we-send')"), "the line links the privacy policy's emails"
    f.no_sideways("the take's review")
    f.shot("review")
    f.run("document.querySelector('[data-song-email]').click()")
    f.wait("document.querySelector('[data-song-email-on]')", what="said yes")

    offered = f.js("document.querySelector('[data-review-record-next]').textContent.trim()")

    # Home leads with the song (in no choir group: the mock's member directs one, whose card would have the primary).
    home(f)
    f.run("""const { api } = await import('/js/api.js'); api.groups.list = async () => ({ data: [] });
        const { navigate } = await import('/js/router.js'); navigate('/settings'); await new Promise((r) => setTimeout(r, 300)); navigate('/');""")
    f.wait(f"location.pathname === '/' && {CARD} && !document.querySelector('[data-your-choir], [data-your-choir-skel]')", what="the song's card, and no choir's")
    names = f.js(f"[...{CARD}.querySelectorAll('[data-bar-name]')].map((b) => b.textContent.trim())")
    assert f.js(f"{CARD}.querySelector('h2').textContent.trim()") == "Michael, Row the Boat Ashore", "the card isn't titled with its song"
    total = len(names)
    assert f.js(f"{CARD}.querySelectorAll('[data-state=you]').length") == 1, "not one part theirs"
    assert t(f, "yourSong.card.countAny", {"count": 1, "total": total}) in f.js(f"{CARD}.innerText"), f.js(f"{CARD}.innerText")
    f.wait("document.querySelector('[data-lead]')", what="the plan")
    assert f.js(f"{CARD}.compareDocumentPosition(document.querySelector('[data-lead]')) & 4"), "the card isn't over the plan"
    assert f.js(f"{CARD}.querySelectorAll('.btn-primary').length") == 1 and not f.js("!!document.querySelector('[data-lead] .btn-primary')"), "not one primary"
    assert not f.js("!!document.querySelector('[data-came-for-lead]')") and not f.js("!!document.querySelector('[data-next-part]')"), "the song offered twice"
    f.no_sideways("Home with the song they came for")
    f.shot("home")
    nxt = f.js("(async () => (await import('/js/song-thread.js')).songThread.song.next)()")
    # (their range is the mock's, which the bass fits: not simply the first part left)
    assert f.js(f"(await import('/js/song-thread.js')).songThread.song.parts.find((p) => p.key === {json.dumps(nxt)}).name") in offered, f"the review offered {offered}, Home {nxt}"
    f.run(f"{CARD}.querySelector('[data-song-card-sing]').click()")
    f.wait(f"location.pathname === '/p/{project}/sing'", what="Sing")
    f.wait(f"{FOCUS}.then((key) => key === {json.dumps(nxt)})", what="on the next part")
    f.shot("next")

    # Off (only while the switch is: ?yoursong=0 can't turn the launch's constant off): no card. Every part sung: Home as it was.
    if not f.js("(await import('/js/your-song-on.js')).YOUR_SONG"):
        home(f, "0")
        f.wait("document.querySelector('[data-lead]')", what="Home with it off")
        f.js("new Promise((r) => setTimeout(r, 800))")
        assert not f.js(f"!!{CARD}"), "a card with the preview off"
    f.run(f"""const db = await import('/js/db.js'); const s = await import('/js/stores/projects.js');
        for (const p of await db.allBy('parts', 'projectId', {json.dumps(project)})) if (p.templatePartKey && !p.frames)
            await s.savePart({{ ...p, frames: 48000, sampleRate: 48000, peaks: [0.2, 0.4], offsetSeconds: 0, recordedAt: Date.now() }}, new Float32Array(48000).fill(0.05));""")
    home(f)
    f.wait("(async () => (await import('/js/song-thread.js')).songThread.read)()", what="the thread read")
    assert not f.js(f"!!{CARD}"), "a card with every part sung"
    clear_projects(f)
    f.run("localStorage.removeItem('stackapella.arrivalPart'); localStorage.removeItem('stackapella.arrivalSong')")


if __name__ == "__main__":
    run("song_arrived", journey)
