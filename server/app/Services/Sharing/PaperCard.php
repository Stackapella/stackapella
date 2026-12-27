<?php

declare(strict_types=1);

namespace App\Services\Sharing;

use App\Support\Sharing\LinkCard;
use GdImage;
use RuntimeException;

/**
 * A link picture (LinkCard): 1200 x 630, a JPEG of MAX_BYTES at most. The painting, its torn sheet of paper and our mark are
 * one finished file for each place (resources/link-cards, drawn by tool/link_cards.py papers), so all that's done here is
 * the words, and for a shared recording its parts' waveform under them, straight onto it: one image in memory, about 3 MB. Every word stays in the middle square, as some apps crop to one.
 */
final class PaperCard
{
    public const WIDTH = 1200;

    public const HEIGHT = 630;

    public const MAX_BYTES = 130 * 1024;

    /** Where the words go on the sheet, in px: the middle of it, and its top and foot, over the mark. */
    private const MIDDLE = 600;

    private const TOP = 136;

    private const FOOT = 437;

    private const ROOM = 566;

    /** A recording's waveform, at the foot of the sheet: how tall it and the air over it are, and how wide it is. */
    private const WAVE = 92;

    private const WAVE_WIDE = 480;

    private const INK = '#3A2B28';

    private const RED = '#8E2414';

    /** The title's size in px, largest to smallest, and the most lines it takes. */
    private const LARGEST = 126;

    private const SMALLEST = 40;

    private const LINES = 4;

    /** The smallest a title still reads at in a chat's small picture (docs/design-rules.md, "A link's picture"). */
    private const READABLE = 48;

    /** @param  list<array{color: string, peaks: string}>  $tracks  a shared recording's parts, in their colors for paper */
    public function render(LinkCard $card, array $tracks = []): string
    {
        $image = @imagecreatefromjpeg(resource_path("link-cards/{$card->place}.jpg"));

        if (! $image instanceof GdImage || imagesx($image) !== self::WIDTH || imagesy($image) !== self::HEIGHT) {
            throw new RuntimeException("The link card's painting {$card->place} can't be read.");
        }

        $foot = self::foot($tracks);
        $rows = $this->rows($card, $foot);
        $y = self::TOP + ($foot - self::TOP - array_sum(array_column($rows, 'tall'))) / 2;

        foreach ($rows as $row) {
            $this->write($image, $row['text'], $row['size'], (int) round($y + $row['base']), $row['color']);
            $y += $row['tall'];
        }

        if ($tracks !== []) {
            Drawing::parts($image, $tracks, self::MIDDLE - intdiv(self::WAVE_WIDE, 2), self::FOOT - 36, self::WAVE_WIDE, 36);
        }

        imageinterlace($image, true);

        foreach ([82, 76, 70, 62, 54] as $quality) {
            ob_start();
            imagejpeg($image, null, $quality);
            $jpeg = (string) ob_get_clean();

            if (strlen($jpeg) <= self::MAX_BYTES) {
                return $jpeg;
            }
        }

        throw new RuntimeException('The link card stayed over '.self::MAX_BYTES.' bytes.');
    }

    /**
     * The title's size in px as it would be drawn: how the sizes of a set of cards are checked without drawing them.
     */
    public function titleSize(LinkCard $card): int
    {
        return max(array_column($this->rows($card, self::FOOT), 'size'));
    }

    /**
     * Whether every word fits, none of them cut and the title readable: a person's own title can be any length.
     *
     * @param  list<array{color: string, peaks: string}>  $tracks
     */
    public function holds(LinkCard $card, array $tracks = []): bool
    {
        return $this->at($card, self::READABLE, self::LINES, self::foot($tracks)) !== null;
    }

    /** @param  list<array{color: string, peaks: string}>  $tracks */
    private static function foot(array $tracks): int
    {
        return self::FOOT - ($tracks === [] ? 0 : self::WAVE);
    }

    /**
     * The card's lines of type, top to bottom: the title as large as it fits with the others, and on one line where that
     * costs it a fifth of its size at most.
     *
     * @return non-empty-list<array{text: string, size: int, tall: float, base: float, color: string}>
     */
    private function rows(LinkCard $card, int $foot): array
    {
        for ($size = self::LARGEST; $size >= self::SMALLEST; $size -= 2) {
            $rows = $this->at($card, $size, self::LINES, $foot);

            if ($rows !== null) {
                for ($less = $size; $less >= $size * 0.8; $less -= 2) {
                    $one = $this->at($card, $less, 1, $foot);

                    if ($one !== null) {
                        return $one;
                    }
                }

                return $rows;
            }
        }

        // Too long for the sheet at any size: cut, as a chat would cut it.
        return $this->set([...$this->small($card->label, 38), ...array_map(static fn (string $text): array => [$text, self::SMALLEST, self::INK], Drawing::wrap($card->title, self::SMALLEST * 0.75, $this->font(), self::ROOM, self::LINES))]);
    }

    /**
     * The lines at one size of title, or null when they don't fit.
     *
     * @return non-empty-list<array{text: string, size: int, tall: float, base: float, color: string}>|null
     */
    private function at(LinkCard $card, int $size, int $most, int $foot): ?array
    {
        $title = $this->balanced($card->title, $size);
        $under = max(30, min(50, (int) round($size * 0.58)));

        // Who sang a recording, on one line while that keeps it readable: broken as evenly as it goes, a line can end inside a name.
        while ($foot < self::FOOT && $under > 32 && Drawing::width($card->line, $under * 0.75, $this->font()) > self::ROOM) {
            $under -= 2;
        }

        $line = $card->line === '' ? [] : $this->balanced($card->line, $under);

        if ($title === null || $line === null || count($title) > $most || count($line) > 2) {
            return null;
        }

        $rows = $this->set([
            ...$this->small($card->label, 38),
            ...array_map(static fn (string $text): array => [$text, $size, self::INK], $title),
            ...array_map(static fn (string $text): array => [$text, $under, self::RED], $line),
        ]);

        return array_sum(array_column($rows, 'tall')) <= $foot - self::TOP ? $rows : null;
    }

    /**
     * The line above the title, smaller where it's long.
     *
     * @return list<array{0: string, 1: int, 2: string}>
     */
    private function small(string $label, int $size): array
    {
        if ($label === '') {
            return [];
        }

        while ($size > 24 && Drawing::width($label, $size * 0.75, $this->font()) > self::ROOM) {
            $size -= 2;
        }

        return [[$label, $size, self::RED]];
    }

    /**
     * Each line's height and where its letters stand in it (Alegreya's own proportions), with air between the kinds.
     *
     * @param  list<array{0: string, 1: int, 2: string}>  $lines
     * @return non-empty-list<array{text: string, size: int, tall: float, base: float, color: string}>
     */
    private function set(array $lines): array
    {
        $rows = [];

        foreach ($lines as $i => [$text, $size, $color]) {
            $last = ($lines[$i + 1][1] ?? null) !== $size || $lines[$i + 1][2] !== $color;
            $rows[] = ['text' => $text, 'size' => $size, 'tall' => $size + ($last && isset($lines[$i + 1]) ? 6 + $size * 0.05 : 0), 'base' => $size * 0.83, 'color' => $color];
        }

        return $rows === [] ? throw new RuntimeException('A link card with nothing on it.') : $rows;
    }

    /**
     * Words in as few lines as they fit in, as even as they go; null when one word is too wide.
     *
     * @return non-empty-list<string>|null
     */
    private function balanced(string $text, int $size): ?array
    {
        $words = explode(' ', $text);
        $wide = array_map(fn (string $word): int => Drawing::width($word, $size * 0.75, $this->font()), $words);

        if (max($wide) > self::ROOM) {
            return null;
        }

        $space = $size * 0.24;
        $in = static function (float $room) use ($words, $wide, $space): array {
            [$lines, $line, $at] = [[], [], 0.0];

            foreach ($words as $i => $word) {
                if ($line !== [] && $at + $space + $wide[$i] > $room) {
                    $lines[] = implode(' ', $line);
                    [$line, $at] = [[], 0.0];
                }

                $at += ($line === [] ? 0 : $space) + $wide[$i];
                $line[] = $word;
            }

            return [...$lines, implode(' ', $line)];
        };

        $lines = $in(self::ROOM);

        for ($room = self::ROOM - 8; $room >= max($wide); $room -= 8) {
            $closer = $in($room);

            if (count($closer) > count($lines)) {
                break;
            }

            $lines = $closer;
        }

        return $lines;
    }

    private function write(GdImage $image, string $text, int $size, int $baseline, string $color): void
    {
        $x = (int) round(self::MIDDLE - Drawing::width($text, $size * 0.75, $this->font()) / 2);
        Drawing::text($image, $text, $size * 0.75, $x, $baseline, Drawing::color($image, $color), $this->font());
    }

    private function font(): string
    {
        return Drawing::font('flight_title');
    }
}
