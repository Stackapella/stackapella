<?php

declare(strict_types=1);

namespace App\Support\Templates;

use App\Actions\Counts\RecordCounts;
use App\Enums\TemplateAccess;
use App\Models\Template;
use App\Support\Flags;
use App\Support\Http\Hosts;

/**
 * Fly the Song on a song's page and its parts' (docs/kite-game-plan.md, "The way in"): whether the game can fly a song or one
 * part of it, by the game's own rule (web/js/fly-song.js and flight-songs.js: open, with a singer's part of at least MIN_NOTES
 * notes), and the link to it while the `fly_song` switch is on for everyone. FlySongTest reads the game's rule, so the two
 * can't come apart.
 */
final class FlySong
{
    public const FLAG = 'fly_song';

    /** The source its link carries into the app (config counts.sources). */
    public const SOURCE = 'song-fly';

    /** A part page's card, and its painting once the part has played through (config counts.sources). */
    public const PART = 'part-fly';

    public const PART_END = 'part-fly-end';

    /** The game's own address in the app. */
    private const PATH = '/fly-the-song';

    /** A part with fewer notes is no flight: fly-song.js's MIN_NOTES. */
    public const MIN_NOTES = 12;

    /** Whether the game can fly this song: open to singers, with a part long enough among those sung by the most singers. */
    public static function flies(Template $template): bool
    {
        return self::parts($template) !== [];
    }

    /**
     * The keys of the parts the game can fly, none of a song that isn't open to singers.
     *
     * @return list<string>
     */
    public static function parts(Template $template): array
    {
        if (! Catalogue::isOpen($template)) {
            return [];
        }

        $data = (array) ($template->currentVersion->data ?? []);
        $voicings = (array) ($data['voicings'] ?? []);
        $sung = $voicings === [] ? null : (array) ($voicings[max(array_map('intval', array_keys($voicings)))] ?? []);
        $flown = [];

        foreach (array_filter((array) ($data['parts'] ?? []), 'is_array') as $part) {
            if (($part['kind'] ?? null) === 'instrument' || ($sung !== null && ! in_array($part['key'] ?? null, $sung, true))) {
                continue;
            }
            $notes = array_filter((array) ($part['guide']['notes'] ?? []), static fn (mixed $note): bool => is_array($note) && is_numeric($note['pitch'] ?? null));
            if (count($notes) >= self::MIN_NOTES) {
                $flown[] = (string) ($part['key'] ?? '');
            }
        }

        return $flown;
    }

    /**
     * A new account's anonymous count when it was made on the way back to the game (`$intended`, the path it goes on to), beside
     * its sign_up: a number for the day, and nothing kept on the account.
     */
    public static function signedUp(?string $intended, ?string $country): void
    {
        if ($intended !== null && parse_url($intended, PHP_URL_PATH) === self::PATH) {
            app(RecordCounts::class)->server('flight_sign_up', true, $country);
        }
    }

    /**
     * The game with this song, for a page everyone gets the same copy of: only while the switch is on for everyone (never one
     * account's), for a song it can fly that isn't withheld where the visitor is (`$here`). Else null.
     */
    public static function link(Template $template, bool $here): ?string
    {
        if (! $here || ! app(Flags::class)->on(self::FLAG) || ! self::flies($template)) {
            return null;
        }

        return Hosts::app('/fly-the-song?'.http_build_query(['song' => $template->slug, 'ref' => self::SOURCE]));
    }

    /**
     * The game with this part of the song, for its part page: `card` and `end` (each way in's own link) and whether a guest
     * needs an account to fly it. Null on the song page's terms, or when this part alone is too short to fly.
     *
     * @return array{card: string, end: string, account: bool}|null
     */
    public static function part(Template $template, string $key, bool $here): ?array
    {
        if (! $here || ! app(Flags::class)->on(self::FLAG) || ! in_array($key, self::parts($template), true)) {
            return null;
        }
        $link = static fn (string $source): string => Hosts::app('/fly-the-song?'.http_build_query(['song' => $template->slug, 'part' => $key, 'ref' => $source]));

        return ['card' => $link(self::PART), 'end' => $link(self::PART_END), 'account' => $template->access === TemplateAccess::Plus];
    }
}
