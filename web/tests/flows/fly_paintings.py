"""A song's own watercolor as Fly the Song opens (js/fly-song-painting.js; docs/design-rules.md, "A song has one picture, and the game
shows it"): a link from a song's page or a part's, or to a friend's flight of one, opens on that song's painting and no other's, for a guest and for a member, whatever was
open before; a friend's link that doesn't say its song (they were all like that until 2026-12-26) names none. With the pictures missing, a song whose picture is a country made for the game opens on its land, and so do others, with nothing said and no
error, and the cards that choose a song keep their land.
"""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from kite import PHASE, ROOT  # noqa: E402

LIST = (Path(__file__).resolve().parents[2] / "js/fly-song-painting.js").read_text(encoding="utf-8")
PLACES = re.findall(r'"([a-z0-9-]+)": "place\|', LIST)
SENT = "performance.getEntriesByType('resource').map((r) => r.name.match(/song-media\\/(.+?)-wc-(.+?)\\.webp/)).filter(Boolean).map((m) => [m[1], m[2]])"
LINKS = (("song=amazing-grace", "amazing-grace", None), ("song=amazing-grace&part=alto", "amazing-grace", "alto"), ("song=michael-row&part=bass", "michael-row", "bass"), ("song=happy-birthday", "happy-birthday", None), ("with=gonegonegone&song=amazing-grace", "amazing-grace", None))
LAND = "!document.querySelector('[data-fly-painting]') && !document.querySelector('[data-kite] [role=alert]')"


def ready(f, address):
    f.go(address, f"['ready', 'noDrawing'].includes({PHASE})")
    assert f.js(PHASE) == "ready", f"{address}: the game couldn't be drawn: {f.js(ROOT + '.dataset.kiteError')}"


def journey(f):
    upright = f.js("innerHeight > innerWidth")
    # A friend's flight whose voice can't be had: it's gone, and there's a song to fly all the same.
    f.expected_errors += ["ERR_BLOCKED_BY_CLIENT"]
    f.chrome.send("Network.enable")
    f.chrome.send("Network.setBlockedURLs", {"urls": ["*/h/*.m4a*"]})
    for who in ("signedOut", "member"):
        f.go(f"/?api=mock&scenario=&as={who}", "document.querySelector('#app header')")
        f.run("sessionStorage.setItem('stackapella.mockFlySong', '1')")
        ready(f, "/fly-the-song?song=row-row-row")
        for link, song, part in LINKS:
            ready(f, f"/fly-the-song?{link}")
            assert f.js(f"{ROOT}.dataset.kiteSongId") == song and (part is None or f.js(f"{ROOT}.dataset.kitePart") == part), f"{who}, {link}: another song or part"
            f.wait(f"{SENT}.length > 0", what=f"{who}, {link}: its painting")
            sent = f.js(SENT)
            assert all(picture.split("/")[0] == song for picture, _ in sent), f"{who}, {link}: another song's painting: {sent}"
            first = f"{'tall-' if upright and song in PLACES else ''}480"
            assert sent[0][1] == first or not upright, f"{who}, {link}: {sent}, not the {first} first"
        for link in ("with=gonegonegone", "flown=gone"):
            f.go(f"/fly-the-song?{link}", "document.querySelector('[data-fly-paper]')")
            f.run("window.named = []; new MutationObserver(() => { const slip = document.querySelector('[data-fly-painting]'); if (slip) window.named.push(slip.textContent); }).observe(document.documentElement, { childList: true, subtree: true })")
            f.wait(f"{PHASE} === 'ready' && {ROOT}.dataset.kiteDrawn === ''", timeout=60, what=f"{link}: a song to fly all the same")
            # Once the song is known, its own painting is sent for to stand in if the picture is ever lost (js/flight-stand-in.js): no other song's.
            assert f.js("window.named") == [], f"{who}, {link}: a song named before anyone knows which song it is: {f.js('window.named')}"
            known = f.js(f"{ROOT}.dataset.kiteSongId")
            assert all(picture.split("/")[0] == known for picture, _ in f.js(SENT)), f"{who}, {link}: another song's painting than {known}'s: {f.js(SENT)}"

    # The pictures missing.
    assert sorted(PLACES) == ["maoz-tzur", "red-red-rose", "the-holly-and-the-ivy"], f"the countries made for the game: {PLACES}"
    f.chrome.send("Network.setBlockedURLs", {"urls": ["*/song-media/*"]})
    without = [*PLACES, "amazing-grace", "greensleeves", "silent-night"]
    for song in without:
        ready(f, f"/fly-the-song?song={song}")
        f.wait(LAND, timeout=5, what=f"{song}: its land, with nothing said")
    ready(f, "/fly-the-song?song=happy-birthday")
    f.wait(f"{ROOT}.dataset.kiteDrawn === ''", timeout=60, what="the land drawn")
    f.shot("no-picture")
    f.run("document.querySelector('[data-flight-choose]').click()")
    f.wait("document.querySelectorAll('[data-flight-four] .fly-pic-land').length > 1", what="the four songs")
    f.wait("[...document.querySelectorAll('[data-flight-four] .fly-pic-land')].every((e) => !e.querySelector('img') && e.style.backgroundImage.includes('/icons/fly/songs/'))", what="each card on its land")
    f.shot("no-pictures-to-choose-from")
    print(f"  {f.name}: {len(without)} songs open without their picture")


if __name__ == "__main__":
    run("fly_paintings", journey)
