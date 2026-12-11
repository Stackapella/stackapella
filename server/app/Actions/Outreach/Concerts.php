<?php

declare(strict_types=1);

namespace App\Actions\Outreach;

use App\Models\OutreachTarget;
use App\Models\Template;
use App\Services\Mail\CloudflareTransport;
use App\Support\Http\Hosts;
use App\Support\Pages\SongParts;
use App\Support\Pages\SongStories;
use Closure;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/**
 * An organization's upcoming concert and the pieces it sings (docs/targeted-marketing-plan.md, item 2): research enters
 * each piece's title as the programme prints it, and the matcher finds the library song it is, conservatively (match());
 * the repertoire angle's draft names the concert and links each matched song's page, free for every singer. Only a song
 * with part pages (open, public domain) whose score has been checked against the composer's (`verified`) is ever
 * offered. Its first email goes no sooner than 6 weeks before the concert and no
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
     * A slug that names a song that can be offered (song()).
     */
    public static function rule(): Closure
    {
        return static function (string $attribute, mixed $value, Closure $fail): void {
            if (! is_string($value) || self::song($value) === null) {
                $fail(__('outreach.concert.unknown_song'));
            }
        };
    }

    /**
     * A library song that can be offered: it has part pages, and its score was checked against the composer's
     * (`verified`, set by the song lead as each passes).
     */
    public static function song(string $slug): ?Template
    {
        return self::offerable()[$slug] ?? null;
    }

    /**
     * Every song that can be offered, by slug: read once a request (the matcher and each piece ask).
     *
     * @return array<string, Template>
     */
    private static function offerable(): array
    {
        return once(static fn (): array => Template::query()->listed()->with('currentVersion')->whereNotNull('current_version_id')->get()
            ->filter(static fn (Template $t): bool => SongParts::hasPages($t) && self::verified($t))->keyBy('slug')->all());
    }

    public static function verified(Template $template): bool
    {
        $verified = ((array) $template->currentVersion?->data)['verified'] ?? null;

        return is_array($verified) && is_string($verified['date'] ?? null) && is_string($verified['source'] ?? null);
    }

    /**
     * The song a programme's title is, or null: the same words as an offerable song's title or one of its other names (its
     * `aliases`, and its story's alsoKnownAs), ignoring case, accents, punctuation, a leading "The" or "A" and a bracketed composer or
     * subtitle. Nothing looser: a title that could be two songs, or none exactly, matches nothing.
     */
    public static function match(string $title): ?string
    {
        $wanted = self::names($title);
        $found = [];

        foreach (self::catalogue() as $slug => $names) {
            if (array_intersect($wanted, $names) !== []) {
                $found[] = $slug;
            }
        }

        return count($found) === 1 ? $found[0] : null;
    }

    /** Countries south of the equator, whose spring is our autumn. */
    public const SOUTH = ['AR', 'AU', 'BR', 'CL', 'NZ', 'PE', 'PY', 'UY', 'ZA'];

    /** The concert's season where the organization is, or "soon" without a day. */
    public static function season(?string $date, ?string $country): string
    {
        if ($date === null) {
            return 'soon';
        }

        $seasons = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'];
        $month = (int) substr($date, 5, 2) - 1;

        return $seasons[in_array($country, self::SOUTH, true) ? ($month + 6) % 12 : $month];
    }

    /**
     * Every offerable song's names, normalized, by slug (once a request).
     *
     * @return array<string, list<string>>
     */
    private static function catalogue(): array
    {
        return once(static function (): array {
            $catalogue = [];

            foreach (self::offerable() as $template) {
                $story = SongStories::read((string) $template->slug) ?? [];
                $facts = is_array($story['facts'] ?? null) ? $story['facts'] : [];
                $others = is_string($facts['alsoKnownAs'] ?? null) ? $facts['alsoKnownAs'] : '';
                $split = preg_match('/[;|]/', $others) === 1 ? preg_split('/\s*[;|]\s*/', $others) : explode(',', $others);
                $names = [];

                $aliases = array_filter((array) (((array) $template->currentVersion?->data)['aliases'] ?? []), 'is_string');

                foreach ([(string) $template->title, ...$aliases, ...($others === '' ? [] : (array) $split)] as $name) {
                    $names = [...$names, ...self::names((string) $name)];
                }

                $catalogue[(string) $template->slug] = array_values(array_unique(array_filter($names)));
            }

            return $catalogue;
        });
    }

    /**
     * A title's matchable forms: whole, and without a bracketed part ("Ave verum corpus (Mozart)").
     *
     * @return list<string>
     */
    private static function names(string $title): array
    {
        $plain = static function (string $text): string {
            $text = Str::lower(Str::ascii($text));
            $text = (string) preg_replace('/[^a-z0-9 ]+/', ' ', $text);
            $text = trim((string) preg_replace('/\s+/', ' ', $text));

            return (string) preg_replace('/^(the|a|an) /', '', $text);
        };

        return array_values(array_unique(array_filter([$plain($title), $plain((string) preg_replace('/\([^)]*\)/', ' ', $title))])));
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
            $song = is_string($piece['song'] ?? null) && $piece['song'] !== '' ? $piece['song'] : null;
            $template = $song !== null ? self::song($song) : null;
            $shown = ['title' => (string) ($piece['title'] ?? $template->title ?? $song ?? ''), 'source' => (string) ($piece['source'] ?? ''), 'song' => $song];

            if (! $parts) {
                return $shown;
            }

            // Matched once, and still offerable now (its pages, its check).
            return [...$shown, 'songTitle' => $template?->title, 'url' => $template !== null ? Hosts::public('/songs/'.$song) : null, 'parts' => $template === null ? [] : array_map(static fn (array $p): array => ['key' => $p['key'], 'name' => $p['name'], 'url' => Hosts::public('/songs/'.$song.'/'.$p['key'])], SongParts::parts($template))];
        }, array_values(array_filter((array) $target->concert_pieces, 'is_array')));

        return ['title' => $target->concert_title, 'date' => $target->concert_on?->toDateString(), 'url' => $target->concert_url, 'pieces' => $pieces];
    }

    /**
     * The repertoire draft's words (Hillel, 2026-12-10: short and friendly, like him, no lists, no pitch): the matched
     * songs by their names on the programme, and each one's song page as a plain link.
     *
     * @return array{0: string, 1: string}|null null when it has no concert or no matched song
     */
    public static function opening(OutreachTarget $target): ?array
    {
        $concert = self::shown($target, parts: true);
        $pieces = array_values(array_filter($concert['pieces'] ?? [], static fn (array $p): bool => $p['url'] !== null && $p['parts'] !== []));

        if ($concert === null || $pieces === []) {
            return null;
        }

        $and = ' '.__('outreach.concert.and').' ';
        $titles = array_map(static fn (array $p): string => (string) $p['title'], $pieces);
        $links = array_map(static fn (array $p): string => (string) $p['url'], $pieces);
        $join = static fn (array $list): string => count($list) > 1 ? implode(', ', array_slice($list, 0, -1)).$and.end($list) : $list[0];
        $words = ['org' => $target->name, 'pieces' => $join($titles), 'link' => $join($links), 'when' => __('outreach.concert.when.'.self::season($concert['date'], $target->country))];

        // A programme's title is research's text: the subject on one line, as every angle's (SendOutreach::opening).
        return [CloudflareTransport::oneLine((string) __('outreach.angles.repertoire.subject', $words)), trim((string) __('outreach.angles.repertoire.body', $words))];
    }
}
