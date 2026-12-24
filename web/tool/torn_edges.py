#!/usr/bin/env python3
"""The torn watercolor edges of Fly the Song's page (css/fly-page.css, "Torn edges"): each a mask drawn here from noise, always
the same one, and written into the sheet between its two marker lines as an SVG in a data address. In the sheet, so a picture never
waits for one, or vanishes when one doesn't come.

    python3 -I web/tool/torn_edges.py            # write them
    python3 -I web/tool/torn_edges.py --check    # exit 1 if the sheet isn't what this draws

A mask is the paint itself, whole, and a wash a little outside it, paler, as wet paper takes it. It stretches to its picture, so each is
drawn near its picture's own shape. `torn` says which sides are torn; the others run off the page.
"""
import math
import random
import sys
from pathlib import Path

CSS = Path(__file__).resolve().parents[1] / "css" / "fly-page.css"
START, END = "/* Torn edges: written by tool/torn_edges.py. */", "/* End of the torn edges. */"
# name: (width, height, the torn sides with how deep each is, seed)
MASKS = {
    "hero": (640, 500, {"left": 32, "bottom": 42}, 5),
    "hero-tall": (400, 433, {"top": 24, "bottom": 32}, 11),
    "end": (640, 460, {"right": 38, "bottom": 24}, 23),
    "end-tall": (400, 433, {"bottom": 26}, 31),
}
CELL = 3


def noise(seed):
    """Smooth noise from -1 to 1, in four sizes at once: big bites, small ones, and flecks."""
    def lattice(ix, iy, octave):
        return random.Random(f"{seed}/{octave}/{ix}/{iy}").uniform(-1, 1)

    def at(x, y):
        total = 0
        for octave, (size, much) in enumerate(((88, 0.5), (36, 0.42), (15, 0.4), (6, 0.42))):
            fx, fy = x / size, y / size
            ix, iy = math.floor(fx), math.floor(fy)
            u, v = fx - ix, fy - iy
            u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
            a, b, c, d = (lattice(ix + i, iy + j, octave) for i, j in ((0, 0), (1, 0), (0, 1), (1, 1)))
            total += much * ((a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v)
        return total

    return at


def field(width, height, torn, seed):
    """How far inside the paint each point of a grid is (over 0 is paint), a cell wider than the mask all round."""
    rough = noise(seed)
    grid = []
    for j in range(-1, height // CELL + 2):
        row = []
        for i in range(-1, width // CELL + 2):
            x, y = i * CELL, j * CELL
            sides = {"left": x, "right": width - x, "top": y, "bottom": height - y}
            row.append(min([(sides[side] / deep - 0.95 + 0.95 * rough(x, y)) * deep for side, deep in torn.items()]))
        grid.append(row)
    return grid


def outlines(grid, level):
    """The closed lines where the field crosses `level` (marching squares), in the mask's own units."""
    rows, cols = len(grid), len(grid[0])
    value = lambda i, j: (grid[j][i] - level) if 0 <= i < cols and 0 <= j < rows else -1.0  # noqa: E731
    follow = {}
    for j in range(-1, rows):
        for i in range(-1, cols):
            a, b, c, d = value(i, j), value(i + 1, j), value(i + 1, j + 1), value(i, j + 1)
            code = (a > 0) | (b > 0) << 1 | (c > 0) << 2 | (d > 0) << 3
            if code in (0, 15):
                continue
            part = lambda p, q: p / (p - q)  # noqa: E731
            top, right = ("h", i, j), ("v", i + 1, j)
            foot, left = ("h", i, j + 1), ("v", i, j)
            spot = {}
            if (a > 0) != (b > 0):
                spot[top] = (i + part(a, b), j)
            if (b > 0) != (c > 0):
                spot[right] = (i + 1, j + part(b, c))
            if (d > 0) != (c > 0):
                spot[foot] = (i + part(d, c), j + 1)
            if (a > 0) != (d > 0):
                spot[left] = (i, j + part(a, d))
            # Each step with the paint at its right hand, so every line closes on itself.
            steps = {1: [(left, top)], 2: [(top, right)], 3: [(left, right)], 4: [(right, foot)], 5: [(left, top), (right, foot)], 6: [(top, foot)], 7: [(left, foot)],
                     8: [(foot, left)], 9: [(foot, top)], 10: [(top, right), (foot, left)], 11: [(foot, right)], 12: [(right, left)], 13: [(right, top)], 14: [(top, left)]}[code]
            for one, two in steps:
                follow[one] = (two, spot[one])
    lines = []
    while follow:
        key = first = next(iter(follow))
        line = []
        while key in follow:
            then, spot = follow.pop(key)
            line.append(((spot[0] - 1) * CELL, (spot[1] - 1) * CELL))
            key = then
        assert key == first, "a line that doesn't close"
        lines.append(line)
    return lines


def simpler(line, slack):
    """The line with the points it can do without (Douglas and Peucker)."""
    if len(line) < 3:
        return line
    (ax, ay), (bx, by) = line[0], line[-1]
    long = math.hypot(bx - ax, by - ay)
    far, at = 0, 0
    for i in range(1, len(line) - 1):
        x, y = line[i]
        off = abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / long if long else math.hypot(x - ax, y - ay)
        if off > far:
            far, at = off, i
    return [line[0], line[-1]] if far <= slack else simpler(line[:at + 1], slack)[:-1] + simpler(line[at:], slack)


def path(lines, slack, least):
    out = []
    for line in lines:
        area = abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(line, line[1:] + line[:1]))) / 2
        if area < least:
            continue
        points = [(round(x), round(y)) for x, y in simpler(line + line[:1], slack)][:-1]
        said = f"M{points[0][0]} {points[0][1]}l"
        steps = []
        for (ax, ay), (bx, by) in zip(points, points[1:]):
            if (ax, ay) != (bx, by):
                steps.append(f"{bx - ax}{'' if by < ay else ' '}{by - ay}")
        said += "".join(step if n == 0 or step[0] == "-" else " " + step for n, step in enumerate(steps))
        out.append(said + "z")
    return "".join(out)


def mask(width, height, torn, seed):
    grid = field(width, height, torn, seed)
    paint, wash = path(outlines(grid, 0), 0.6, 8), path(outlines(grid, -4), 1, 30)
    svg = (f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 {width} {height}' preserveAspectRatio='none' fill-rule='evenodd'>"
           f"<path opacity='.38' d='{wash}'/><path d='{paint}'/></svg>")
    return "data:image/svg+xml," + svg.replace("%", "%25").replace("#", "%23").replace("<", "%3C").replace(">", "%3E")


def block():
    lines = [f'    --fp-tear-{name}: url("{mask(*what)}");' for name, what in MASKS.items()]
    return "\n".join([START, ".fp {", *lines, "}", END])


def main():
    sheet = CSS.read_text()
    head, rest = sheet.split(START, 1)
    after = head + block() + rest.split(END, 1)[1]
    if "--check" in sys.argv:
        if after != sheet:
            sys.exit("The torn edges aren't what torn_edges.py draws: run python3 -I web/tool/torn_edges.py")
        print("torn edges: as drawn")
        return
    CSS.write_text(after)
    print("torn edges:", ", ".join(f"{name} {len(mask(*what)) / 1024:.1f} KB" for name, what in MASKS.items()))


if __name__ == "__main__":
    main()
