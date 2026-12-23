<?php

declare(strict_types=1);

namespace App\Services\Sharing;

use GdImage;
use RuntimeException;

/**
 * A shared flight's card (docs/fly-replay-plan.md, step 2): 1200 x 630, a JPEG under 300 KB as every share's, one of our own
 * paintings with the title and who sang it on the game's paper, in the game's lettering (web/js/flight-paper.js), and their
 * stars at the heights they were sung.
 */
final class FlightCard
{
    private const CREAM = '#fff3d6';

    private const GOLD = '#ffd67a';

    /** The game's paper and its inks (web/js/flight-paper.js). */
    private const PAPER = '#f8f1e2';

    private const INK = '#3b2c2a';

    private const RED = '#b4472e';

    private const SOFT = '#5c4a46';

    /** Where the stars are written, in px: under the words, over the hills. */
    private const STARS = ['left' => 80, 'right' => 1120, 'top' => 366, 'bottom' => 510];

    /**
     * @param  list<array{x: float, y: float, caught: bool}>  $stars  each ring of the song, 0 to 1 along it and up
     * @param  string|null  $painting  the file, 1200 x 630; without one, a plain evening sky
     */
    public function render(string $title, string $singers, string $song, array $stars, ?string $painting): string
    {
        $image = Drawing::canvas(ShareCard::WIDTH, ShareCard::HEIGHT, '#3a2f5a');
        $painted = $painting === null ? false : @imagecreatefromjpeg($painting);

        if ($painted instanceof GdImage) {
            imagecopyresampled($image, $painted, 0, 0, 0, 0, ShareCard::WIDTH, ShareCard::HEIGHT, imagesx($painted), imagesy($painted));
        } else {
            $this->sky($image);
        }

        $this->words($image, $title, $singers, $song);
        $this->stars($image, $stars);
        $this->write($image, 'Stackapella', 26, ShareCard::HEIGHT - 36, self::CREAM, Drawing::font('bold'));

        foreach ([88, 80, 72, 60] as $quality) {
            ob_start();
            imagejpeg($image, null, $quality);
            $jpeg = (string) ob_get_clean();

            if (strlen($jpeg) <= ShareCard::MAX_BYTES) {
                return $jpeg;
            }
        }

        throw new RuntimeException('The flight\'s card stayed over 300 KB.');
    }

    private function sky(GdImage $image): void
    {
        [$from, $to] = [[75, 58, 107], [240, 178, 122]];

        for ($y = 0; $y < ShareCard::HEIGHT; $y++) {
            $at = $y / ShareCard::HEIGHT;
            $mix = array_map(static fn (int $a, int $b): int => max(0, min(255, (int) round($a + ($b - $a) * $at))), $from, $to);
            imageline($image, 0, $y, ShareCard::WIDTH, $y, (int) imagecolorallocate($image, ...$mix));
        }
    }

    /** The title, who sang it and the song, on a sheet of the game's paper as wide as they need. */
    private function words(GdImage $image, string $title, string $singers, string $song): void
    {
        [$head, $line] = [Drawing::font('flight_title'), Drawing::font('flight_line')];
        $room = ShareCard::WIDTH - 200;
        $rows = [];

        foreach (Drawing::wrap($title, 54, $head, $room, 2) as $text) {
            $rows[] = [$text, 54, $head, self::INK, 72];
        }

        foreach ([[$singers, 30, self::RED, 54], [$song, 24, self::SOFT, 42]] as [$text, $size, $color, $down]) {
            if ($text !== '') {
                $rows[] = [Drawing::wrap($text, $size, $line, $room, 1)[0] ?? '', $size, $line, $color, $down];
            }
        }

        $wide = max(320, ...array_map(static fn (array $row): int => Drawing::width($row[0], $row[1], $row[2]), $rows));
        $tall = 52 + (int) array_sum(array_column($rows, 4));
        $this->paper($image, 56, 40, $wide + 72, $tall);
        $y = 40 + 14;

        foreach ($rows as [$text, $size, $font, $color, $down]) {
            $y += $down;
            Drawing::text($image, $text, $size, 92, $y, Drawing::color($image, $color), $font);
        }
    }

    /** A sheet of paper cut by hand: its edge a pixel or two out here and there, drawn large and brought down so it's smooth. */
    private function paper(GdImage $image, int $x, int $y, int $width, int $height): void
    {
        for ($i = 14; $i > 0; $i -= 2) {
            imagefilledpolygon($image, $this->sheet($x, $y + 7, $width, $height, $i, 1), Drawing::color($image, '#321e28', 122));
        }

        $times = 3;
        $large = Drawing::canvas(($width + 12) * $times, ($height + 12) * $times);
        $sheet = $this->sheet(6, 6, $width, $height, 0, $times);
        imagefilledpolygon($large, $sheet, Drawing::color($large, self::PAPER));
        imagesetthickness($large, 4);
        imagepolygon($large, $sheet, Drawing::color($large, '#d9c5a6'));
        imagecopyresampled($image, $large, $x - 6, $y - 6, 0, 0, $width + 12, $height + 12, imagesx($large), imagesy($large));
    }

    /** @return list<int> its outline, `$grow` px larger all round, at `$times` the size */
    private function sheet(int $x, int $y, int $width, int $height, int $grow, int $times): array
    {
        $points = [];
        $radius = 26 + $grow;
        $corners = [[$x + $width - 26, $y + 26, -90], [$x + $width - 26, $y + $height - 26, 0], [$x + 26, $y + $height - 26, 90], [$x + 26, $y + 26, 180]];
        $along = 0.0;

        foreach ($corners as $i => [$cx, $cy, $from]) {
            for ($turn = 0; $turn <= 90; $turn += 6) {
                [$dx, $dy] = [cos(deg2rad($from + $turn)), sin(deg2rad($from + $turn))];
                $out = $radius + 0.6 * sin($along / 21) + 0.4 * sin($along / 8 + 1.7);
                $points[] = (int) round(($cx + $dx * $out) * $times);
                $points[] = (int) round(($cy + $dy * $out) * $times);
                $along += 2.7;
            }

            [$nx, $ny, $turned] = $corners[($i + 1) % 4];
            [$dx, $dy] = [cos(deg2rad($turned)), sin(deg2rad($turned))];
            $length = hypot($nx - $cx, $ny - $cy);

            for ($step = 6.0; $step < $length; $step += 6.0) {
                $out = $radius + 0.6 * sin($along / 21) + 0.4 * sin($along / 8 + 1.7);
                $points[] = (int) round(($cx + ($nx - $cx) * $step / $length + $dx * $out) * $times);
                $points[] = (int) round(($cy + ($ny - $cy) * $step / $length + $dy * $out) * $times);
                $along += 6.0;
            }
        }

        return $points;
    }

    private function write(GdImage $image, string $text, float $size, int $y, string $color, string $font): void
    {
        Drawing::text($image, $text, $size, 72, $y + 2, Drawing::color($image, '#1b1430', 50), $font);
        Drawing::text($image, $text, $size, 70, $y, Drawing::color($image, $color), $font);
    }

    /** @param  list<array{x: float, y: float, caught: bool}>  $stars */
    private function stars(GdImage $image, array $stars): void
    {
        $place = static fn (array $star): array => [
            (int) round(self::STARS['left'] + $star['x'] * (self::STARS['right'] - self::STARS['left'])),
            (int) round(self::STARS['bottom'] - $star['y'] * (self::STARS['bottom'] - self::STARS['top'])),
        ];
        $caught = array_values(array_filter($stars, static fn (array $star): bool => $star['caught']));
        $thread = Drawing::color($image, self::GOLD, 85);
        imagesetthickness($image, 2);

        foreach (array_slice($caught, 1) as $i => $star) {
            [$x0, $y0] = $place($caught[$i]);
            [$x1, $y1] = $place($star);
            imageline($image, $x0, $y0, $x1, $y1, $thread);
        }

        // A long song's many stars are smaller, so each is still its own.
        $size = max(7, min(20, (int) round(520 / max(1, count($stars)))));

        foreach ($caught as $star) {
            [$x, $y] = $place($star);

            foreach ([[3.0, 112], [2.0, 104], [1.4, 92]] as [$times, $alpha]) {
                $across = (int) round($size * $times);
                imagefilledellipse($image, $x, $y, $across, $across, Drawing::color($image, self::GOLD, $alpha));
            }

            $points = [];

            for ($i = 0; $i < 8; $i++) {
                $reach = $i % 2 === 0 ? $size : $size * 0.34;
                $points[] = (int) round($x + sin($i * M_PI / 4) * $reach);
                $points[] = (int) round($y - cos($i * M_PI / 4) * $reach);
            }

            imagefilledpolygon($image, $points, Drawing::color($image, self::CREAM));
        }
    }
}
