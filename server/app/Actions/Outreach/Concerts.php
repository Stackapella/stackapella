<?php

declare(strict_types=1);

namespace App\Actions\Outreach;

use App\Models\OutreachTarget;
use App\Models\Template;
use App\Support\Http\Hosts;
use App\Support\Pages\SongParts;
use Closure;
use Illuminate\Support\Carbon;

/**
 * An organization's upcoming concert and the library songs it sings (docs/targeted-marketing-plan.md, item 2): the
 * repertoire angle's draft names the concert and links each song's part pages, free for every singer. Only a song with
 * part pages (open, public domain) can be named. Its first email goes no sooner than 6 weeks before the concert and no
 * later than 3 (send_not_before and send_by, unless they're set by hand).
 */
final class Concerts
{
    public const ANGLE = 'repertoire';

    public const EARLIEST_WEEKS = 6;

    public const LATEST_WEEKS = 3;

    /** Hillel's go-ahead on the repertoire email's words: until then, none goes out automatically. */
    public const FLAG = 'outreach_repertoire';

    public const MAX_PIECES = 5;

    /**
     * A slug that names a song with part pages.
     */
    public static function rule(): Closure
    {
        return static function (string $attribute, mixed $value, Closure $fail): void {
            if (! is_string($value) || self::song($value) === null) {
                $fail(__('outreach.concert.unknown_song'));
            }
        };
    }

    public static function song(string $slug): ?Template
    {
        $template = Template::query()->listed()->with('currentVersion')->where('slug', $slug)->first();

        return $template !== null && SongParts::hasPages($template) ? $template : null;
    }

    /**
     * The send window from the concert's day, where the dates aren't set by hand.
     */
    public static function window(OutreachTarget $target): void
    {
        if ($target->concert_on === null) {
            return;
        }

        $day = Carbon::parse($target->concert_on->toDateString());
        $target->send_not_before ??= $day->copy()->subWeeks(self::EARLIEST_WEEKS);
        $target->send_by ??= $day->copy()->subWeeks(self::LATEST_WEEKS);
    }

    /**
     * The concert as Admin shows it, its songs with their titles and part pages when $parts.
     *
     * @return array{title: string, date: string|null, url: string|null, pieces: list<array<string, mixed>>}|null
     */
    public static function shown(OutreachTarget $target, bool $parts = false): ?array
    {
        if ($target->concert_title === null) {
            return null;
        }

        $pieces = array_map(static function (array $piece) use ($parts): array {
            $song = (string) ($piece['song'] ?? '');
            $shown = ['song' => $song, 'source' => (string) ($piece['source'] ?? '')];

            if (! $parts) {
                return $shown;
            }

            $template = self::song($song);

            return [...$shown, 'title' => $template?->title, 'parts' => $template === null ? [] : array_map(static fn (array $p): array => ['key' => $p['key'], 'name' => $p['name'], 'url' => Hosts::public('/songs/'.$song.'/'.$p['key'])], SongParts::parts($template))];
        }, array_values(array_filter((array) $target->concert_pieces, 'is_array')));

        return ['title' => $target->concert_title, 'date' => $target->concert_on?->toDateString(), 'url' => $target->concert_url, 'pieces' => $pieces];
    }

    /**
     * The repertoire draft's words: the concert, its day, and each song's part pages, plain links.
     *
     * @return array{0: string, 1: string}|null null when it has no concert or no song with pages
     */
    public static function opening(OutreachTarget $target): ?array
    {
        $concert = self::shown($target, parts: true);
        $pieces = array_values(array_filter($concert['pieces'] ?? [], static fn (array $p): bool => $p['parts'] !== []));

        if ($concert === null || $pieces === []) {
            return null;
        }

        $titles = array_map(static fn (array $p): string => (string) $p['title'], $pieces);
        $list = count($titles) > 1 ? implode(', ', array_slice($titles, 0, -1)).' '.__('outreach.concert.and').' '.end($titles) : $titles[0];
        $links = implode("\n\n", array_map(static fn (array $p): string => $p['title']."\n".implode("\n", array_map(static fn (array $part): string => $part['name'].': '.$part['url'], $p['parts'])), $pieces));
        $date = $concert['date'] !== null ? Carbon::parse($concert['date'])->format('l j F') : null;
        $words = ['org' => $target->name, 'concert' => $concert['title'], 'pieces' => $list, 'links' => $links, 'date' => $date ?? ''];

        return [(string) __('outreach.angles.repertoire.subject', $words), trim((string) __($date !== null ? 'outreach.angles.repertoire.body' : 'outreach.angles.repertoire.body_undated', $words))];
    }
}
