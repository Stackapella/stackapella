<?php

declare(strict_types=1);

namespace App\Support\Pages;

/**
 * The watercolors of the songs' featured pictures (Hillel, 2026-12-24: "we gave each song a header image. have the
 * animator convert each to a watercolor style"). The stories folder's paintings.json gives each song's: the picture it
 * was painted from (a name in its media.json), where its frame centres it, where the wide one does when it has one, where
 * a narrow strip does (`strip`, about 4 to 1) when that isn't the same place, its alt in each language, and its credit.
 * Its files stand beside the photo's, which stays as it was: <n>-wc-480, -960 and -1440.webp, and <n>-wc-wide-480, -960 and -1440.webp for an object that needs room in a wide frame (a harp, a cup).
 * <n>-wc-strip.webp is that narrow strip already cut (716 x 168), so a page of thirty cards fetches thirty strips and not thirty pictures.
 *
 * A painting is never the only one: a song without its painting, or without its files, shows its photo (SongPictures).
 */
final class SongPaintings
{
    /** The widths a card asks for: never wider than about 600 px, so the 1440 is left out. */
    private const CARD_WIDTHS = [480, 960];

    /** A picture on its own, as a story's first, may be wider. */
    private const LARGE_WIDTHS = [480, 960, 1440];

    /**
     * Every song's painting, by its slug, as the content gives them.
     *
     * @return array<string, array<string, mixed>>
     */
    public static function all(): array
    {
        $path = config('content.stories').'/paintings.json';

        return once(static function () use ($path): array {
            $list = is_file($path) ? json_decode((string) file_get_contents($path), true) : null;

            return array_filter(is_array($list) ? $list : [], 'is_array');
        });
    }

    /**
     * The painting of a song's picture for a frame of any page: which file, its sizes, its centre, alt and credit, and
     * nothing of how the page lays it out. A `wide` frame (a card's head, a strip) gets the wide one where there is one;
     * another (a snapshot, a picture on its own) the ordinary one, up to 1440 px when it's shown `large`. Null when that picture has none, or its files aren't
     * all here. `cut` is its strip's own file, or null when it has none (the strip is then the picture itself, centred on `strip`).
     *
     * @return array{src: string, srcset: string, width: int, height: int, alt: string, focus: string, strip: string, cut: array{src: string, width: int, height: int}|null, credit: string}|null
     */
    public static function of(string $slug, string $name, string $language, bool $wide = true, bool $large = false): ?array
    {
        $painting = self::all()[$slug] ?? null;
        if ($painting === null || ($painting['picture'] ?? null) !== $name) {
            return null;
        }
        $wideFocus = $wide ? self::focus($painting['wide'] ?? null) : null;
        $sizes = $wideFocus !== null ? (self::sizes($slug, $name.'-wc-wide', self::CARD_WIDTHS) ?? self::sizes($slug, $name.'-wc-wide', [960])) : null;
        $focus = $sizes !== null ? $wideFocus : self::focus($painting['focus'] ?? null);
        $sizes ??= self::sizes($slug, $name.'-wc', $large ? self::LARGE_WIDTHS : self::CARD_WIDTHS);
        if ($sizes === null) {
            return null;
        }
        $largest = $sizes[array_key_last($sizes)];
        $alt = $painting['alt'][$language] ?? $painting['alt']['en'] ?? '';

        return [
            'src' => $largest['src'],
            'srcset' => implode(', ', array_map(static fn (array $size): string => $size['src'].' '.$size['width'].'w', $sizes)),
            'width' => $largest['width'],
            'height' => $largest['height'],
            'alt' => is_string($alt) ? $alt : '',
            'focus' => $focus ?? SongPictures::FOCUS,
            // A strip shows the wide frame's file, so its place is one in that.
            'strip' => ($wide ? self::focus($painting['strip'] ?? null) : null) ?? $focus ?? SongPictures::FOCUS,
            'cut' => self::cut($slug, $name),
            'credit' => self::credit($slug, is_string($painting['credit'] ?? null) ? $painting['credit'] : ''),
        ];
    }

    /**
     * Its credit in the page's language. The ones a card shows (a licence that asks for it) are the site's words
     * (pages.songs.painted), so they can be read in Spanish too; any other is as the content gives it.
     */
    private static function credit(string $slug, string $credit): string
    {
        return trans()->has('pages.songs.painted.'.$slug) ? (string) __('pages.songs.painted.'.$slug) : $credit;
    }

    /**
     * The files at these widths, each by the width it really has (a narrow picture is never made larger), or null when
     * one is missing.
     *
     * @param  list<int>  $widths
     * @return non-empty-list<array{src: string, width: int, height: int}>|null
     */
    private static function sizes(string $slug, string $name, array $widths): ?array
    {
        $sizes = [];
        foreach ($widths as $width) {
            $path = SongMedia::served($slug, $name.'-'.$width.'.webp');
            $size = $path !== null ? getimagesize($path) : false;
            if ($size === false) {
                return null;
            }
            $sizes[] = ['src' => SongMedia::url($slug, $name, $width), 'width' => $size[0], 'height' => $size[1]];
        }

        return $sizes === [] ? null : $sizes;
    }

    /**
     * The painting's strip, already cut, or null without one.
     *
     * @return array{src: string, width: int, height: int}|null
     */
    private static function cut(string $slug, string $name): ?array
    {
        $path = SongMedia::served($slug, $name.'-wc-strip.webp');
        $size = $path !== null ? getimagesize($path) : false;

        return $size !== false ? ['src' => SongMedia::url($slug, $name, 'wc-strip'), 'width' => $size[0], 'height' => $size[1]] : null;
    }

    /** A place in the picture as CSS object-position ("50% 25%"), or null: it goes into the page's style. */
    private static function focus(mixed $focus): ?string
    {
        return is_string($focus) && preg_match('/^\d{1,3}% \d{1,3}%$/', $focus) === 1 ? $focus : null;
    }
}
