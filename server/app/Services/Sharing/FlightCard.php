<?php

declare(strict_types=1);

namespace App\Services\Sharing;

use GdImage;
use RuntimeException;

/**
 * A shared flight's card (docs/fly-replay-plan.md, step 2): 1200 x 630, a JPEG under 300 KB as every share's, one of our own
 * paintings with the title, who sang it, and their stars at the heights they were sung.
 */
final class FlightCard
{
    private const CREAM = '#fff3d6';

    private const GOLD = '#ffd67a';

    /** Where the stars are written, in px: under the words, over the hills. */
    private const STARS = ['left' => 80, 'right' => 1120, 'top' => 330, 'bottom' => 500];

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

        // Dusk over the top of it, so the words read on snow and a noon sky too.
        for ($y = 0; $y < 330; $y++) {
            imageline($image, 0, $y, ShareCard::WIDTH, $y, Drawing::color($image, '#1b1430', 37 + (int) round(90 * $y / 330)));
        }

        $bold = Drawing::font('bold');
        $medium = Drawing::font('medium');
        $width = ShareCard::WIDTH - 140;
        $y = 120;

        foreach (Drawing::wrap($title, 54, $bold, $width, 2) as $line) {
            $this->write($image, $line, 54, $y, self::CREAM, $bold);
            $y += 70;
        }

        $this->write($image, Drawing::wrap($singers, 28, $medium, $width, 1)[0] ?? '', 28, $y, self::CREAM, $medium);

        if ($song !== '') {
            $this->write($image, Drawing::wrap($song, 24, $medium, $width, 1)[0] ?? '', 24, $y + 42, self::CREAM, $medium);
        }

        $this->stars($image, $stars);
        $this->write($image, 'Stackapella', 26, ShareCard::HEIGHT - 36, self::CREAM, $bold);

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
