"""Draws the edge of Fly the Song's paper cards, web/icons/fly/paper-edge.svg (Hillel, 2026-12-22: "the paper cards"): a sheet
cut by hand, its edge a pixel out here and there, with its thin warm line and the shadow it stands on.

A CSS border image (js/flight-paper.js, css/input.css under [data-paper], and the shared flight's page): the browser cuts it
in nine, keeps the corners and runs the sides along a card of any size. Drawn once for each card, so nothing is worked out
while a plane flies. The waves come back to where they began at each piece's end, so the pieces meet.

    python3 web/tool/paper_edge.py
"""
from math import cos, pi, sin
from pathlib import Path

OUT, CORNER, SIDE = 5, 20, 140  # how far the edge may reach past the card; a corner's piece; a side's
RADIUS = 15
SIZE = 2 * CORNER + SIDE
PAPER, LINE, SHADE = "#f8f1e2", "rgb(150 110 70 / 0.3)", "rgb(50 30 40 / 0.2)"

# (turns along a side, reach, phase): the long sides carry the small waves; the ends, often short, only slow ones.
LONG = [(1, 0.5, 0.4), (2, 0.3, 2.1), (5, 0.32, 1.0), (9, 0.22, 4.0), (14, 0.14, 0.7)]
SHORT = [(1, 0.45, 2.6), (2, 0.35, 0.3)]
BASE = 0.7


def reach(waves, at, turn):
    """How far out the edge is, `at` 0 to 1 along a side: the same at both ends."""
    return BASE + sum(a * (sin(2 * pi * n * at + p + turn * n) - sin(p + turn * n)) * 0.8 for n, a, p in waves)


def outline():
    low, high = OUT, SIZE - OUT
    points = []
    sides = [
        (LONG, 0.0, lambda s, d: (CORNER + s * SIDE, low - d)),
        (SHORT, 1.3, lambda s, d: (high + d, CORNER + s * SIDE)),
        (LONG, 2.2, lambda s, d: (SIZE - CORNER - s * SIDE, high + d)),
        (SHORT, 0.5, lambda s, d: (low - d, SIZE - CORNER - s * SIDE)),
    ]
    centers = [(high - RADIUS, low + RADIUS), (high - RADIUS, high - RADIUS), (low + RADIUS, high - RADIUS), (low + RADIUS, low + RADIUS)]
    for i, (waves, turn, place) in enumerate(sides):
        points += [place(k / 70, max(0.1, reach(waves, k / 70, turn))) for k in range(71)]
        cx, cy = centers[i]
        for k in range(1, 12):
            t = k / 12
            r = RADIUS + BASE + 0.45 * sin(pi * t) * sin(2 * pi * t + i * 1.9)
            angle = -pi / 2 + (i + t) * pi / 2
            points.append((cx + r * cos(angle), cy + r * sin(angle)))
    return "M" + "L".join(f"{x:.2f} {y:.2f}" for x, y in points) + "Z"


if __name__ == "__main__":
    path = outline()
    out = Path(__file__).resolve().parents[1] / "icons/fly/paper-edge.svg"
    out.write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{SIZE}" height="{SIZE}" viewBox="0 0 {SIZE} {SIZE}">'
        f'<path d="{path}" fill="{SHADE}" transform="translate(0 1.4)"/>'
        f'<path d="{path}" fill="{PAPER}" stroke="{LINE}" stroke-width="0.9"/></svg>\n'
    )
    print(out, out.stat().st_size)
