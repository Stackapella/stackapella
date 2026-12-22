<?php

declare(strict_types=1);

namespace App\Services\Sharing;

use App\Support\Sharing\Contour;
use Closure;
use GdImage;

/**
 * The grid video's moving part (docs/plus-value-plan.md, feature 4): one tile a part, its waveform and its pitch line
 * scrolling past a now line, the tile lit while the part sings. ShareVideoRenderer draws everything else and encodes.
 *
 * Made to be cheap on one vCPU: each tile is one long opaque picture GD draws once, ffmpeg crops a window of it (a
 * crop copies nothing) and lays every tile in the frame in one copy (xstack). One see-through picture over the whole
 * grid then has the gaps, the rounded corners, the names, the now lines and the fade of what's been sung.
 */
final class VideoGrid
{
    // Laid out at 1080 wide; every measure is scaled to the video's own width.
    public const MARGIN = 48;

    private const GAP = 16;

    private const LABEL = 56;

    private const RADIUS = 22;

    /** The tallest a row gets, so two parts without words aren't two half screens. */
    private const TALLEST = 440;

    /** Pixels a frame a tile scrolls, by how many share its row, at 1080 and at 720 wide: even and whole, so it never shivers. */
    private const SPEEDS = ['hd' => [1 => 6, 2 => 4, 3 => 4], 'standard' => [1 => 4, 2 => 2, 3 => 2]];

    /**
     * How many tiles each row has: one, two or three stacked, then two and at most three across. The last row's share
     * its width.
     *
     * @return list<int>
     */
    public static function rows(int $count): array
    {
        $count = max(1, min((int) config('sharing.videos.grid.tiles'), $count));
        $across = $count <= 3 ? 1 : ($count <= 6 ? 2 : 3);
        $rows = array_fill(0, intdiv($count, $across), $across);

        return $count % $across === 0 ? $rows : [...$rows, $count % $across];
    }

    /**
     * Where each tile sits in the frame, inside $top to $bottom, in even pixels (the video's colour is kept at half size).
     *
     * @return array{top: int, height: int, tiles: list<array{x: int, y: int, w: int, h: int, across: int}>}
     */
    public static function layout(int $count, int $width, int $top, int $bottom, float $scale): array
    {
        $rows = self::rows($count);
        $margin = self::even(self::MARGIN * $scale);
        $gap = self::even(self::GAP * $scale);
        $h = min(self::even(self::TALLEST * $scale), self::even(($bottom - $top - $gap * (count($rows) - 1)) / count($rows) - 1));
        $height = $h * count($rows) + $gap * (count($rows) - 1);
        $from = self::even($top + ($bottom - $top - $height) / 2 - 1);
        $tiles = [];

        foreach ($rows as $r => $across) {
            $w = self::even(($width - 2 * $margin - $gap * ($across - 1)) / $across - 1);

            for ($i = 0; $i < $across; $i++) {
                // The last in a row ends on the margin, whatever the rounding left.
                $x = $margin + $i * ($w + $gap);
                $tiles[] = ['x' => $x, 'y' => $from + $r * ($h + $gap), 'w' => $i === $across - 1 ? $width - $margin - $x : $w, 'h' => $h, 'across' => $across];
            }
        }

        return ['top' => $from, 'height' => $height, 'tiles' => $tiles];
    }

    /**
     * The grid over `[$background]`, a filter label of the still frame, as filters ending in `[grid]`.
     *
     * @param  list<array{name: string, color: string, peaks: string, contour?: string|null, note?: string|null}>  $tracks  the tiles, in order
     * @param  array{background: string, text: string, muted: string, line: string}  $look
     * @param  Closure(GdImage, string): int  $still  writes a picture and answers its ffmpeg input
     * @return list<string>
     */
    public function filters(array $tracks, array $look, string $background, int $width, int $height, int $top, int $bottom, float $scale, float $start, float $section, Closure $still): array
    {
        $fps = (int) config('sharing.videos.fps');
        $layout = self::layout(count($tracks), $width, $top, $bottom, $scale);
        $loop = "loop=loop=-1:size=1:start=0,setpts=N/{$fps}/TB";
        $foot = $layout['top'] + $layout['height'];
        $filters = [
            "[{$background}]split=2[above][below]",
            "[above]crop=w={$width}:h={$layout['top']}:x=0:y=0[t0]",
            "[below]crop=w={$width}:h=".($height - $foot).":x=0:y={$foot}[foot]",
        ];
        $stack = '[t0]';
        $places = ['0_0'];
        $lit = [];

        foreach ($layout['tiles'] as $i => $tile) {
            $track = $tracks[$i];
            $speed = self::SPEEDS[$scale < 1 ? 'standard' : 'hd'][$tile['across']];
            $n = $i + 1;
            $input = $still($this->strip($track, $tile, $look, $scale, $start, $section, $speed, $fps), "tile-{$n}");
            // Converted once, then a window of it a frame: the crop moves, nothing is drawn again.
            $filters[] = "[{$input}:v]format=yuv420p,{$loop},crop=w={$tile['w']}:h={$tile['h']}:x='n*{$speed}':y=0[t{$n}]";
            $stack .= "[t{$n}]";
            $places[] = "{$tile['x']}_{$tile['y']}";
            $spans = self::singing((string) base64_decode($track['peaks'], true), $start, $section);

            if ($spans !== []) {
                $glow = $still($this->glow($track, $tile, $look, $scale), "lit-{$n}");
                $lit[] = [$glow, $tile, implode('+', array_map(static fn (array $s): string => "between(t,{$s[0]},{$s[1]})", $spans))];
            }
        }

        $front = $still($this->front($tracks, $layout, $look, $width, $scale), 'grid-front');
        $count = count($layout['tiles']) + 2;
        $filters[] = "{$stack}[foot]xstack=inputs={$count}:layout=".implode('|', [...$places, "0_{$foot}"]).':shortest=1[tiles]';
        $filters[] = "[{$front}:v]format=yuva420p,{$loop}[gridfront]";
        $filters[] = "[tiles][gridfront]overlay=x=0:y={$layout['top']}:format=yuv420[g0]";

        foreach ($lit as $i => [$glow, $tile, $when]) {
            $next = $i + 1;
            $filters[] = "[{$glow}:v]format=yuva420p,{$loop}[l{$i}]";
            $filters[] = "[g{$i}][l{$i}]overlay=x={$tile['x']}:y={$tile['y']}:format=yuv420:enable='{$when}'[g{$next}]";
        }

        $filters[] = '[g'.count($lit).']null[grid]';

        return $filters;
    }

    /**
     * When a part sings in the section, from its outline: seconds from the section's start, short gaps (a breath, a
     * consonant) bridged.
     *
     * @return list<array{0: float, 1: float}>
     */
    public static function singing(string $outline, float $start, float $section): array
    {
        $bytes = array_values(unpack('C*', substr($outline, (int) floor($start * 20), (int) ceil($section * 20))) ?: []);
        $floor = max(8, 0.12 * ($bytes === [] ? 0 : max($bytes)));
        $spans = [];
        $from = null;
        $to = 0;

        foreach ($bytes as $i => $byte) {
            if ($byte < $floor) {
                continue;
            }

            if ($from !== null && $i - $to > 7) {
                $spans[] = [$from, $to];
                $from = null;
            }

            $from ??= $i;
            $to = $i + 1;
        }

        if ($from !== null) {
            $spans[] = [$from, $to];
        }

        // A stray click (under a tenth of a second) lights nothing.
        return array_map(static fn (array $s): array => [$s[0] / 20, min($section, $s[1] / 20)], array_values(array_filter($spans, static fn (array $s): bool => $s[1] - $s[0] >= 2)));
    }

    /**
     * One tile's whole section as a long picture: the panel, the waveform, and the pitch line over it.
     *
     * @param  array{name: string, color: string, peaks: string, contour?: string|null}  $track
     * @param  array{w: int, h: int}  $tile
     * @param  array{background: string, text: string, muted: string, line: string}  $look
     */
    private function strip(array $track, array $tile, array $look, float $scale, float $start, float $section, int $speed, int $fps): GdImage
    {
        $now = intdiv($tile['w'], 2);
        $a = $speed * $fps; // pixels a second
        $image = Drawing::canvas(self::even($tile['w'] + ceil($section * $fps + 2) * $speed), $tile['h'], self::panel($look));
        $label = (int) round(self::LABEL * $scale);
        $middle = $label + intdiv($tile['h'] - $label, 2) - (int) round(6 * $scale);
        $half = intdiv($tile['h'] - $label, 2) - (int) round(16 * $scale);
        $outline = array_values(unpack('C*', (string) base64_decode($track['peaks'], true)) ?: []);
        $contour = array_values(unpack('C*', (string) base64_decode((string) ($track['contour'] ?? ''), true)) ?: []);
        // Behind a pitch line the waveform steps back; with none (an older share, a drum) it's the picture.
        $bar = Drawing::color($image, Drawing::mix($track['color'], self::panel($look), $contour === [] ? 0.0 : 0.55));
        $step = $scale < 1 ? 4 : 6;

        for ($x = 0; $x < $section * $a; $x += $step) {
            $from = (int) floor(($start + $x / $a) * 20);
            $to = max($from, (int) ceil(($start + ($x + $step) / $a) * 20) - 1);
            $peak = 0;

            for ($k = $from; $k <= $to; $k++) {
                $peak = max($peak, $outline[$k] ?? 0);
            }

            $height = max(1, (int) round($peak / 255 * $half));
            imagefilledrectangle($image, $now + $x, $middle - $height, $now + $x + $step - ($scale < 1 ? 2 : 3), $middle + $height, $bar);
        }

        if ($contour !== []) {
            $this->pitchLine($image, Drawing::mix($track['color'], $look['text'], 0.35), array_slice($contour, (int) floor($start * 20), (int) ceil($section * 20)), $now, $a / 20, $middle, $half, max(3.0, 6 * $scale));
        }

        return $image;
    }

    /**
     * The part's pitch, higher notes higher, on its own range in the section (at least a fifth, so a held note is a
     * calm line and not a jagged one). Drawn a column at a time with soft edges, which GD's own thick lines don't have.
     *
     * @param  list<int>  $contour
     */
    private function pitchLine(GdImage $image, string $hex, array $contour, int $x0, float $step, int $middle, int $half, float $thick): void
    {
        $sung = array_filter($contour);

        if ($sung === []) {
            return;
        }

        $span = max(7 * Contour::PER_SEMITONE, max($sung) - min($sung));
        $centre = (max($sung) + min($sung)) / 2;
        $scale = -2 * $half * 0.8 / $span;
        $colors = array_map(static fn (int $alpha): int => Drawing::color($image, $hex, $alpha), range(0, 127));

        foreach (self::runs($contour) as $from => $run) {
            $y = array_map(static fn (float $pitch): float => $middle + ($pitch - $centre) * $scale, $run);
            $end = $x0 + ($from + count($y) - 1) * $step;
            $left = self::along($y, 0.0);

            for ($x = (int) round($x0 + $from * $step); $x <= $end; $x++) {
                $right = self::along($y, ($x + 1 - $x0) / $step - $from);
                $lean = min(2.0, abs($right - $left));
                $reach = $thick / 2 * sqrt(1 + $lean ** 2) - $lean / 2;
                [$up, $down] = [min($left, $right) - $reach, max($left, $right) + $reach];
                [$first, $last] = [(int) ceil($up), (int) floor($down)];
                imageline($image, $x, $first, $x, $last - 1, $colors[0]);
                imagesetpixel($image, $x, $first - 1, $colors[(int) round(127 * (1 - ($first - $up)))]);
                imagesetpixel($image, $x, $last, $colors[(int) round(127 * (1 - ($down - $last)))]);
                $left = $right;
            }
        }
    }

    /**
     * The contour as the stretches to draw, each keyed by where it starts: a breath or a leap ends one, a reading or two
     * missed inside a note is filled in, and each is smoothed a little (the bytes are steps of a third of a semitone).
     *
     * @param  list<int>  $contour
     * @return array<int, non-empty-list<float>>
     */
    private static function runs(array $contour): array
    {
        $runs = [];
        $start = null;
        $last = 0;

        foreach ($contour as $i => $byte) {
            if ($byte === 0) {
                continue;
            }

            if ($start === null || $i - $last > 3 || abs($byte - $contour[$last]) > 12 * Contour::PER_SEMITONE) {
                $start = $i;
                $runs[$start] = [(float) $byte];
            } else {
                for ($k = $last + 1; $k <= $i; $k++) {
                    $runs[$start][] = $contour[$last] + ($byte - $contour[$last]) * ($k - $last) / ($i - $last);
                }
            }

            $last = $i;
        }

        return array_map(static function (array $run): array {
            $smooth = [];
            foreach ($run as $i => $value) {
                $smooth[] = (($run[$i - 1] ?? $value) + 2 * $value + ($run[$i + 1] ?? $value)) / 4;
            }

            return $smooth;
        }, $runs);
    }

    /**
     * A point on the curve through $values (Catmull-Rom), $at counted in values.
     *
     * @param  non-empty-list<float>  $values
     */
    private static function along(array $values, float $at): float
    {
        $end = count($values) - 1;
        $at = max(0.0, min((float) $end, $at));
        $i = min((int) $at, max(0, $end - 1));
        $t = $at - $i;
        $b = $values[$i];
        $c = $values[min($end, $i + 1)];
        [$a, $d] = [$values[$i - 1] ?? $b, $values[$i + 2] ?? $c];

        return $b + 0.5 * $t * ($c - $a + $t * (2 * $a - 5 * $b + 4 * $c - $d + $t * (3 * ($b - $c) + $d - $a)));
    }

    /**
     * What sits still over the grid: everything between the tiles, their rounded corners, what's been sung faded back,
     * the now lines and the names.
     *
     * @param  list<array{name: string, color: string, note?: string|null}>  $tracks
     * @param  array{top: int, height: int, tiles: list<array{x: int, y: int, w: int, h: int, across: int}>}  $layout
     * @param  array{background: string, text: string, muted: string, line: string}  $look
     */
    private function front(array $tracks, array $layout, array $look, int $width, float $scale): GdImage
    {
        $image = Drawing::canvas($width, $layout['height'], $look['background']);

        foreach ($layout['tiles'] as $i => $tile) {
            $y = $tile['y'] - $layout['top'];
            // Copied as it is, see-through and all, never blended over the background.
            imagealphablending($image, false);
            imagecopy($image, $this->window($look, $tile, $scale), $tile['x'], $y, 0, 0, $tile['w'], $tile['h']);
            imagealphablending($image, true);
            $this->label($image, $tracks[$i], $tile, $tile['x'], $y, $look['muted'], $scale);
        }

        return $image;
    }

    /**
     * A tile's see-through window: its corners the video's background, the sung half behind a veil, the now line.
     *
     * @param  array{background: string, text: string, muted: string, line: string}  $look
     * @param  array{w: int, h: int}  $tile
     */
    private function window(array $look, array $tile, float $scale): GdImage
    {
        $image = Drawing::canvas($tile['w'], $tile['h']);
        $half = intdiv($tile['w'], 2);
        $label = (int) round(self::LABEL * $scale);
        $thick = max(1, (int) round(3 * $scale) - 1);
        imagefilledrectangle($image, 0, $label, $half - 1, $tile['h'], Drawing::color($image, self::panel($look), 58));
        imagefilledrectangle($image, $half - intdiv($thick, 2), $label, $half - intdiv($thick, 2) + $thick, $tile['h'] - (int) round(14 * $scale), Drawing::color($image, $look['line'], 40));
        Drawing::roundCorners($image, (int) round(self::RADIUS * $scale), $look['background']);
        imagealphablending($image, false);

        return $image;
    }

    /**
     * The tile lit: a wash of the part's colour, its edge, and its name in full.
     *
     * @param  array{name: string, color: string, note?: string|null}  $track
     * @param  array{w: int, h: int}  $tile
     * @param  array{background: string, text: string, muted: string, line: string}  $look
     */
    private function glow(array $track, array $tile, array $look, float $scale): GdImage
    {
        $edge = Drawing::ring($tile['w'], $tile['h'], (int) round(self::RADIUS * $scale), max(2, (int) round(4 * $scale)), $track['color']);
        $this->label($edge, $track, $tile, 0, 0, $look['text'], $scale);

        return $edge;
    }

    /**
     * The part's name at the tile's top, and at its other end who sang it (initials) or "AI voice".
     *
     * @param  array{name: string, note?: string|null}  $track
     * @param  array{w: int}  $tile
     */
    private function label(GdImage $image, array $track, array $tile, int $x, int $y, string $color, float $scale): void
    {
        $pad = (int) round(20 * $scale);
        $size = 28 * $scale;
        $baseline = $y + (int) round(44 * $scale);
        $room = $tile['w'] - 2 * $pad;
        $note = trim((string) ($track['note'] ?? ''));

        if ($note !== '') {
            $small = 22 * $scale;
            $wide = Drawing::width($note, $small, Drawing::font('medium'));
            Drawing::text($image, $note, $small, $x + $tile['w'] - $pad - $wide, $baseline, Drawing::color($image, $color), Drawing::font('medium'));
            $room -= $wide + $pad;
        }

        Drawing::text($image, Drawing::wrap($track['name'], $size, Drawing::font('bold'), $room, 1)[0] ?? '', $size, $x + $pad, $baseline, Drawing::color($image, $color), Drawing::font('bold'));
    }

    /**
     * @param  array{background: string, text: string, muted: string, line: string}  $look
     */
    private static function panel(array $look): string
    {
        return Drawing::mix($look['background'], $look['text'], 0.07);
    }

    private static function even(float $value): int
    {
        return 2 * (int) round($value / 2);
    }
}
