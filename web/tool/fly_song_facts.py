"""What each song is to fly, written into js/fly-song-facts.js for the game's list of all songs: rings, seconds, and how hard its tune is (that file's hardOf). Counted by the game's own
code (js/kite-game.js), so the list says what the start will. Run it again when a song is new or its notes change:

    python3 -I web/tool/fly_song_facts.py            # the content linked into server/database (server/tool/content.sh link)
    python3 -I web/tool/fly_song_facts.py --list 40  # and the easiest forty, to read

It serves /web itself on PORT (8719), and needs Google Chrome.
"""
import json
import os
import subprocess
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cdp import Chrome  # noqa: E402

WEB = Path(__file__).resolve().parents[1]
SCRIPT = WEB / "js" / "fly-song-facts.js"
FOLDERS = (WEB.parent / "server/database/templates", WEB / "templates")
COUNT = r"""(async (template) => {
    const [{ courseFrom, tuneOf }, { hardOf }, { partsToFly }] = await Promise.all([import('/js/kite-game.js'), import('/js/fly-song-facts.js'), import('/js/flight-songs.js')]);
    if (!partsToFly(template).length) return null;
    const course = courseFrom(template);
    const rings = course.notes.length;
    const notes = tuneOf(template).guide.notes.filter((note) => Number.isFinite(note.pitch));
    return [rings, Math.round(course.beats * course.secondsPerBeat), Math.round(hardOf(notes, { rings, secondsPerBeat: course.secondsPerBeat }) * 100)];
})(%s)"""


def main() -> None:
    songs = {}
    for folder in FOLDERS:
        for file in sorted(folder.glob("*.json")):
            song = json.loads(file.read_text(encoding="utf-8"))
            if isinstance(song, dict) and song.get("parts") and not song.get("hidden"):
                songs.setdefault(file.stem, song)
    port = os.environ.get("PORT", "8719")
    server = subprocess.Popen(["php", "-S", f"127.0.0.1:{port}", "-t", str(WEB), str(WEB / "tool" / "serve.php")], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, cwd=WEB)
    lines, left = {}, []
    try:
        time.sleep(0.5)
        chrome = Chrome(None, 800, 600, False)
        try:
            chrome.goto(f"http://127.0.0.1:{port}/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
            for name, song in sorted(songs.items()):
                facts = chrome.evaluate(COUNT % json.dumps(song))
                if facts:
                    lines[name] = facts
                else:
                    left.append(name)
        finally:
            chrome.close()
    finally:
        server.terminate()
    script = SCRIPT.read_text(encoding="utf-8")
    begin, end = "// fly_song_facts.py: begin\n", "// fly_song_facts.py: end\n"
    head, rest = script.split(begin)
    table = "".join(f"    '{name}': '{' '.join(map(str, facts))}',\n" for name, facts in lines.items())
    SCRIPT.write_text(f"{head}{begin}const SONGS = {{\n{table}}};\n{end}{rest.split(end)[1]}", encoding="utf-8")
    print(f"{len(lines)} songs, {SCRIPT.stat().st_size / 1024:.1f} KB; no flight in {', '.join(left) or 'none'}")
    if "--list" in sys.argv:
        for i, (name, (rings, seconds, hard)) in enumerate(sorted(lines.items(), key=lambda one: one[1][2])[: int(sys.argv[sys.argv.index("--list") + 1])], 1):
            print(f"{i:3} {songs[name]['title']}: {rings} rings, {seconds // 60}:{seconds % 60:02d}, {hard / 100:.2f}")


if __name__ == "__main__":
    main()
