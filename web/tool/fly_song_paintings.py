"""The songs' own watercolors for Fly the Song (js/fly-song-painting.js): which file each song's is, where its subject is, and its name, written into that
script from the content's paintings.json and places.json, so the opening knows them before the app's own code is here. Run it again when a painting or a song's name changes:

    python3 -I tool/fly_song_paintings.py [the content repo's folder]     # by itself, the content linked into server/database

In the game a song's picture is a place, never a thing seen from close up (docs/design-rules.md): a song in places.json has a country painted for it (tool/fly_places.py),
which stands here instead of the painting its own page shows.

A song's line: the picture's number or 'place', its focus (across and down, in hundredths), the same for the wide one or nothing, a few letters of its files' own hash (the
server keeps an address for a year), the name, and its credit where the license asks for one. Python standard library only.
"""
import hashlib
import json
import re
import sys
from pathlib import Path

WEB = Path(__file__).resolve().parents[1]
SCRIPT = WEB / "js" / "fly-song-painting.js"
SIZES = ("wc-480", "wc-960", "wc-1440", "wc-wide-1440")


def content() -> tuple[Path, list[Path]]:
    if len(sys.argv) > 1:
        root = Path(sys.argv[1]) / "templates"
        return root / "library/stories", [root, root / "free", root / "library", root / "songs"]
    root = WEB.parent / "server/database/templates"
    return root / "stories", [root, WEB / "templates", WEB.parent / "contract/examples/templates"]


def main() -> None:
    stories, folders = content()
    lines = []
    places = stories / "places.json"
    pictures = json.loads((stories / "paintings.json").read_text())
    pictures |= {song: {"picture": "place", "focus": its["focus"], "credit": ""} for song, its in (json.loads(places.read_text()) if places.is_file() else {}).items()}
    for song, painting in sorted(pictures.items()):
        media = stories / "media" / song
        files = [media / f"{painting['picture']}-{size}.webp" for size in SIZES]
        if painting["picture"] == "place":
            files = [media / f"place-wc-{size}.webp" for size in ("480", "1440", "tall-480", "tall-960")]
        if not all(file.is_file() for file in (files if painting["picture"] == "place" else files[:3])):
            print(f"{song}: its files aren't all here, left out")
            continue
        file = next((folder / f"{song}.json" for folder in folders if (folder / f"{song}.json").is_file()), None)
        if not file:
            print(f"{song}: no such song, left out")
            continue
        spot = lambda focus: "".join(f"{int(n):02d} " for n in re.findall(r"\d+", focus)).strip()  # noqa: E731
        wide = spot(painting["wide"]) if painting.get("wide") and files[3].is_file() else ""
        mark = hashlib.md5(b"".join(f.read_bytes() for f in files if f.is_file())).hexdigest()[:8]
        lines.append(f"        {json.dumps(song)}: {json.dumps('|'.join((painting['picture'], spot(painting['focus']), wide, mark, json.loads(file.read_text())['title'], *([painting['credit']] if 'CC BY' in painting['credit'] else []))), ensure_ascii=False)},")
    script = SCRIPT.read_text()
    begin, end = "    // fly_song_paintings.py: begin\n", "    // fly_song_paintings.py: end\n"
    head, rest = script.split(begin)
    script = head + begin + "    var SONGS = {\n" + "\n".join(lines) + "\n    };\n" + end + rest.split(end)[1]
    SCRIPT.write_text(script)
    print(f"{len(lines)} songs, {len(script.encode()) / 1024:.1f} KB")


if __name__ == "__main__":
    main()
