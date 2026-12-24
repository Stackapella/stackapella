"""Draws the edge of Fly the Song's paper cards, web/icons/fly/paper-edge.svg (Hillel, 2026-12-22: "the paper cards"): a sheet
cut by hand, its edge a pixel out here and there, with its thin warm line and the shadow it stands on.

A CSS border image (js/flight-paper.js, css/input.css under [data-paper], and the shared flight's page): the browser cuts it
in nine, keeps the corners and runs the sides along a card of any size. Drawn once for each card, so nothing is worked out
while a plane flies. The waves come back to where they began at each piece's end, so the pieces meet.

And web/icons/fly/paper-torn.svg, the same sheet torn along a ruler instead of cut: the end card's and Share's (Hillel's own design,
2026-12-23). Its edge goes in and out by a few pixels, in slow bites and small ones.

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


TORN_OUT, TORN_CORNER, TORN_SIDE = 7, 24, 360
TORN = [(1, 0.7, 0.4), (3, 0.8, 2.1), (7, 0.75, 1.0), (13, 0.55, 4.0), (23, 0.45, 0.7), (41, 0.35, 2.9), (67, 0.2, 1.7)]


def torn():
    """The torn outline: every side's waves come back to where they began."""
    size = 2 * TORN_CORNER + TORN_SIDE
    low, high, inner = TORN_OUT, size - TORN_OUT, TORN_CORNER - TORN_OUT
    points = []
    for i in range(4):
        def off(s):
            wave = sum(a * (sin(2 * pi * n * s + p + 1.9 * i * n) - sin(p + 1.9 * i * n)) for n, a, p in TORN)
            return max(0.4, min(6.4, 3 + 0.95 * wave))  # never inside the card, whose own ground is square
        spin = [lambda x, y: (x, y), lambda x, y: (size - y, x), lambda x, y: (size - x, size - y), lambda x, y: (y, size - x)][i]
        points += [spin(TORN_CORNER + s / 240 * TORN_SIDE, low - off(s / 240)) for s in range(241)]
        for k in range(1, 14):  # a corner, soft but not round
            t = k / 14
            r = inner + 3 + 1.6 * sin(2 * pi * t) ** 2 + 0.7 * sin(pi * t) * sin(5 * pi * t + i * 1.9)
            points.append(spin(high - inner + r * sin(t * pi / 2), low + inner - r * cos(t * pi / 2)))
    return "M" + "L".join(f"{x:.1f} {y:.1f}" for x, y in points) + "Z", size


def write(name, size, body):
    out = Path(__file__).resolve().parents[1] / f"icons/fly/{name}.svg"
    out.write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 {size} {size}">{body}</svg>\n')
    print(out, out.stat().st_size)


if __name__ == "__main__":
    path = outline()
    write("paper-edge", SIZE, f'<path d="{path}" fill="{SHADE}" transform="translate(0 1.4)"/><path d="{path}" fill="{PAPER}" stroke="{LINE}" stroke-width="0.9"/>')
    path, size = torn()
    write("paper-torn", size, f'<path d="{path}" fill="{SHADE}" transform="translate(0 1.8)"/><path d="{path}" fill="{PAPER}" stroke="{LINE}" stroke-width="0.8"/>')
