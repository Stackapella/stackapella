"""Fly the Song flies any open song (docs/kite-game-plan.md, "Any song, and the picker" and "Geo rights and deep links"):
three songs of different meters and lengths, each flown to its end by kite.py's fake singer with every ring caught:
Amazing Grace (3/4), a shanty chosen in the picker (Leave Her, Johnny, 4/4) and For He's a Jolly Good Fellow's alto by its
link (6/8), whose take is the alto's. Then the links that fall back to the picker with nothing said (a song withheld where
the singer is, one not open yet, one there isn't). Signed in, no flight's score goes to a leaderboard.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT, SENT, SING, all_songs, lift_off, quiet_moment  # noqa: E402

LIBRARY = Path(__file__).resolve().parents[3] / "server/database/templates"  # server/tool/content.sh link puts them there
SHANTY = "leave-her-johnny"
JIG = "for-hes-a-jolly-good-fellow"
SONG = f"{ROOT}.dataset.kiteSongId"
PART = f"{ROOT}.dataset.kitePart"
PICKER = "document.querySelector('[data-flight-picker]')"
PICKS = "[...document.querySelectorAll('[data-flight-pick]')].map((b) => b.dataset.flightPick)"


def notes_of(template, key):
    """How many notes a part has, and how many beats they last together."""
    sung = next([n for n in p["guide"]["notes"] if n.get("pitch") is not None] for p in template["parts"] if p["key"] == key)
    return len(sung), sum(n["length"] for n in sung)


def opened(f, address):
    f.go(address, f"['ready', 'noDrawing'].includes({PHASE})")
    f.run(HEADPHONES)
    assert f.js(PHASE) == "ready", f"the game couldn't be drawn: {f.js(ROOT + '.dataset.kiteError')}"


def fly(f, part, label):
    """The song flown to its end, every ring caught, its take kept and scored on the part flown."""
    notes, beats = part
    f.run("""const { useTransport } = await import('/js/api.js'); const { mockFetch } = await import('/js/api-mock.js');
        globalThis.asked = []; useTransport((url, init = {}) => { globalThis.asked.push(init.operation); return mockFetch(url, init); });""")
    lift_off(f)
    # Syllables sung on at one pitch are one ring and one note to the singer: fewer notes, never a beat less.
    assert 0 < f.js(SING) <= notes, f"{label}: more than its {notes} notes are sung"
    flown = f.js(f"JSON.parse({ROOT}.dataset.kiteNotes).reduce((all, note) => all + note[1], 0)")
    assert beats is None or abs(flown - beats) < 0.05, f"{label}: {flown} of its {beats} beats are sung"
    rings = int(f.js(f"{ROOT}.dataset.kiteRings"))
    assert 0 < rings <= notes, f"{label}: {rings} rings for {notes} notes"
    quiet_moment(f, rings // 2, f"{label}: half its rings")
    f.shot(f"{label}-flying")
    f.wait(f"{PHASE} === 'done'", timeout=120, what=f"{label}: its end")
    through = f.js(f"{ROOT}.dataset.kiteThrough")
    assert through == str(rings), f"{label}: {through} of {rings}, {f.js(ROOT + '.dataset.kiteRingStates')}"
    f.wait("document.querySelector('[data-kite-take-score]')", timeout=60, what=f"{label}: its take's score")
    asked = f.js("globalThis.asked")
    assert "boards.scores.submit" not in asked, f"{label}: a flight is no part of the competition (Hillel, 2026-12-23): {asked}"
    f.run("await new Promise((r) => setTimeout(r, 3600))")
    f.no_sideways(f"{label}: the end")
    f.shot(f"{label}-end")


def taken(f, song, part):
    """The project of `song` on this device has a take on `part`, marked as flown."""
    return f.js(f"""(async () => {{ const db = await import('/js/db.js');
        const project = (await db.all('projects')).find((p) => p.template?.id === {json.dumps(song)});
        const slot = project && (await db.allBy('parts', 'projectId', project.id)).find((p) => p.templatePartKey === {json.dumps(part)});
        return !!slot?.recordedAt && slot.frames > 0 && slot.flownTakes?.length > 0; }})()""")


def journey(f):
    library = {song: json.loads((LIBRARY / f"{song}.json").read_text(encoding="utf-8")) for song in (SHANTY, JIG)}
    library[JIG].pop("hidden", None)  # listed here, whatever its own file says: a hidden song never is
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.run(f"sessionStorage.setItem('stackapella.mockLibrary', {json.dumps(json.dumps(library))})")

    # Amazing Grace by its link: its parts long enough to fly, the tune chosen. What opens with no link: kite_first.py.
    opened(f, "/fly-the-song?song=amazing-grace")
    assert f.js(SONG) == "amazing-grace" and f.js(PART) == "soprano", f"{f.js(SONG)}, {f.js(PART)}"
    assert not f.js("!!document.querySelector('[data-kite-part-name]')"), "the tune is the song: no part named"
    # One look in both skins (docs/design-rules.md): game mode never squares the buttons nor thins the heading.
    # The mic and what they listen on are a line of words, not a button's shape.
    look = f.js("""[...document.querySelectorAll('[data-kite-foot] button:not([data-kite-mic-change], [data-kite-listen-change]), [data-flight-choose]')].map((e) => parseFloat(getComputedStyle(e).borderRadius))
        .concat(Number(getComputedStyle(document.querySelector('[data-kite-intro] h1')).fontWeight))""")
    assert min(look[:-1]) >= 14 and look[-1] == 800, f"the start's own look: {look}"
    f.no_sideways("the start")
    f.shot("start-card")
    # A blocked mic is said on the start card, and the list still opens from there.
    f.run("""const md = navigator.mediaDevices; window.allowed = md.getUserMedia;
        md.getUserMedia = async () => { throw new DOMException('Permission denied', 'NotAllowedError'); };
        document.querySelector('[data-kite-start-button]').click();""")
    f.wait(f"{PHASE} === 'refused' && document.querySelector('[data-kite-refused]')", what="the mic refused")
    f.run("navigator.mediaDevices.getUserMedia = window.allowed; document.querySelector('[data-flight-choose]').click()")
    f.wait(PICKER, what="the list, after a refused mic")
    f.run("document.querySelector('[data-flight-close]').click()")
    f.wait(f"!{PICKER} && document.activeElement?.hasAttribute('data-flight-choose')", what="the start again, on the song")
    fly(f, (35, None), "amazing-grace")

    # The shanty, chosen in the picker after the flight: open songs only, found by a search.
    f.run("document.querySelector('[data-kite-another]').click()")
    f.wait(PICKER, what="the list of songs")
    all_songs(f)
    listed = f.js(PICKS)
    assert SHANTY in listed and "amazing-grace" in listed, listed
    assert "silent-night" not in listed, "a song not open yet is never offered"
    # Each with its picture, what there is to fly and how it went; Twinkle first, then the easiest to sing.
    f.wait("document.querySelectorAll('[data-flight-list] [data-flight-rings]').length >= 5", what="how many rings and how long")
    rows = f.js("[...document.querySelectorAll('[data-flight-list] [data-flight-pick]')].map((b) => ({ id: b.dataset.flightPick, said: b.querySelector('[data-flight-rings]')?.textContent ?? null, best: b.querySelector('[data-flight-best]')?.textContent.trim() ?? null, tall: b.offsetHeight, thumb: !!b.querySelector('.fly-thumb') }))")
    assert [row["id"] for row in rows][:3] == ["twinkle-twinkle-little-star", "michael-row", "amazing-grace"], f"Twinkle, then the easiest: {rows}"
    assert rows[0]["said"] == "24 rings · 0:36" and rows[0]["best"] is None and rows[2]["best"], f"the one just flown has their best: {rows}"
    assert all(row["thumb"] and row["tall"] >= 48 for row in rows), rows
    # Who took a painting's photo is said at the list's foot, by song and with its license, not in the rows.
    given = f.js("(() => { const all = document.querySelector('[data-flight-credits]'); return all && { rows: document.querySelectorAll('[data-flight-list] [data-flight-credit]').length, said: [...all.querySelectorAll('[data-flight-credit]')].map((li) => li.textContent), high: all.querySelector('summary').offsetHeight }; })()")
    assert given and given["rows"] == 0 and given["high"] >= 44 and given["said"] and all("CC BY" in one and ":" in one for one in given["said"]), given
    f.run("document.querySelector('[data-flight-credits] summary').click()")
    room = f.js("(() => { const s = document.querySelector('[data-flight-credits]').closest('.fly-sheet').getBoundingClientRect(), l = document.querySelector('[data-flight-list]').getBoundingClientRect(); return [Math.round(s.top), Math.round(innerHeight - s.bottom), Math.round(l.height)]; })()")
    assert room[0] >= 0 and room[1] >= 0 and room[2] >= 120, f"the credits open, the songs still there: {room}"
    f.shot("credits")
    f.run("document.querySelector('[data-flight-credits] summary').click()")
    if f.size == "phone":  # with little height what's under the list scrolls with it, so the songs have the room
        for width, height, least in [(844, 390, 3), (568, 320, 2), (320, 568, 5), (390, 844, 6)]:
            f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": height, "deviceScaleFactor": 2, "mobile": True})
            f.run("await new Promise((r) => setTimeout(r, 700))")
            seen = f.js("(() => { const s = document.querySelector('[data-flight-credits]').closest('.fly-sheet').getBoundingClientRect(), box = document.querySelector('[data-flight-rest]').getBoundingClientRect(), foot = Math.min(s.bottom, box.bottom); return { whole: [...document.querySelectorAll('[data-flight-list] [data-flight-pick]')].filter((b) => { const r = b.getBoundingClientRect(); return r.top >= box.top - 1 && r.bottom <= foot + 1; }).length, credits: document.querySelector('[data-flight-credits]').getBoundingClientRect().top < foot, out: [Math.round(s.top), Math.round(innerHeight - s.bottom)] }; })()")
            print(f"  the list at {width} x {height}: {seen}")
            f.shot(f"all-{width}")
            assert seen["whole"] >= least and min(seen["out"]) >= 0 and seen["credits"] == (height > 600), f"{width} x {height}: {seen}"
    # A tap on the small picture plays the song's first line, once, on the sound's own clock, and chooses nothing; a second tap stops it.
    hearing = "document.querySelector('[data-flight-hear].is-on:not([aria-busy=true])')?.dataset.flightHear ?? null"
    f.run("""window.lines = []; const start = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...at) { lines.push({ ahead: at[0] - this.context.currentTime, into: at[1] ?? 0, seconds: this.buffer.duration }); return start.apply(this, at); };""")
    small = f.js("[...document.querySelectorAll('[data-flight-hear]')].filter((b) => b.offsetHeight < 44 || b.offsetWidth < 44 || !b.getAttribute('aria-label')).length")
    assert small == 0 and not f.js("lines.length"), f"{small} too small or unnamed, or a line nobody asked for"
    f.run("document.querySelector('[data-flight-hear=michael-row]').click()")
    f.wait(f"{hearing} === 'michael-row'", timeout=20, what="its first line heard")
    line = f.js("lines")
    assert len(line) == 1 and 0 < line[0]["ahead"] < 0.2 and line[0]["seconds"] > 5, f"once, scheduled: {line}"
    f.shot("hearing")
    f.run("document.querySelector('[data-flight-hear=michael-row]').click()")
    f.wait(f"{hearing} === null", timeout=2, what="stopped by the second tap")
    f.run("document.querySelector('[data-flight-hear=michael-row]').click()")
    f.wait(f"{hearing} === 'michael-row'", timeout=5, what="and heard again")
    f.wait(f"{hearing} === null", timeout=15, what="over by itself")
    assert len(f.js("lines")) == 2 and f.js(SONG) == "amazing-grace" and f.js(f"!!{PICKER}"), "nothing chosen by listening"
    f.no_sideways("the picker")
    f.shot("picker")
    f.run("const s = document.querySelector('[data-flight-search]'); s.value = 'johnny'; s.dispatchEvent(new Event('input'))")
    f.wait(f"{PICKS}.join(' ') === '{SHANTY}'", what="the search")
    f.shot("picker-search")
    f.run(f"document.querySelector('[data-flight-pick={SHANTY}]').click()")
    f.wait(f"!{PICKER} && {SONG} === '{SHANTY}' && document.activeElement?.hasAttribute('data-kite-start-button')", what="the shanty chosen, Start next")
    assert f.js("location.search").startswith(f"?song={SHANTY}"), f.js("location.search")
    f.shot("shanty-start-card")
    fly(f, notes_of(library[SHANTY], "soprano"), "shanty")
    assert taken(f, SHANTY, "soprano"), "the shanty's take is its tune's"

    # A part by its link: the alto is the main path, all the way (no forks), and the take is the alto's.
    opened(f, f"/fly-the-song?song={JIG}&part=alto")
    assert f.js(SONG) == JIG and f.js(PART) == "alto", f"{f.js(SONG)}, {f.js(PART)}"
    assert f.js("document.querySelector('[data-kite-part-name]').textContent").strip() == "Alto", "the start says the alto is flown"
    f.shot("alto-link")
    fly(f, notes_of(library[JIG], "alto"), "jig-alto")
    assert f.js(f"{ROOT}.dataset.kiteForks") == "0", "a part's flight has no harmony paths"
    # A part flown leads on to its own page, unless there's a choir to be had, which comes first.
    f.run("(await import('/js/stores/account.js')).account.config.ownChoir = false")
    f.wait("document.querySelector('[data-kite-song]')", what="the way to the part's page")
    assert f.js("document.querySelector('[data-kite-song]').getAttribute('href')").endswith(f"/songs/{JIG}/alto")
    f.run("const a = document.querySelector('[data-kite-song]'); a.addEventListener('click', (e) => e.preventDefault(), { once: true }); a.click()")
    assert "kite_song" in f.js(SENT), "the way to the song's page is counted"
    assert taken(f, JIG, "alto"), "the take is the alto's"

    # A link to a part the song hasn't: its tune. Never an error.
    opened(f, "/fly-the-song?song=michael-row&part=descant")
    assert f.js(SONG) == "michael-row" and f.js(PART) == "soprano" and not f.js(f"!!{PICKER}")

    # Links that can't be flown here open the picker, with nothing said: withheld, not open yet, no such song.
    f.run(f"sessionStorage.setItem('stackapella.mockWithheld', JSON.stringify([{json.dumps(SHANTY)}]))")
    for asked in (SHANTY, "silent-night", "no-such-song"):
        opened(f, f"/fly-the-song?song={asked}&part=alto")
        f.wait(PICKER, what=f"the picker for {asked}")
        assert SHANTY not in f.js(PICKS), "a song withheld here was offered"
        assert not f.js("!!document.querySelector('[data-kite] [role=alert]')"), f"{asked}: nothing is said"
        assert f.js(SONG) == "twinkle-twinkle-little-star", "the song the game always opens on waits behind it"
    f.shot("link-falls-back")
    f.run("document.querySelector('[data-flight-close]').click()")
    f.wait("document.activeElement?.hasAttribute('data-flight-choose')", what="focus on the song")


if __name__ == "__main__":
    run("kite_songs", journey)
