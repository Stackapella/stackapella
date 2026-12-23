<?php

declare(strict_types=1);

namespace App\Support\Pages;

use App\Support\Http\Hosts;
use App\Support\Site\FlyPitch;
use Closure;
use Illuminate\Support\Facades\Lang;

/**
 * What a song part page hands the frontend's part player (js/public/part-player.js, mounted by
 * js/public/song-part-page.js): the song and the part, where "Open in the app" leads (left out here: the page has its
 * own button), the player's words from lang, and what "Is this part for me?" needs inside Sing it (docs/next-features-
 * 2026-11-29.md, feature 2): the part's range and the song's other parts with theirs, in MIDI, each with its page, and
 * the app's link tagged part-fit. Nothing more is fetched for it. After a Sing it run that heard singing, the app's link
 * tagged part-sung (next batch 2026-11-30, item 1): the app opens on that part's Record with the other parts playing.
 */
final class SongPartPage
{
    /** The source an arrival from the fit line counts as (config counts.sources). */
    public const SOURCE = 'part-fit';

    /** The source an arrival after a finished Sing it run counts as (config counts.sources). */
    public const SUNG = 'part-sung';

    /**
     * @param  array<string, mixed>  $page  SongParts::page()
     * @return array<string, mixed>
     */
    public static function player(array $page): array
    {
        return [
            'slug' => ((array) $page['song'])['slug'],
            'part' => ((array) $page['part'])['key'],
            'startUrl' => '',
            'sungApp' => Hosts::app('/?'.http_build_query(['song' => ((array) $page['song'])['slug'], 'part' => ((array) $page['part'])['key'], 'ref' => self::SUNG])),
            'words' => (array) Lang::get('site.song_part.player'),
            'fit' => [
                'low' => (int) ((array) $page['part'])['low'],
                'high' => (int) ((array) $page['part'])['high'],
                'parts' => array_values(array_map(static fn (array $p): array => ['key' => $p['key'], 'name' => $p['name'], 'low' => $p['low'], 'high' => $p['high'], 'url' => $p['url']], array_filter((array) $page['parts'], static fn (array $p): bool => ! $p['current'] && $p['high'] > $p['low']))),
                'app' => Hosts::app('/?'.http_build_query(['song' => ((array) $page['song'])['slug'], 'part' => ((array) $page['part'])['key'], 'ref' => self::SOURCE])),
            ],
            // Fly the Song once the part has played through (js/public/part-fly.js), only while the page has its way in.
            ...(($page['fly'] ?? null) !== null ? ['fly' => [...self::flyEnd($page), 'url' => ((array) $page['fly'])['end']]] : []),
        ];
    }

    /**
     * Fly the Song's card on a part page (App\Support\Site\FlyPitch), its part named in the line and on the button: the
     * melody's page says the melody, and a song a guest needs an account for says so. Null once the game isn't open.
     *
     * @param  array<string, mixed>  $page  SongParts::page(), with its `fly` (FlySong::part)
     * @return array{family: string, title: string, line: string, go: string, url: string, loop: ?string, film: array{wide: string, tall: string}|null}|null
     */
    public static function flyCard(array $page): ?array
    {
        $say = self::flySays($page);
        $fly = (array) $page['fly'];
        $card = FlyPitch::card('part', 'tool', [], (string) $fly['card'], (bool) $fly['account']);

        return $card === null ? null : [...$card, 'title' => $say('title'), 'go' => $say('go')];
    }

    /**
     * The same, for the painting that takes the notes' place once the part has played through (js/public/part-fly.js).
     *
     * @param  array<string, mixed>  $page
     * @return array{title: string, line: string, go: string, back: string}
     */
    private static function flyEnd(array $page): array
    {
        $say = self::flySays($page);

        return [
            'title' => $say('end'),
            'line' => (string) __('site.song_part.fly.'.(((array) $page['fly'])['account'] ? 'end_line_account' : 'end_line')),
            'go' => $say('go'),
            'back' => (string) __('site.song_part.fly.back'),
        ];
    }

    /**
     * How the way into Fly the Song says a thing of this part.
     *
     * @param  array<string, mixed>  $page
     * @return Closure(string): string
     */
    private static function flySays(array $page): Closure
    {
        $part = (array) $page['part'];
        $melody = $part['key'] === ((array) $page['song'])['melodyPart'];

        return static fn (string $key): string => (string) __('site.song_part.fly.'.$key.($melody ? '_melody' : ''), ['part' => mb_strtolower((string) $part['name'])]);
    }
}
