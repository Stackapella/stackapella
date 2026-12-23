"""Fly the Song flies any open song (docs/kite-game-plan.md, "Any song, and the picker" and "Geo rights and deep links"):
three songs of different meters and lengths, each flown to its end by kite.py's fake singer with every ring caught:
Amazing Grace (3/4), a shanty chosen in the picker (Leave Her, Johnny, 4/4) and For He's a Jolly Good Fellow's alto by its
link (6/8), whose take is the alto's. Then the links that fall back to the picker with nothing said (a song withheld where
the singer is, one not open yet, one there isn't), and the paper plane beside a board's score flown in the game.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT, SENT, SING, lift_off, quiet_moment  # noqa: E402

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
    # The mic's line is a line of words with Change at its end, not a button's shape.
    look = f.js("""[...document.querySelectorAll('[data-kite-foot] button:not([data-kite-mic-change]), [data-kite-name]')].map((e) => parseFloat(getComputedStyle(e).borderRadius))
        .concat(Number(getComputedStyle(document.querySelector('[data-kite-intro] h1')).fontWeight))""")
    assert min(look[:-1]) >= 14 and look[-1] == 700, f"the paper card's own look: {look}"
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
    listed = f.js(PICKS)
    assert SHANTY in listed and "amazing-grace" in listed, listed
    assert "silent-night" not in listed, "a song not open yet is never offered"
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
        assert f.js(SONG) == "amazing-grace", "the song the game opens on, once they've flown, waits behind it"
    f.shot("link-falls-back")
    f.run("document.querySelector('[data-flight-close]').click()")
    f.wait("document.activeElement?.hasAttribute('data-flight-choose')", what="focus on the song")

    # A part's board: a paper plane beside the score flown in the game, and only there.
    if f.skin == "serious":
        return  # boards are game mode's (boards.py checks calm shows none)
    f.go("/t/amazing-grace?api=mock&scenario=&as=member", "document.querySelector('[data-part-board] button')")
    f.run("""const api = await import('/js/api.js'); const { mockFetch } = await import('/js/api-mock.js');
        api.useTransport(async (url, init = {}) => { const answer = await mockFetch(url, init); if (init.operation !== 'boards.show') return answer;
            const json = await answer.json(); json.data.entries.forEach((e, i) => { e.source = i ? 'sing' : 'flight'; });
            return new Response(JSON.stringify(json), { status: 200, headers: { 'Content-Type': 'application/json' } }); });
        document.querySelector('[data-part-board] button').click();""")
    f.wait("document.querySelectorAll('[data-part-board] [data-board-entry]').length === 2", what="the board")
    assert f.js("[...document.querySelectorAll('[data-board-entry]')].map((e) => !!e.querySelector('[data-board-flown]'))") == [True, False]
    assert f.js("document.querySelector('[data-board-flown]').getAttribute('aria-label')") == f.js("(await import('/js/i18n.js')).t('boards.flown')")
    f.run("document.querySelector('[data-part-board]').scrollIntoView({ block: 'center' })")
    f.no_sideways("the board")
    f.shot("board-plane")


if __name__ == "__main__":
    run("kite_songs", journey)
