<?php

declare(strict_types=1);

namespace App\Support\Sharing;

use Normalizer;

/**
 * The letters our type has, for what's drawn on a picture or in a video. A letter it lacks is drawn as an empty box, so words
 * are asked for here first: an emoji is left out, and words in other letters give way to something we can write
 * (HarmonyFacts::drawn). A page has the reader's own fonts and shows them as they are.
 */
final class Lettering
{
    /** Figtree, both weights: the plain card and the video. Latin, with Central Europe's accents. */
    public const FIGTREE = '\x{20}-\x{7E}\x{A0}-\x{AC}\x{AE}-\x{113}\x{116}-\x{127}\x{12A}\x{12B}\x{12E}-\x{137}\x{139}-\x{13E}\x{141}-\x{148}\x{14A}-\x{14D}\x{150}-\x{161}\x{164}\x{165}\x{16A}-\x{17E}\x{218}-\x{21B}\x{1E9E}\x{2013}\x{2014}\x{2018}-\x{201A}\x{201C}-\x{201E}\x{2020}-\x{2022}\x{2026}\x{2039}\x{203A}\x{20AC}\x{2122}\x{2212}';

    /** Alegreya and Alegreya Sans: the torn paper and the flights' cards. Latin, with Western Europe's accents. */
    public const ALEGREYA = '\x{20}-\x{7E}\x{A0}-\x{FF}\x{131}\x{152}\x{153}\x{1E9E}\x{2013}\x{2014}\x{2018}-\x{201A}\x{201C}-\x{201E}\x{2022}\x{2026}\x{2039}\x{203A}\x{20AC}\x{2122}\x{2212}';

    /** Whether every letter of it is in the type. */
    public static function has(string $text, string $type = self::FIGTREE): bool
    {
        return preg_match('/^['.$type.']*$/uD', $text) === 1;
    }

    /** The words as they can be drawn, without the emoji the type lacks; '' where it lacks a letter, never part of a name. */
    public static function drawable(string $text, string $type = self::FIGTREE): string
    {
        // An accent typed apart from its letter (as a Mac's file names have it) is one letter here.
        $text = Normalizer::normalize($text, Normalizer::FORM_C) ?: $text;
        $text = trim((string) preg_replace(['/(?!['.$type.'])[\p{So}\x{1F3FB}-\x{1F3FF}\x{FE0F}\x{200D}]/u', '/\s+/u'], ['', ' '], $text));

        return self::has($text, $type) ? $text : '';
    }
}
