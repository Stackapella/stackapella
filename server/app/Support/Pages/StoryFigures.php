<?php

declare(strict_types=1);

namespace App\Support\Pages;

/**
 * A song story's pictures on its page (Hillel, 2026-11-12: "add images and links to the songs pages to make them more
 * immersive"): the story places each with `<!--figure:n-->` on its own line in a section or a timeline row, and gives
 * story['images'] keyed by n (src, srcset, width, height, alt, caption, date, library, callNumber, credit, licence,
 * licenceName, licenceUrl, sourceUrl) and story['hero'], the one drawn by the story's heading. A placeholder without its
 * picture draws nothing (app:stories:check fails a story that names a missing one). Until a story has pictures, this
 * changes nothing.
 */
final class StoryFigures
{
    /**
     * A section's or row's html with each placeholder as its figure (site._story-figure); pictures one after another stand
     * side by side (.st-figs). The one its painting took the place of (`painted`, see painting()) isn't shown again.
     *
     * @param  array<string, mixed>  $story
     */
    public static function fill(string $html, array $story): string
    {
        if (! str_contains($html, '<!--figure:')) {
            return $html;
        }

        return (string) preg_replace_callback('/<!--figure:[0-9]+-->(?:\s*<!--figure:[0-9]+-->)*/', static function (array $run) use ($story): string {
            preg_match_all('/<!--figure:([0-9]+)-->/', $run[0], $names);
            $images = array_filter(array_map(static fn (string $name): ?array => $name === ($story['painted'] ?? null) ? null : self::image($story, $name), $names[1]));
            $figures = implode("\n", array_map(static fn (array $image): string => view('site._story-figure', ['image' => $image, 'lazy' => true])->render(), $images));

            return count($images) > 1 ? '<div class="st-figs">'.$figures.'</div>' : $figures;
        }, $html);
    }

    /**
     * The song's watercolor (SongPaintings) as its story's first picture, or null when it has none. It's credited as the
     * photo it was painted from is, with that photo's date, library and link; and where the story has that photo itself, under
     * its caption, since it stands in its place (`name` is the photo's).
     *
     * @param  array<string, mixed>  $story
     * @return array<string, mixed>|null
     */
    public static function painting(string $slug, array $story): ?array
    {
        $featured = SongPictures::featured($slug, wide: false);
        $name = $featured['name'] ?? '';
        $language = app()->getLocale();
        $painting = $featured === null ? null : SongPaintings::of($slug, $name, $language, wide: false, large: true);
        if ($painting === null) {
            return null;
        }
        $shown = self::image($story, $name);
        $photo = $shown ?? SongMedia::forPage($slug, [$name], $language, static fn (string $caption): string => '')[$name] ?? [];

        return [...$photo, ...$painting, 'name' => $name, 'caption' => $shown['caption'] ?? '', 'credit' => rtrim(SongPictures::creditBefore($painting['credit'], (string) ($photo['licenceName'] ?? '')), ', ')];
    }

    /**
     * A picture's date, library and call number, and credit, as one line.
     *
     * @param  array<string, mixed>  $image
     */
    public static function credit(array $image): string
    {
        $library = implode(', ', array_filter([$image['library'] ?? null, $image['callNumber'] ?? null], static fn (mixed $v): bool => is_string($v) && $v !== ''));

        return implode(' · ', array_filter([$image['date'] ?? null, $library, $image['credit'] ?? null], static fn (mixed $v): bool => is_string($v) && $v !== ''));
    }

    /**
     * The story's lead picture, or null (also when its painting took its place).
     *
     * @param  array<string, mixed>  $story
     * @return array<string, mixed>|null
     */
    public static function hero(array $story): ?array
    {
        $key = $story['hero'] ?? null;

        return (is_string($key) || is_int($key)) && (string) $key !== ($story['painted'] ?? null) ? self::image($story, (string) $key) : null;
    }

    /**
     * One picture by its number, when the story gives it whole.
     *
     * @param  array<string, mixed>  $story
     * @return array<string, mixed>|null
     */
    private static function image(array $story, string $key): ?array
    {
        $image = ((array) ($story['images'] ?? []))[$key] ?? null;

        return is_array($image) && is_string($image['src'] ?? null) && (int) ($image['width'] ?? 0) > 0 && (int) ($image['height'] ?? 0) > 0 ? $image : null;
    }
}
