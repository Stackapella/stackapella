<?php

declare(strict_types=1);

namespace App\Services\Sharing;

use GdImage;
use RuntimeException;

/**
 * A shared flight's picture on its song's own watercolor: 1200 x 630, a JPEG of MAX_BYTES at most. The painting, the game's plane in its
 * ring, the torn sheet and our mark are one finished file for each song (tool/song_cards.py), so all that's done
 * here is the song's name, who sang it, and the stars won. Every word stays in the middle square, as some apps crop to one.
 */
final class SongCard
{
    public const MAX_BYTES = 130 * 1024;

    /** Where the words go on the sheet, in px (tool/song_cards.py, SHEET): its middle, under the stars, over the mark, and how wide. */
    private const MIDDLE = 600;

    private const TOP = 390;

    private const FOOT = 550;

    private const ROOM = 520;

    /** For so many won: which of the three (resources/song-cards, each turned as it was laid down), its middle and its size. */
    private const STARS = [
        1 => [[2, 600, 337, 90]],
        2 => [[1, 551, 342, 84], [3, 649, 342, 84]],
        3 => [[1, 508, 350, 78], [2, 600, 337, 90], [3, 692, 350, 78]],
    ];

    private const INK = '#3A2B28';

    private const RED = '#8E2414';

    /** The song's name in px, largest to smallest; under the last it's cut, as a chat would cut it. */
    private const SIZES = [80, 74, 68, 62, 56, 50, 44, 38, 32];

    private const TWO_LINES_FROM = 62;

    /**
     * @param  string  $sheet  the song's finished sheet, a file
     * @param  int  $won  stars, 0 to 3
     */
    public function render(string $sheet, string $title, string $singers, int $won): string
    {
        $image = @imagecreatefromjpeg($sheet);

        if (! $image instanceof GdImage || imagesx($image) !== ShareCard::WIDTH || imagesy($image) !== ShareCard::HEIGHT) {
            throw new RuntimeException("The song card's sheet {$sheet} can't be read.");
        }

        $under = $singers === '' ? 0 : $this->under($singers);
        [$lines, $size] = $this->title($title, self::FOOT - self::TOP - $under * 1.12);
        $y = self::TOP + (self::FOOT - self::TOP - count($lines) * $size - $under * 1.12) / 2;

        foreach ($lines as $line) {
            $this->write($image, $line, $size, $y + $size * 0.8, self::INK);
            $y += $size;
        }

        if ($under > 0) {
            $this->write($image, Drawing::wrap($singers, $under * 0.75, $this->font(), self::ROOM, 1)[0] ?? '', $under, $y + $under * 0.92, self::RED);
        }

        $this->paint($image, $won);
        imageinterlace($image, true);

        foreach ([82, 76, 70, 62, 54, 46] as $quality) {
            ob_start();
            imagejpeg($image, null, $quality);
            $jpeg = (string) ob_get_clean();

            if (strlen($jpeg) <= self::MAX_BYTES) {
                return $jpeg;
            }
        }

        throw new RuntimeException('The song card stayed over '.self::MAX_BYTES.' bytes.');
    }

    /** Who sang it, in px: smaller for a long name, before it's cut. */
    private function under(string $singers): int
    {
        foreach ([38, 34, 30] as $size) {
            if (Drawing::width($singers, $size * 0.75, $this->font()) <= self::ROOM) {
                return $size;
            }
        }

        return 30;
    }

    /** @return array{0: list<string>, 1: int} its lines and their size, in the height there is: on one while that keeps it large, then on two */
    private function title(string $title, float $height): array
    {
        foreach (self::SIZES as $size) {
            $most = $size > self::TWO_LINES_FROM ? 1 : 2;
            $lines = Drawing::wrap($title, $size * 0.75, $this->font(), self::ROOM, 3);

            // wrap cuts a word wider than the sheet: a smaller size first.
            if (count($lines) <= $most && count($lines) * $size <= $height && implode(' ', $lines) === (string) preg_replace('/\s+/u', ' ', trim($title))) {
                return [$this->even($lines, $title, $size), $size];
            }
        }

        $size = self::SIZES[array_key_last(self::SIZES)];

        return [Drawing::wrap($title, $size * 0.75, $this->font(), self::ROOM, 2), $size];
    }

    /**
     * Two lines as near one length as the words allow: "Row, Row, Row / Your Boat", never one word left on its own.
     *
     * @param  list<string>  $lines
     * @return list<string>
     */
    private function even(array $lines, string $title, int $size): array
    {
        for ($room = self::ROOM - 20; count($lines) === 2 && $room > self::ROOM / 3; $room -= 20) {
            $tried = Drawing::wrap($title, $size * 0.75, $this->font(), $room, 3);

            if (count($tried) !== 2 || implode(' ', $tried) !== implode(' ', $lines)) {
                break;
            }

            $lines = $tried;
        }

        return $lines;
    }

    private function write(GdImage $image, string $text, int $size, float $baseline, string $color): void
    {
        $x = (int) round(self::MIDDLE - Drawing::width($text, $size * 0.75, $this->font()) / 2);
        Drawing::text($image, $text, $size * 0.75, $x, (int) round($baseline), Drawing::color($image, $color), $this->font());
    }

    /** The stars won, on the paper's top edge. One not won is never drawn: a friend's picture has nothing missing in it. */
    private function paint(GdImage $image, int $won): void
    {
        foreach (self::STARS[$won] ?? [] as [$which, $x, $y, $size]) {
            $star = @imagecreatefrompng(resource_path("song-cards/star-{$which}.png"));

            if ($star instanceof GdImage) {
                $wide = (int) round($size * 1.2);
                imagealphablending($image, true);
                imagecopyresampled($image, $star, (int) round($x - $wide / 2), (int) round($y - $wide / 2), 0, 0, $wide, $wide, imagesx($star), imagesy($star));
            }
        }
    }

    private function font(): string
    {
        return Drawing::font('flight_title');
    }
}
