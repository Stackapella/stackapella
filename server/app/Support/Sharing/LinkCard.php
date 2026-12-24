<?php

declare(strict_types=1);

namespace App\Support\Sharing;

/**
 * What one link picture says (Hillel, 2026-12-24, layout A: "the torn paper card on the painting"): the page's own title,
 * the biggest thing on it, with a small line above and, for some, one below, on the painting of its family of pages.
 * Drawn by App\Services\Sharing\PaperCard, kept by LinkCards.
 */
final readonly class LinkCard
{
    /** Each family's place and hour on the one river, its painting in resources/link-cards/<place>.jpg (tool/link_cards.py papers). */
    public const PLACES = [
        'morning', // the free tools and the reference pages
        'golden',  // the courses and the warm-ups
        'sunset',  // the songs, their parts and their collections
        'night',   // the guides and the help
        'lake',    // the site's own pages, as home: night opening into sunset
    ];

    /** The characters the title's lettering has (Alegreya-ExtraBold.ttf: Latin, with Western Europe's accents and signs). */
    private const LETTERS = '/^[\x{20}-\x{7E}\x{A0}-\x{FF}\x{131}\x{152}\x{153}\x{1E9E}\x{2013}\x{2014}\x{2018}-\x{201A}\x{201C}-\x{201E}\x{2022}\x{2026}\x{2039}\x{203A}\x{20AC}\x{2122}\x{2212}]*$/u';

    public string $label;

    public string $title;

    public string $line;

    public function __construct(public string $place, string $label, string $title, string $line = '')
    {
        [$this->label, $this->title, $this->line] = array_map(self::typed(...), [$label, $title, $line]);
    }

    /**
     * A card from a page's one headline: "How to sing harmony: 7 exercises for beginners" and "What is a descant? The high
     * line over the tune" are a title and a line under it, so the title can be large. A label the title begins with is left off
     * ("Free tools" over "Free tools for singers").
     */
    public static function from(string $place, string $label, string $headline): self
    {
        $headline = trim($headline);
        $label = str_starts_with(mb_strtolower($headline), mb_strtolower($label)) ? '' : $label;

        if (preg_match('/^(.{3,}?)(?::|(?<=[.?!]))\s+(\S.*)$/u', $headline, $m) === 1) {
            return new self($place, $label, $m[1], mb_strtoupper(mb_substr($m[2], 0, 1)).mb_substr($m[2], 1));
        }

        return new self($place, $label, $headline);
    }

    /** Whether every word on it can be written in its lettering (a title in Hebrew can't: its page keeps home's picture). */
    public function writable(): bool
    {
        return $this->title !== '' && in_array($this->place, self::PLACES, true) && preg_match(self::LETTERS, $this->label.$this->title.$this->line) === 1;
    }

    /** Set as type: an apostrophe and closing quotes curl, and spaces are single. */
    private static function typed(string $text): string
    {
        $text = trim((string) preg_replace('/\s+/u', ' ', $text));

        return str_replace(["'", '"'], ['’', '”'], (string) preg_replace('/(^|[\s(¿¡])"/u', '$1“', $text));
    }
}
