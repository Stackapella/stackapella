"""Cuts what the site shows of Fly the Song's film (App\\Support\\Site\\FlyFilm) from the finished film, never from the separate
recordings: a silent loop of it and its still. The public pages' card showed that loop until 2026-12-24; since then the card draws its own
flight (tool/fly_pitch_pictures.py), and the loop only stays in the film's manifest. In it a word is sung, the plane rises, a ring lights; the end melts into the beginning, so the turn isn't noticed, and the still is the loop's own
first frame.

    python3 tool/fly_loop.py wide.mp4 --start 5.6 --out folder                       a trial, in a folder
    python3 tool/fly_loop.py wide.mp4 --start 5.6 --site wide-small.mp4 tall-small.mp4   everything for the site

A trial writes loop.mp4, pitch.avif and pitch.webp. --site writes the stills into web/icons/fly/ (in git: the
film's two posters, the frame with its title) and loop.mp4, film-wide.mp4 and film-tall.mp4 into server/public/videos/fly/ (never
in git) with their manifest.json. That manifest is what turns the loop and the film on: commit it only once Hillel has approved
the film for the site, then upload with `php artisan app:fly-film:upload`. Needs ffmpeg and Pillow 11.3 or later, for AVIF.
"""
import argparse
import hashlib
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SIZE = "640:480"
MOST = 300_000  # bytes: a card's loop is no heavier than a picture or two


def run(*args):
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *map(str, args)], check=True)


def frame(film, at):
    with tempfile.TemporaryDirectory() as tmp:
        run("-ss", at, "-i", film, "-frames:v", 1, Path(tmp) / "still.png")
        return Image.open(Path(tmp) / "still.png").convert("RGB")


def main():
    ask = argparse.ArgumentParser(description="The card's loop and its still, cut from the film")
    ask.add_argument("film", type=Path)
    ask.add_argument("--start", type=float, default=5.6, help="seconds into the film where the melt begins")
    ask.add_argument("--end", type=float, help="where it turns back (4.8 seconds after the start)")
    ask.add_argument("--melt", type=float, default=0.4)
    ask.add_argument("--crop", default="1280:960:374:120", help="of a 1920 x 1080 frame: width:height:x:y, the words' paper, the plane above it and the notes to its right, with no piece of the clef's staff at the left")
    ask.add_argument("--fps", type=int, default=30)
    ask.add_argument("--crf", type=int, default=29)
    ask.add_argument("--title", type=float, default=2.0, help="seconds into the film where its title is fully up: the posters")
    ask.add_argument("--out", type=Path)
    ask.add_argument("--site", type=Path, nargs=2, metavar=("WIDE", "TALL"), help="the films to serve, small enough to stream")
    a = ask.parse_args()
    a.end = a.end or a.start + 4.8
    length = a.end - a.start - a.melt
    if not 3.5 <= length <= 5:
        sys.exit(f"The loop would last {length:.1f} s: 4 to 5 is what the card is made for.")
    if bool(a.out) == bool(a.site):
        sys.exit("Say --out <folder> for a trial, or --site <wide> <tall>.")
    videos = a.out or ROOT / "server/public/videos/fly"
    stills = a.out or ROOT / "web/icons/fly"
    videos.mkdir(parents=True, exist_ok=True)
    loop = videos / "loop.mp4"
    # [body] runs from after the melt to the end; [head], the melt's own seconds, comes up over the body's last ones.
    graph = (
        f"[0:v]crop={a.crop},scale={SIZE}:flags=lanczos,fps={a.fps},format=yuv420p,split[a][b];"
        f"[a]trim=start={a.melt},setpts=PTS-STARTPTS[body];[b]trim=end={a.melt},setpts=PTS-STARTPTS[head];"
        f"[body][head]xfade=transition=fade:duration={a.melt}:offset={length - a.melt:.3f}[v]"
    )
    run("-ss", a.start, "-t", a.end - a.start, "-i", a.film, "-filter_complex", graph, "-map", "[v]", "-an",
        "-c:v", "libx264", "-profile:v", "high", "-preset", "veryslow", "-crf", a.crf, "-pix_fmt", "yuv420p",
        "-g", 300, "-movflags", "+faststart", "-map_metadata", "-1", loop)
    if a.out:
        still = frame(loop, 0)
        still.save(stills / "pitch.webp", quality=72, method=6)
        still.save(stills / "pitch.avif", quality=52, speed=2)
    for f in (loop, *([stills / "pitch.webp", stills / "pitch.avif"] if a.out else [])):
        print(f"{f}  {f.stat().st_size:,} bytes")
    if loop.stat().st_size > MOST:
        sys.exit(f"The loop is over {MOST:,} bytes: raise --crf.")
    if a.site:
        for film, name, size in zip(a.site, ("wide", "tall"), ((960, 540), (540, 960))):
            shutil.copyfile(film, videos / f"film-{name}.mp4")
            frame(film, a.title).resize(size, Image.LANCZOS).save(stills / f"film-{name}.webp", quality=74, method=6)
        files = [{"name": f.name, "bytes": f.stat().st_size, "sha256": hashlib.sha256(f.read_bytes()).hexdigest()} for f in sorted(videos.glob("*.mp4"))]
        (videos / "manifest.json").write_text(json.dumps({"files": files}, indent=2) + "\n")
        print(f"{videos / 'manifest.json'}: commit it only once the film is approved for the site")


main()
