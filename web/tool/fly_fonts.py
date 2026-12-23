"""Builds Fly the Song's two faces, web/fonts/alegreya-latin-800.woff2 and web/fonts/alegreya-sans-latin-700.woff2, and the
server's copies for its link pictures, server/resources/fonts/*.ttf (Hillel, 2026-12-22: "go with font A").

Alegreya at its ExtraBold, and Alegreya Sans Bold, cut to Latin for English, Spanish and German. Two things a canvas can't
ask a face for, and the flight's video is a canvas, are made the faces' own here: lining figures ("28 of 28 rings"), and a
word space a little wider (0.05 em), since the originals' is set for a page of text. The OFL reserves no name for either
face, so the cuts keep theirs.

A one-off local tool, never part of a build (no npm; fontTools from a throwaway venv):

    python3 -m venv /tmp/ft && /tmp/ft/bin/pip install fonttools brotli
    /tmp/ft/bin/python web/tool/fly_fonts.py 'Alegreya[wght].ttf' AlegreyaSans-Bold.ttf

The originals: https://github.com/huertatipografica/Alegreya and https://github.com/huertatipografica/Alegreya-Sans.
"""
from pathlib import Path
import sys

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parents[2]
UNICODES = (
    "U+0020-007E,U+00A0-00FF,U+0131,U+0152-0153,U+02C6,U+02DA,U+02DC,U+1E9E,U+2013-2014,U+2018-201A,"
    "U+201C-201E,U+2022,U+2026,U+2039-203A,U+20AC,U+2122,U+2212"
)
SPACES = (0x20, 0xA0)


def lining(font):
    """The old-style figures' code points moved to the lining ones."""
    table = font["GSUB"].table
    swaps = {}
    for record in table.FeatureList.FeatureRecord:
        if record.FeatureTag != "lnum":
            continue
        for index in record.Feature.LookupListIndex:
            for sub in table.LookupList.Lookup[index].SubTable:
                swaps.update(getattr(getattr(sub, "ExtSubTable", sub), "mapping", {}))
    cmap = font.getBestCmap()
    moved = {code: swaps[cmap[code]] for code in range(0x30, 0x3A) if cmap[code] in swaps}
    for cut in font["cmap"].tables:
        cut.cmap.update({code: glyph for code, glyph in moved.items() if code in cut.cmap})


def cut(source, weight, name, server):
    font = TTFont(source)
    if weight:
        font = instancer.instantiateVariableFont(font, {"wght": weight}, updateFontNames=True)
    lining(font)
    cmap = font.getBestCmap()
    for space in {cmap[code] for code in SPACES if code in cmap}:
        advance, side = font["hmtx"][space]
        font["hmtx"][space] = (advance + round(font["head"].unitsPerEm * 0.05), side)
    options = subset.Options()
    options.layout_features = ["kern", "liga", "ccmp", "locl", "mark"]
    options.hinting = False
    cutter = subset.Subsetter(options)
    cutter.populate(unicodes=subset.parse_unicodes(UNICODES))
    cutter.subset(font)
    font.flavor = None
    font.save(ROOT / "server/resources/fonts" / server)
    font.flavor = "woff2"
    font.save(ROOT / "web/fonts" / name)
    print(name, (ROOT / "web/fonts" / name).stat().st_size, server, (ROOT / "server/resources/fonts" / server).stat().st_size)


if __name__ == "__main__":
    cut(sys.argv[1], 800, "alegreya-latin-800.woff2", "Alegreya-ExtraBold.ttf")
    cut(sys.argv[2], None, "alegreya-sans-latin-700.woff2", "AlegreyaSans-Bold.ttf")
