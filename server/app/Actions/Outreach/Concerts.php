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
use Illuminate\Support\Collection;
use Illuminate\Support\Str;

/**
 * An organization's upcoming concert and the pieces it sings (docs/targeted-marketing-plan.md, item 2): research enters
 * each piece's title and composer as the program prints them, and the matcher finds the library song it is,
 * conservatively, with its reason (match()); the repertoire angle's draft names the concert and links each matched song's
 * page, free for every singer. Only a song with part pages (open, public domain) whose score has been checked against the
 * composer's (`verified`) is ever offered. Its first email goes no sooner than 6 weeks before the concert and no later
 * than 3 (send_not_before and send_by, unless they're set by hand; the automatic send keeps to the 6 to 3 weeks always).
 */
final class Concerts
{
    public const ANGLE = 'repertoire';

    public const EARLIEST_WEEKS = 6;

    public const LATEST_WEEKS = 3;

    /** Hillel's go-ahead on the repertoire email's words: until then, none goes out automatically. */
    public const FLAG = 'outreach_repertoire';

    public const MAX_PIECES = 5;

    /** The reasons that are a match (match()); `by_hand` is a song research named itself. */
    public const MATCHED = ['title_and_composer', 'traditional', 'other_name'];

    /** Every reason a piece can carry: a match, or why it isn't one. */
    public const REASONS = ['title_and_composer', 'traditional', 'other_name', 'by_hand', 'no_song', 'no_composer', 'other_composer', 'not_checked', 'two_songs'];

    /** Words that make a program's composer "traditional": no one wrote it that we know of. */
    private const TRADITIONAL = ['traditional', 'trad', 'anon', 'anonymous', 'folk', 'spiritual', 'plainsong', 'plainchant', 'unknown'];

    /** Words before a name that say what they did, not who they are ("arr. Willcocks", "music by Handel"). */
    private const ROLE = '/^(?:(?:music|attrib|attr|attributed|setting|set|after|composed|by|to) )+/';

    /** Countries south of the equator, whose spring is our autumn. */
    public const SOUTH = ['AR', 'AU', 'BR', 'CL', 'NZ', 'PE', 'PY', 'UY', 'ZA'];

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
        return once(static fn (): array => self::withPages()->filter(static fn (Template $t): bool => self::verified($t))->keyBy('slug')->all());
    }

    /**
     * Every listed song with part pages (once a request).
     *
     * @return Collection<int, Template>
     */
    private static function withPages(): Collection
    {
        return once(static fn (): Collection => Template::query()->listed()->with('currentVersion')->whereNotNull('current_version_id')->get()
            ->filter(static fn (Template $t): bool => SongParts::hasPages($t))->values()->toBase());
    }

    public static function verified(Template $template): bool
    {
        $verified = ((array) $template->currentVersion?->data)['verified'] ?? null;

        return is_array($verified) && is_string($verified['date'] ?? null) && is_string($verified['source'] ?? null);
    }

    /**
     * The song a program's piece is, and why (or why not), conservatively (docs/targeted-marketing-plan.md, 2.3): only
     * a song that can be offered (song()), and only when the program says so twice over:
     * - `title_and_composer`: the same words as the song's title, and the program's composer is one of the song's (its
     *   makers who wrote the music, or the printed arrangement or edition we sing: "Mozart", "W. A. Mozart" and "Wolfgang Amadeus
     *   Mozart" are his; "Williams" is Vaughan Williams but "John Williams" isn't);
     * - `traditional`: the same title, the program says it's traditional (or anonymous, a folk song, a spiritual) and
     *   names no one else (another's arrangement isn't ours), and so is ours (no maker wrote its music);
     * - `other_name`: the same words as another of the song's names (its `aliases`, its story's alsoKnownAs), and its
     *   composer (or traditional) as above. Never the other name alone: they include names other pieces have too
     *   ("Hallelujah" is the Hallelujah Chorus's, and Cohen's; "Gloria in excelsis Deo", "A Prayer").
     * The words ignore case, accents, punctuation, a leading "The" or "A" and a bracketed part; with no composer given, a
     * bracketed name that is the song's composer counts as one ("The Call (Vaughan Williams)"). Anything looser matches
     * nothing: a title alone, a word more or less, another composer, or two songs at once. The reason names the songs
     * compared, and the name and the maker that matched, so a person can check it.
     *
     * @return array{song: string|null, reason: array{code: string, songs: list<string>, name: string|null, maker: string|null}}
     */
    public static function match(string $title, ?string $composer = null): array
    {
        $wanted = array_flip(self::names($title));
        $given = trim((string) $composer);
        $people = self::people($given !== '' ? $given : implode('; ', self::brackets($title)));
        $found = [];

        foreach (self::catalogue() as $slug => $song) {
            $byTitle = array_values(array_intersect_key($song['titles'], $wanted));
            $byOther = array_values(array_intersect_key($song['others'], $wanted));

            if ($byTitle === [] && $byOther === []) {
                continue;
            }

            [$verdict, $maker] = self::composer($people, $song);

            // A bracket counts only when it's this song's composer: "(St Matthew Passion, No. 54)" says nothing either way.
            if ($given === '' && $verdict === 'other') {
                $verdict = 'none';
            }

            $code = match (true) {
                $byTitle !== [] && $verdict === 'composer' => 'title_and_composer',
                $byTitle !== [] && $verdict === 'traditional' => 'traditional',
                $verdict === 'composer' || $verdict === 'traditional' => 'other_name',
                $verdict === 'other' => 'other_composer',
                default => 'no_composer',
            };
            $found[(string) $slug] = ['code' => $code, 'name' => $code === 'other_name' ? $byOther[0] : ($byTitle[0] ?? $byOther[0]), 'maker' => $maker, 'verified' => $song['verified']];
        }

        $matched = array_filter($found, static fn (array $f): bool => in_array($f['code'], self::MATCHED, true));
        $offered = array_filter($matched, static fn (array $f): bool => $f['verified']);

        if (count($offered) === 1) {
            $slug = (string) array_key_first($offered);

            return ['song' => $slug, 'reason' => self::reason($offered[$slug]['code'], [$slug], $offered[$slug]['name'], $offered[$slug]['maker'])];
        }

        if (count($offered) > 1) {
            return ['song' => null, 'reason' => self::reason('two_songs', array_keys($offered))];
        }

        // Why not, from the nearest: a song that would match once its score is checked, then a composer that isn't its.
        $other = array_filter($found, static fn (array $f): bool => $f['code'] === 'other_composer');

        return ['song' => null, 'reason' => match (true) {
            $matched !== [] => self::reason('not_checked', array_keys($matched)),
            $other !== [] => self::reason('other_composer', array_keys($other)),
            $found !== [] => self::reason('no_composer', array_keys($found)),
            default => self::reason('no_song', []),
        }];
    }

    /**
     * A piece's reason, as stored and shown.
     *
     * @param  array<int|string>  $songs
     * @return array{code: string, songs: list<string>, name: string|null, maker: string|null}
     */
    public static function reason(string $code, array $songs, ?string $name = null, ?string $maker = null): array
    {
        return ['code' => $code, 'songs' => array_values(array_map('strval', $songs)), 'name' => $name, 'maker' => $maker];
    }

    /**
     * A piece's reason in words, for the console and the log (Admin shows its code in its own words).
     *
     * @param  array<string, mixed>|null  $reason
     */
    public static function explain(?array $reason): string
    {
        if ($reason === null || ! in_array($reason['code'] ?? null, self::REASONS, true)) {
            return '';
        }

        $songs = array_map(static fn (string $slug): string => self::withPages()->firstWhere('slug', $slug)->title ?? $slug, array_filter((array) ($reason['songs'] ?? []), 'is_string'));

        // Another name matched with its composer, or traditional on both sides (no maker).
        $key = $reason['code'] === 'other_name' && ! is_string($reason['maker'] ?? null) ? 'other_name_traditional' : $reason['code'];

        return (string) __('outreach.concert.reasons.'.$key, ['song' => implode(', ', $songs), 'name' => (string) ($reason['name'] ?? ''), 'maker' => (string) ($reason['maker'] ?? '')]);
    }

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
     * A song's composer against the program's: one of its makers, traditional on both sides, none given, or another.
     * Conservative where a program could mean two things: "Williams, John" (John Williams, or two people?) is another
     * composer unless both readings are the song's ("Bach, J. S."), and an arranger named who isn't one of ours means
     * another arrangement than the one we sing ("Hassler, arr. Mendelssohn"; "Trad. arr. Walford Davies").
     *
     * @param  list<array{names: list<list<string>>, turned: list<string>|null, arranger: bool}>  $people
     * @param  array{makers: array<string, list<string>>, traditional: bool}  $song
     * @return array{0: 'composer'|'traditional'|'none'|'other', 1: string|null}
     */
    private static function composer(array $people, array $song): array
    {
        if ($people === []) {
            return ['none', null];
        }

        $found = null;
        $traditional = true;

        foreach ($people as $group) {
            // "Surname, Given": one person if that reading is the song's; two if neither reading is anyone of ours.
            $turned = $group['turned'] !== null ? self::makerOf($group['turned'], $song['makers']) : null;
            $split = array_map(static fn (array $person): ?string => self::makerOf($person, $song['makers']), $group['names']);

            if ($turned === null && $group['turned'] !== null && array_filter($split) !== []) {
                return ['other', null];
            }

            $named = $turned ?? (array_values(array_filter($split))[0] ?? null);
            $trad = $named === null && array_filter($group['names'], static fn (array $person): bool => array_intersect($person, self::TRADITIONAL) === []) === [];

            if ($group['arranger'] && $named === null) {
                return ['other', null];
            }

            $found ??= $named;
            $traditional = $traditional && $trad;
        }

        if ($found !== null) {
            return ['composer', $found];
        }

        // Traditional on both sides, and no one else named.
        return $song['traditional'] && $traditional ? ['traditional', null] : ['other', null];
    }

    /**
     * The song's maker a program's name is, or null.
     *
     * @param  list<string>  $person
     * @param  array<string, list<string>>  $makers
     */
    private static function makerOf(array $person, array $makers): ?string
    {
        foreach ($makers as $name => $words) {
            if (self::samePerson($person, $words)) {
                return (string) $name;
            }
        }

        return null;
    }

    /**
     * Whether a program's name is a maker's: its words a run of the maker's (initials aside), not the first name alone
     * ("Ralph"), and its initials those of the maker's other names, in order ("J. S. Bach" is Johann Sebastian, "C. P. E.
     * Bach" isn't; "P. C. Lutkin" and "Peter C. Lutkin" are Peter C. Lutkin).
     *
     * @param  list<string>  $person
     * @param  list<string>  $maker
     */
    private static function samePerson(array $person, array $maker): bool
    {
        $long = static fn (string $w): bool => strlen($w) > 1;
        $initials = array_values(array_filter($person, static fn (string $w): bool => ! $long($w)));
        $words = array_values(array_filter($person, $long));
        $names = array_values(array_filter($maker, $long));
        $n = count($words);

        if ($n === 0) {
            return false;
        }

        for ($i = 0; $i + $n <= count($names); $i++) {
            if (array_slice($names, $i, $n) !== $words || (count($names) > 1 && $i + $n === 1)) {
                continue;
            }

            // The maker's other names and initials, in order: each of the program's initials is one of theirs.
            $others = [...array_slice($names, 0, $i), ...array_slice($names, $i + $n)];
            $letters = array_map(static fn (string $w): string => $w[0], array_values(array_filter($maker, static fn (string $w): bool => ! $long($w) || in_array($w, $others, true))));
            $at = 0;

            foreach ($letters as $letter) {
                if ($at < count($initials) && $initials[$at] === $letter) {
                    $at++;
                }
            }

            if ($at === count($initials)) {
                return true;
            }
        }

        return false;
    }

    /**
     * The people a program names ("Mozart / Süssmayr", "Handel, arr. Prout", "Trad. arr. Rutter", "Bach, J. S."), each
     * as plain words, what they did left off: in groups between "/", "&", ";", "+" or "and", each group's names split at
     * its commas, with the "Surname, Given" reading of a two-part group (`turned`), and whether they're the arranger
     * (named after "arr.", "harmonized by" or "edited by").
     *
     * @return list<array{names: list<list<string>>, turned: list<string>|null, arranger: bool}>
     */
    private static function people(string $composers): array
    {
        $people = [];
        $chunks = preg_split('/\b(?:arr|arranged|harm|harmonized|harmonised|edited)\b\.?(?:\s+by\b)?/iu', $composers) ?: [];

        foreach ($chunks as $at => $chunk) {
            foreach (preg_split('/\s*(?:[\/&;+]|\band\b|\bund\b|\bet\b)\s*/iu', $chunk) ?: [] as $group) {
                $names = [];

                foreach (explode(',', $group) as $name) {
                    $plain = trim((string) preg_replace(self::ROLE, '', self::plain($name)));

                    if ($plain !== '') {
                        $names[] = explode(' ', $plain);
                    }
                }

                if ($names !== []) {
                    $people[] = ['names' => $names, 'turned' => count($names) === 2 ? [...$names[1], ...$names[0]] : null, 'arranger' => $at > 0];
                }
            }
        }

        return $people;
    }

    /**
     * What a title holds in brackets ("Ave verum corpus (Mozart)").
     *
     * @return list<string>
     */
    private static function brackets(string $title): array
    {
        preg_match_all('/\(([^)]*)\)/', $title, $found);

        return array_values(array_filter(array_map('trim', $found[1])));
    }

    /**
     * Every listed song with part pages, by slug (once a request): its title's and its other names' matchable forms
     * (each to the name as written), its makers who wrote the music, the arrangement or the edition we sing (as plain words, by
     * name), whether it's traditional (no maker wrote its music), and whether it can be offered (verified).
     *
     * @return array<string, array{titles: array<string, string>, others: array<string, string>, makers: array<string, list<string>>, traditional: bool, verified: bool}>
     */
    private static function catalogue(): array
    {
        return once(static function (): array {
            $forms = static function (array $names): array {
                $forms = [];

                foreach ($names as $name) {
                    foreach (self::names((string) $name) as $form) {
                        $forms[$form] ??= trim((string) $name);
                    }
                }

                return $forms;
            };
            $catalogue = [];

            foreach (self::withPages() as $template) {
                $data = (array) $template->currentVersion?->data;
                $story = SongStories::read((string) $template->slug) ?? [];
                $facts = is_array($story['facts'] ?? null) ? $story['facts'] : [];
                $known = is_string($facts['alsoKnownAs'] ?? null) ? $facts['alsoKnownAs'] : '';
                $split = $known === '' ? [] : (array) (preg_match('/[;|]/', $known) === 1 ? preg_split('/\s*[;|]\s*/', $known) : explode(',', $known));
                $aliases = array_filter((array) ($data['aliases'] ?? []), 'is_string');
                $titles = $forms([(string) $template->title]);
                $makers = [];
                $music = false;

                foreach (array_filter((array) ($data['makers'] ?? []), 'is_array') as $maker) {
                    $role = $maker['role'] ?? null;
                    $music = $music || $role === 'music';
                    $plain = is_string($maker['name'] ?? null) ? self::plain($maker['name']) : '';

                    if (in_array($role, ['music', 'arrangement', 'edition'], true) && $plain !== '') {
                        $makers[(string) $maker['name']] = explode(' ', $plain);
                    }
                }

                $catalogue[(string) $template->slug] = ['titles' => $titles, 'others' => array_diff_key($forms([...$aliases, ...$split]), $titles), 'makers' => $makers, 'traditional' => ! $music, 'verified' => self::verified($template)];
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
        $plain = static fn (string $text): string => (string) preg_replace('/^(the|a|an) /', '', self::plain($text));

        return array_values(array_unique(array_filter([$plain($title), $plain((string) preg_replace('/\([^)]*\)/', ' ', $title))])));
    }

    /** Lower case, no accents, letters and digits only, single spaces. */
    private static function plain(string $text): string
    {
        $text = Str::lower(Str::ascii($text));
        $text = (string) preg_replace('/[^a-z0-9 ]+/', ' ', $text);

        return trim((string) preg_replace('/\s+/', ' ', $text));
    }

    /**
     * The send window from the concert's day, where the dates aren't set by hand.
     */
    public static function window(OutreachTarget $target, ?string $before = null): void
    {
        // The concert moved: dates that were its old window (not set by hand) follow it.
        if ($before !== null && $before !== $target->concert_on?->toDateString()) {
            $old = Carbon::parse($before);

            if ($target->send_not_before?->toDateString() === $old->copy()->subWeeks(self::EARLIEST_WEEKS)->toDateString()) {
                $target->send_not_before = null;
            }

            if ($target->send_by?->toDateString() === $old->copy()->subWeeks(self::LATEST_WEEKS)->toDateString()) {
                $target->send_by = null;
            }
        }

        if ($target->concert_on === null) {
            return;
        }

        $day = Carbon::parse($target->concert_on->toDateString());
        $target->send_not_before ??= $day->copy()->subWeeks(self::EARLIEST_WEEKS);
        $target->send_by ??= $day->copy()->subWeeks(self::LATEST_WEEKS);
    }

    /**
     * Whether today (the report's day) is 6 to 3 weeks before the concert: the only days its email goes automatically,
     * whatever its dates say.
     */
    public static function inWindow(OutreachTarget $target, string $today): bool
    {
        if ($target->concert_on === null) {
            return false;
        }

        $day = Carbon::parse($target->concert_on->toDateString());

        return $today >= $day->copy()->subWeeks(self::EARLIEST_WEEKS)->toDateString() && $today <= $day->copy()->subWeeks(self::LATEST_WEEKS)->toDateString();
    }

    /**
     * Whether every song a concert's draft names can still be offered (its pages, its checked score): a draft made
     * earlier may link one that has lost its check since, and then it waits for a person.
     */
    public static function stillOffered(OutreachTarget $target): bool
    {
        $songs = array_filter(array_map(static fn (array $p): mixed => $p['song'] ?? null, array_filter((array) $target->concert_pieces, 'is_array')), 'is_string');

        return $songs !== [] && array_filter($songs, static fn (string $slug): bool => self::song($slug) === null) === [];
    }

    /**
     * A piece as research entered it, matched: the song named by hand (checked by rule()) or the one match() finds, with
     * its reason.
     *
     * @param  array<string, mixed>  $piece
     * @return array{title: string, composer: string|null, source: string, song: string|null, reason: array{code: string, songs: list<string>, name: string|null, maker: string|null}}
     */
    public static function piece(array $piece): array
    {
        $title = trim((string) ($piece['title'] ?? ''));
        $composer = is_string($piece['composer'] ?? null) && trim($piece['composer']) !== '' ? trim($piece['composer']) : null;
        $hand = is_string($piece['song'] ?? null) && $piece['song'] !== '' ? $piece['song'] : null;
        $matched = $hand !== null ? ['song' => $hand, 'reason' => self::reason('by_hand', [$hand])] : self::match($title, $composer);

        return ['title' => $title, 'composer' => $composer, 'source' => trim((string) ($piece['source'] ?? '')), ...$matched];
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
            $reason = is_array($piece['reason'] ?? null) ? $piece['reason'] : null;
            $shown = ['title' => (string) ($piece['title'] ?? $template->title ?? $song ?? ''), 'composer' => is_string($piece['composer'] ?? null) ? $piece['composer'] : null, 'source' => (string) ($piece['source'] ?? ''), 'song' => $song,
                'reason' => $reason !== null ? self::reason((string) ($reason['code'] ?? ''), array_filter((array) ($reason['songs'] ?? []), 'is_string'), is_string($reason['name'] ?? null) ? $reason['name'] : null, is_string($reason['maker'] ?? null) ? $reason['maker'] : null) : null];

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

        return self::words($target->name, array_map(static fn (array $p): string => (string) $p['title'], $pieces), array_map(static fn (array $p): string => (string) $p['url'], $pieces), self::season($concert['date'], $target->country));
    }

    /**
     * The repertoire email from its parts: the organization, the pieces as the program names them, their song pages and
     * the concert's season. A program's title is research's text: the subject on one line, as every angle's
     * (SendOutreach::opening).
     *
     * @param  non-empty-list<string>  $titles
     * @param  non-empty-list<string>  $links
     * @return array{0: string, 1: string}
     */
    public static function words(string $org, array $titles, array $links, string $season): array
    {
        $and = ' '.__('outreach.concert.and').' ';
        $join = static fn (array $list): string => count($list) > 1 ? implode(', ', array_slice($list, 0, -1)).$and.end($list) : (string) $list[0];
        $words = ['org' => $org, 'pieces' => $join($titles), 'link' => $join($links), 'when' => __('outreach.concert.when.'.$season)];

        return [CloudflareTransport::oneLine((string) __('outreach.angles.repertoire.subject', $words)), trim((string) __('outreach.angles.repertoire.body', $words))];
    }
}
