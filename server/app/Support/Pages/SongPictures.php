<?php

declare(strict_types=1);

namespace App\Support\Pages;

/**
 * A song's featured picture, the one its card shows on a collection page and its collection's panel shows on /songs
 * (Hillel, 2026-11-18: "pick an image from each song to use as the featured image when showing the song on the category
 * page, and then pick one song/image from the category page for the main songs page"). Only a photograph or painting of
 * a place, a thing or a scene (Hillel, 2026-11-18: "I like the photos of places or things but not sheet music or photos
 * of pages"): never sheet music, a hymnbook or title page, a manuscript, a printed or handwritten page, a score, a letter
 * or a map, and no portraits. SCENES lists the story pictures that are one; of those, in this order:
 *
 * 1. the story's `hero`, when its front matter names one;
 * 2. FEATURED, the site's pick where a song has more than one;
 * 3. the first SCENES lists for it.
 *
 * What the card shows is that picture's watercolor (SongPaintings; Hillel, 2026-12-24), and the photo itself only where it
 * has none.
 *
 * A song with none (no reviewed story, or only pages) has none (null): its card sets its title large in its collection's
 * palette instead (site._song-picture).
 */
final class SongPictures
{
    /**
     * Each song's story pictures (by name, as media.json's files) that are a photograph or painting of a place, a thing or
     * a scene, read one by one from the pictures and their alt text (2026-11-18). Everything else in the stories is a page:
     * music, words, a title page, a manuscript, a letter or telegram, a map or chart; and the portraits and group
     * photographs of people are left out too. A new picture is a page until it's listed here. The song photos found for
     * the songs that had none (2026-11-18, Hillel: "can you find a nice photo for each song") are each song's card
     * picture ("placement": "card" in its media.json), every one a place or a thing. A song's main picture is a place
     * (Hillel, 2026-12-25), so where a song has one it's listed first, and a thing its story tells of comes after it.
     */
    public const SCENES = [
        'abide-with-me' => ['4'], 'adir-hu' => ['5'], 'adon-olam' => ['6', '5'], 'all-glory-laud-and-honour' => ['5'], 'all-through-the-night' => ['3', '2'],
        'all-we-like-sheep' => ['1'], 'america-the-beautiful' => ['1'], 'amazing-grace' => ['2'], 'and-the-glory-of-the-lord' => ['2', '1'], 'angels-from-the-realms-of-glory' => ['1'],
        'angels-we-have-heard-on-high' => ['4'], 'are-you-sleeping' => ['5'], 'arroz-con-leche' => ['1'], 'asleep-in-the-deep' => ['4'],
        'auld-lang-syne' => ['1'], 'ave-maria-arcadelt' => ['1'], 'ave-verum-corpus' => ['4'], 'away-in-a-manger' => ['5', '4'], 'balm-in-gilead' => ['4'],
        'battle-hymn-of-the-republic' => ['1'], 'be-thou-my-vision' => ['4'], 'befiehl-du-deine-wege' => ['4'], 'behold-the-lamb-of-god' => ['1'], 'blessed-assurance' => ['1'], 'blow-boys-blow' => ['5', '1'], 'blow-the-man-down' => ['3'],
        'brahms-lullaby' => ['5', '4'], 'bully-in-the-alley' => ['5'], 'cantique-de-jean-racine' => ['1'], 'cerca-de-ti-senor' => ['1'], 'christ-the-lord-is-risen-today' => ['5'], 'christians-awake' => ['2', '1'],
        'come-thou-fount' => ['5'], 'come-ye-thankful-people' => ['4', '3'], 'comin-thro-the-rye' => ['5'],
        'confutatis-mozart' => ['1'], 'coventry-carol' => ['4'], 'crown-him-with-many-crowns' => ['1'], 'daisy-bell' => ['5', '4'], 'danny-boy' => ['3', '4'], 'deck-the-halls' => ['5', '2'],
        'deep-river' => ['4'], 'der-mond-ist-aufgegangen' => ['1'], 'didnt-my-lord-deliver-daniel' => ['2'], 'die-gedanken-sind-frei' => ['1'], 'dies-irae-mozart' => ['4'], 'ding-dong-merrily-on-high' => ['2', '1'], 'doxology' => ['1'], 'down-by-the-old-mill-stream' => ['3'],
        'drunken-sailor' => ['1'], 'echad-mi-yodea' => ['4'], 'ein-keloheinu' => ['1'], 'el-cant-dels-ocells' => ['4'],
        'eliyahu-hanavi' => ['4', '3'], 'every-time-i-feel-the-spirit' => ['1'], 'ezekiel-saw-the-wheel' => ['3'],
        'for-unto-us-a-child-is-born' => ['1'], 'go-down-moses' => ['3'], 'god-rest-ye' => ['4'], 'god-so-loved-the-world-stainer' => ['5'],
        'good-christian-men-rejoice' => ['1'], 'good-king-wenceslas' => ['1'], 'greensleeves' => ['6'], 'grosser-gott-wir-loben-dich' => ['1'],
        'guide-me-o-thou-great-redeemer' => ['1'], 'hallelujah-chorus' => ['1'], 'happy-birthday' => ['4', '3'], 'hark-the-herald' => ['3'], 'haul-away-joe' => ['2'],
        'haul-on-the-bowline' => ['5'], 'he-watching-over-israel' => ['1'], 'heavenly-treasures' => ['4', '2'], 'hey-ho-nobody-home' => ['5', '4'],
        'holy-holy-holy' => ['4'], 'home-on-the-range' => ['1', '2'], 'how-lovely-are-the-messengers' => ['1'], 'i-saw-three-ships' => ['4'],
        'i-will-bow-and-be-simple' => ['1'], 'in-dulci-jubilo' => ['1'], 'in-the-bleak-midwinter' => ['1'], 'in-the-garden' => ['1'],
        'it-came-upon-the-midnight-clear' => ['5'], 'it-is-well' => ['5'], 'jerusalem' => ['5', '4'],
        'jingle-bells' => ['5', '4'], 'joy-to-the-world' => ['4'], 'joyful-joyful-we-adore-thee' => ['1'], 'keep-on-the-sunny-side' => ['4'], 'ki-lo-naeh' => ['6'],
        'la-golondrina' => ['1'], 'la-paloma' => ['1'], 'lacrimosa-mozart' => ['6'], 'las-mananitas' => ['5'], 'leaning-on-the-everlasting-arms' => ['1'], 'leave-her-johnny' => ['1'], 'lecha-dodi' => ['1'],
        'let-me-call-you-sweetheart' => ['5'], 'lift-every-voice' => ['5'], 'loch-lomond' => ['3', '4'],
        'locus-iste' => ['1'], 'londons-burning' => ['5'], 'los-pollitos-dicen' => ['1'], 'maoz-tzur' => ['4', '1'], 'michael-row' => ['4'],
        'nearer-my-god' => ['5'], 'noche-de-paz' => ['5'], 'now-is-the-month-of-maying' => ['6', '5'],
        'now-thank-we-all-our-god' => ['4'], 'o-come-all-ye-faithful' => ['3'], 'o-come-o-come-emmanuel' => ['1'], 'o-for-a-thousand-tongues' => ['1'],
        'o-holy-night' => ['4'], 'o-little-town-of-bethlehem' => ['2'], 'o-sacred-head-now-wounded' => ['4'], 'o-the-beautiful-treasure' => ['4', '3'],
        'ode-to-joy' => ['5'], 'oh-how-lovely' => ['5', '3'], 'oh-que-amigo-nos-es-cristo' => ['1'], 'once-in-royal-davids-city' => ['1'],
        'oy-chanukah' => ['2', '3'], 'pastores-a-belen' => ['4'], 'praise-to-the-lord' => ['5'],
        'red-red-rose' => ['5'], 'rex-tremendae-mozart' => ['1'], 'riu-riu-chiu' => ['4', '3'], 'row-row-row' => ['6', '3', '5'], 'sakura-sakura' => ['1'], 'santo-santo-santo' => ['1'], 'see-amid-the-winters-snow' => ['1'],
        'shall-we-gather' => ['5', '1'], 'shchedryk' => ['1'], 'shema-yisrael' => ['3', '1', '2'], 'shenandoah' => ['3'], 'shoshanat-yaakov' => ['5'],
        'silent-night' => ['1'], 'simple-gifts' => ['5', '2', '3', '4'], 'since-by-man-came-death' => ['1'], 'skye-boat-song' => ['2'],
        'so-nimm-denn-meine-haende' => ['1'], 'spanish-ladies' => ['4'], 'standing-on-the-promises' => ['1'], 'star-spangled-banner' => ['1'], 'steal-away' => ['2'], 'surely-he-hath-borne-our-griefs' => ['1'], 'sweet-adeline' => ['4'], 'swing-low' => ['3'],
        'the-first-noel' => ['4'], 'the-holly-and-the-ivy' => ['1', '3'], 'the-lord-bless-you' => ['5', '4'], 'the-strife-is-oer' => ['5'], 'the-twelve-days-of-christmas' => ['1'], 'thine-be-the-glory' => ['4'],
        'the-water-is-wide' => ['3'], 'three-blind-mice' => ['5'], 'tis-so-sweet-to-trust-in-jesus' => ['1'], 'twinkle-twinkle-little-star' => ['1'], 'tzur-mishelo' => ['6', '5'], 'unto-us-is-born-a-son' => ['1'],
        'wade-in-the-water' => ['3'], 'we-gather-together' => ['3'], 'we-three-kings' => ['5', '3', '4'], 'wenn-ich-einmal-soll-scheiden' => ['4'], 'wer-hat-dich-so-geschlagen' => ['3'],
        'were-you-there' => ['3'], 'what-a-friend-we-have-in-jesus' => ['1'], 'what-child-is-this' => ['1'], 'when-i-survey-the-wondrous-cross' => ['5'], 'while-shepherds-watched' => ['1'], 'white-coral-bells' => ['5', '3'],
        'who-will-bow-and-bend' => ['3', '1'], 'wie-lieblich-sind-deine-wohnungen' => ['4'], 'will-ye-no-come-back-again' => ['5', '1'], 'with-cat-like-tread' => ['5'], 'worthy-is-the-lamb' => ['1'],
        'ye-banks-and-braes' => ['1'],
    ];

    /** The scene a song's card shows where it has more than one and the first isn't the best: by name, from SCENES. */
    public const FEATURED = [
        'danny-boy' => '4', 'home-on-the-range' => '2', 'loch-lomond' => '4', 'the-holly-and-the-ivy' => '3',
    ];

    /** Where a frame centres a picture, as CSS object-position, when nothing says better: the middle of its top half. */
    public const FOCUS = '50% 25%';

    /** The licences that ask for a credit wherever the picture is shown (SongMedia::LICENCES); the rest ask for none. */
    private const ATTRIBUTION = ['CC-BY-4.0'];

    /**
     * A song's featured picture as a card shows it, its alt in the page's language (English where the record has none), or
     * null when it has none: its watercolor, or the photo where it has no painting. One of its SCENES: a picture placed in
     * its story, or one added for its card alone ("placement": "card" in media.json: the song photos, 2026-11-18), so a
     * story's translations are untouched. `wide`: the frame is (SongPaintings::of).
     *
     * @return array{name: string, src: string, srcset: string, width: int, height: int, alt: string, focus: string, strip: string, credit: string|null, creditBefore: string|null, licenceName: string|null, licenceUrl: string|null}|null
     */
    public static function featured(string $slug, bool $wide = true): ?array
    {
        $scenes = self::SCENES[$slug] ?? [];
        if ($scenes === []) {
            return null;
        }

        return self::choose($slug, SongStories::front($slug)['hero'] ?? null, SongMedia::forPage($slug, $scenes, app()->getLocale(), static fn (string $caption): string => e($caption)), app()->getLocale(), $wide);
    }

    /** A credit's words before its licence's name, with the comma that joins them (none when the credit is the name alone). */
    public static function creditBefore(string $credit, string $licenceName): string
    {
        $at = $licenceName !== '' ? mb_strrpos($credit, $licenceName) : false;
        $before = rtrim($at !== false ? mb_substr($credit, 0, $at) : $credit, ' ,·');

        return $before !== '' && $licenceName !== '' ? $before.', ' : $before;
    }

    /**
     * A words card's ground, one of three (s-fpic-v0 to v2), by its place on the page (`variant`, so neighbours differ),
     * else by the song.
     */
    public static function ground(?int $variant, string $key): string
    {
        return 's-fpic-v'.(($variant ?? crc32($key)) % 3);
    }

    /**
     * The song's opening words, for a card with no picture of a place or thing: its first sung line (and the next, when
     * the first is under four words), from its card's line; '' when it has none (a hummed part).
     *
     * @param  array<string, mixed>|null  $line  Landing::line()'s
     */
    public static function opening(?array $line): string
    {
        $words = array_values(array_filter((array) ($line['words'] ?? []), static fn (mixed $w): bool => is_array($w) && is_string($w['text'] ?? null)));
        $text = '';
        foreach (Landing::lines(array_map(static fn (array $w): array => ['beat' => (float) ($w['beat'] ?? 0), 'text' => (string) $w['text'], 'joins' => (bool) ($w['joins'] ?? false), 'br' => (bool) ($w['br'] ?? false)], $words)) as $sung) {
            $text = trim($text.' '.Landing::sentence($sung));
            if (str_word_count($text) >= 4) {
                break;
            }
        }

        // Without the comma or semicolon the line breaks on: it's quoted whole.
        return rtrim($text, ' ,;:');
    }

    /**
     * @param  array<string, array<string, mixed>>  $images  SongMedia::forPage()'s, by name
     * @return array{name: string, src: string, srcset: string, width: int, height: int, alt: string, focus: string, strip: string, cut: array{src: string, width: int, height: int}|null, credit: string|null, creditBefore: string|null, licenceName: string|null, licenceUrl: string|null}|null
     */
    private static function choose(string $slug, ?string $hero, array $images, string $language = 'en', bool $wide = true): ?array
    {
        // Only its scenes (SCENES), never a page, and only one the site has sizes for.
        $scenes = self::SCENES[$slug] ?? [];
        $images = array_filter($images, static fn (array $image, int|string $name): bool => in_array((string) $name, $scenes, true) && is_string($image['src'] ?? null) && (int) ($image['width'] ?? 0) > 0 && (int) ($image['height'] ?? 0) > 0, ARRAY_FILTER_USE_BOTH);
        if ($images === []) {
            return null;
        }
        $name = match (true) {
            $hero !== null && isset($images[$hero]) => $hero,
            isset(self::FEATURED[$slug], $images[self::FEATURED[$slug]]) => self::FEATURED[$slug],
            default => (string) array_key_first($images),
        };
        /** @var array<string, mixed> $image */
        $image = $images[$name];
        $painting = SongPaintings::of($slug, (string) $name, $language, $wide);
        $attribution = in_array($image['licence'] ?? null, self::ATTRIBUTION, true);
        $credit = $painting['credit'] ?? $image['credit'] ?? null;
        $credit = $attribution && is_string($credit) && $credit !== '' ? $credit : null;
        $licenceName = $attribution ? (string) ($image['licenceName'] ?? '') : null;

        return [
            'name' => $name,
            'src' => $painting['src'] ?? (string) $image['src'],
            // Its 480 and 960 px sizes: a card is never wider than about 600 px, so the 1440 is left out.
            'srcset' => $painting['srcset'] ?? implode(', ', array_filter(array_map('trim', explode(',', (string) ($image['srcset'] ?? ''))), static fn (string $size): bool => $size !== '' && ! str_ends_with($size, ' 1440w'))),
            'width' => $painting['width'] ?? (int) $image['width'],
            'height' => $painting['height'] ?? (int) $image['height'],
            'alt' => $painting['alt'] ?? (string) ($image['alt'] ?? ''),
            'focus' => $painting['focus'] ?? self::FOCUS,
            'strip' => $painting['strip'] ?? self::FOCUS,
            // The painting's strip as a small file of its own (SongPaintings), or null.
            'cut' => $painting['cut'] ?? null,
            // Only where its licence asks for one: the song's page credits every picture in full.
            'credit' => $credit,
            // The credit's words before its licence's name, which the card links once ("ECetc Church Photos, via Wikimedia
            // Commons, " then "CC BY 4.0"): a credit that already names its licence ends there.
            'creditBefore' => $credit !== null ? self::creditBefore($credit, $licenceName ?? '') : null,
            'licenceName' => $licenceName,
            'licenceUrl' => $attribution && is_string($image['licenceUrl'] ?? null) ? $image['licenceUrl'] : null,
        ];
    }
}
