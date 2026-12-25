<?php

declare(strict_types=1);

namespace App\Support\Site;

use Illuminate\Support\HtmlString;

/**
 * A painted page's title with its last thought in red (Hillel's drawings, 2026-12-24; css/paper.css, `.pp-t em`): "The
 * difference, *in short*". Only how it's shown: the words are the ones given, in their order, so what's read, copied or
 * searched stays the same.
 */
final class Title
{
    /**
     * `$red` names the phrase; without one it's what follows the first colon, question mark or full stop, else the last
     * comma, and a title with none of them stays one color. `$row` puts the phrase on a line of its own.
     */
    public static function red(string $title, ?string $red = null, bool $row = false): HtmlString
    {
        [$before, $phrase, $after] = self::parts($title, $red);
        if ($phrase === '') {
            return new HtmlString(e($title));
        }

        return new HtmlString(e($before).'<em'.($row ? ' class="pp-row"' : '').'>'.e($phrase).'</em>'.e($after));
    }

    /**
     * The title's last word in red (its last `$words`), or what it closes with in brackets, as a song's name: "Amazing
     * *Grace*", "Are You Sleeping *(Frère Jacques)*". A title of one word stays one color.
     */
    public static function last(string $title, int $words = 1): HtmlString
    {
        $end = preg_match('/^.+\s(\([^()]+\))$/u', $title, $found) === 1 || preg_match('/^.+?\s((?:\S+\s){'.($words - 1).'}\S+)$/u', $title, $found) === 1 ? $found[1] : '';

        return self::red($title, $end);
    }

    /**
     * The phrase a title ends in, for a page's own heading that names none: what follows its punctuation, as `red` takes it,
     * else the last half of its words, two of three ("Drone tones for *practicing in tune*", "Side *by side*").
     * One word stays one color. `$words` says how many it is where halves would part a phrase ("What happens *to your voice*").
     */
    public static function tail(string $title, ?int $words = null): string
    {
        $phrase = self::parts($title, null)[1];
        $all = preg_split('/\s+/u', trim($title), -1, PREG_SPLIT_NO_EMPTY) ?: [];

        return $phrase !== '' || count($all) < 2 ? $phrase : implode(' ', array_slice($all, -($words ?? (count($all) === 3 ? 2 : intdiv(count($all), 2)))));
    }

    /**
     * The same title in its two halves, for a piece that sets them itself (the closing band's line, a card's first words).
     *
     * @return array{string, string}
     */
    public static function split(string $title): array
    {
        [$before, $phrase] = self::parts($title, null);

        return [trim($before), $phrase];
    }

    /**
     * How large a page's last line is, in hundredths of the band's width (css/paper.css, `.pp-close h2`, `--fs`): as large as its longer row
     * allows, and never larger than the short ones are drawn ("Not sure where to begin?"). In any language, so a longer one is a little smaller,
     * not a row more.
     */
    public static function fits(string ...$rows): float
    {
        return round(min(7.4, 179 / max(1, ...array_map(mb_strlen(...), $rows))), 2);
    }

    /** The same for a line given whole, in the two rows `red` and `tail` break it into. */
    public static function closing(string $title): float
    {
        $end = self::tail($title);

        return self::fits(trim(self::parts($title, $end)[0]), $end);
    }

    /** A line whose hyphenated words are never broken at their hyphen ("four-part", "sing-along"). */
    public static function whole(string $text): HtmlString
    {
        return new HtmlString((string) preg_replace('/\p{L}+(?:-\p{L}+)+/u', '<span class="pp-nobr">$0</span>', e($text)));
    }

    /** @return array{string, string, string} */
    private static function parts(string $title, ?string $red): array
    {
        if ($red !== null) {
            $at = $red === '' ? false : mb_strrpos($title, $red);

            return $at === false ? [$title, '', ''] : [mb_substr($title, 0, $at), $red, mb_substr($title, $at + mb_strlen($red))];
        }
        if (preg_match('/^(.+?[:?.!]\s)(\S.*)$/u', $title, $found) === 1 || preg_match('/^(.+,\s)(\S.*)$/u', $title, $found) === 1) {
            return [$found[1], $found[2], ''];
        }

        return [$title, '', ''];
    }
}
