<?php

declare(strict_types=1);

namespace App\Actions\Growth;

use App\Models\Take;
use App\Models\Template;
use App\Support\Site\FlyPitch;
use App\Support\Stats\Counts;
use App\Support\Stats\FairCompare;
use App\Support\Stats\GrowthStart;
use App\Support\Stats\ReportDay;
use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

/**
 * Admin > Flights (admin.growth.flights; Hillel, 2026-12-24: "add a flight tab to admin > numbers so i can review how
 * we're doing with the game"): Fly the Song over today, 7 days or 4 weeks, from its anonymous daily counts. Flights and
 * taps, never people. Nothing before the game opened to everyone is read, since those were staff's own test plays; a
 * comparison starts at a count's first whole day; and a count nothing has reached yet is null, never 0.
 */
final class FlightGrowth
{
    public const PERIODS = ['today', '7d', '28d'];

    /** The day the game opened to everyone, part way through (config counts.breaks). */
    public const OPENED = '2026-12-23';

    /** The headline numbers and the kinds each sums. */
    private const METRICS = [
        'flights' => ['kite_start'],
        'flown' => ['kite_end'],
        'flightShares' => ['flight_link', 'flight_video'],
        'flightSignUps' => ['flight_sign_up'],
    ];

    /** The game's own counts, beside its cards' and its doors' (kinds()). */
    private const KINDS = [
        'flight_open', 'flight_mic', 'kite_start', 'kite_end', 'kite_share', 'flight_link', 'flight_video', 'flight_watched', 'flight_sign_up',
        'flight_second', 'flight_again', 'flight_with', 'flight_own',
        'home_fly_shown', 'home_fly_tap', 'sheet_fly_tap', 'part_fly_end_shown', 'part_fly_end_tap', 'flight_video_free_used',
    ];

    /** What Plus is offered for in the game. */
    private const PLUS = ['video_flight', 'flight_friends', 'flight_voice'];

    private const SONGS_SHOWN = 10;

    /** Built once a minute at most, however often it's opened. */
    private const KEPT_SECONDS = 60;

    /** @var array<string, array<string, int>> [day][kind] => count */
    private array $days = [];

    /** @var array<string, array<string, int>> [kind][UTC hour] => count */
    private array $hours = [];

    /** @var array<string, string> family() => the first day any of it was counted since the game opened */
    private array $firsts = [];

    public function __construct(private readonly GrowthStart $start) {}

    /**
     * @return array<string, mixed>
     */
    public function build(string $period): array
    {
        $period = in_array($period, self::PERIODS, true) ? $period : '7d';

        return Cache::remember('growth:flights:'.$period.':'.ReportDay::zone().':'.ReportDay::today().':'.($this->start->day() ?? 'all'), self::KEPT_SECONDS, fn (): array => $this->read($period));
    }

    /**
     * Every kind it reads by name (its songs' fly_s:* and fly_d:* besides).
     *
     * @return list<string>
     */
    public static function kinds(): array
    {
        $doors = array_map('strval', array_values((array) config('counts.lists.flight_doors')));
        $kinds = self::KINDS;

        foreach (['flight_from' => $doors, 'flight_flew' => $doors, 'fly_pitch_shown' => FlyPitch::FAMILIES, 'fly_pitch_tap' => FlyPitch::FAMILIES, 'plus_sheet_shown' => self::PLUS, 'plus_sheet_tap' => self::PLUS, 'plus_bought' => self::PLUS] as $prefix => $ids) {
            foreach ($ids as $id) {
                $kinds[] = $prefix.':'.$id;
            }
        }

        return $kinds;
    }

    /**
     * @return array<string, mixed>
     */
    private function read(string $period): array
    {
        $now = CarbonImmutable::now()->setTimezone(ReportDay::zone());
        $windows = FairCompare::windows($period, $now, ReportDay::zone());
        // Today is set against the same weekday last week (Hillel, 2026-11-28: "it's a better comparison").
        $current = $windows['current'];
        $before = $period === 'today' ? $windows['usual'][0] : $windows['previous'];
        $this->load($current, $before, $now);

        return [
            'period' => $windows['period'],
            'previous' => ['from' => $before['from'], 'to' => $before['to']],
            'timezone' => ReportDay::zone(),
            'floor' => (int) config('counts.dropoffs.floor', 30),
            'opened' => $this->start->clip(self::OPENED),
            'metrics' => array_map(fn (string $key): array => $this->metric($key, $current, $before, $now), array_keys(self::METRICS)),
            'chart' => $this->chart($period, $current, $before, $now),
            'counts' => $this->counts($current),
            'songs' => $this->songs($current),
            'kept' => $this->kept($current),
        ];
    }

    /**
     * The days, each kind's first day, and the hours of the days read by the hour: three reads, each on (kind, day) or (kind, hour).
     *
     * @param  array<string, mixed>  $current
     * @param  array<string, mixed>  $before
     */
    private function load(array $current, array $before, CarbonImmutable $now): void
    {
        [$this->days, $this->hours, $this->firsts] = [[], [], []];
        $kinds = self::kinds();

        foreach ($this->start->counts()->whereIn('kind', $kinds)->where('day', '>=', max(self::OPENED, (string) $before['from']))
            ->selectRaw('day, kind, sum(count) as n')->groupBy('day', 'kind')->get() as $row) {
            $this->days[substr((string) $row->day, 0, 10)][(string) $row->kind] = (int) $row->n;
        }

        foreach ($this->start->counts()->whereIn('kind', $kinds)->where('day', '>=', self::OPENED)->selectRaw('kind, min(day) as first')->groupBy('kind')->get() as $row) {
            $family = self::family((string) $row->kind);
            $this->firsts[$family] = min($this->firsts[$family] ?? '9999', substr((string) $row->first, 0, 10));
        }

        // The earlier window's cut day, and today for its chart by the hour.
        $cuts = array_map(static fn (string $day): array => array_map(static fn (CarbonImmutable $at): string => $at->format('Y-m-d H:i:s'), self::bounds($day)), array_values(array_unique([(string) $before['partial'], $now->toDateString()])));

        foreach ($this->start->hours()->whereIn('kind', array_merge(...array_values(self::METRICS)))
            ->where(static function (Builder $query) use ($cuts): void {
                foreach ($cuts as [$from, $to]) {
                    $query->orWhere(static fn (Builder $day): Builder => $day->where('hour', '>=', $from)->where('hour', '<', $to));
                }
            })->selectRaw('hour, kind, sum(count) as n')->groupBy('hour', 'kind')->get() as $row) {
            $this->hours[(string) $row->kind][substr((string) $row->hour, 0, 19)] = (int) $row->n;
        }
    }

    /** Counts that began as one: where one of them has counted, nothing in another is a 0. */
    private static function family(string $kind): string
    {
        $of = Str::after($kind, ':');

        return match (true) {
            $kind === 'flight_second', Str::startsWith($kind, ['flight_from:', 'flight_flew:']) => 'doors',
            Str::startsWith($kind, 'fly_pitch_') => 'pitch:'.$of,
            Str::startsWith($kind, 'plus_') => 'plus:'.$of,
            Str::startsWith($kind, 'home_fly_') => 'home',
            Str::startsWith($kind, 'part_fly_end_') => 'end',
            default => $kind,
        };
    }

    /**
     * The first day a kind was counted for everyone: the day config counts.breaks gives it from the opening on, else the
     * first day it (or its family) has a count, whichever is earlier; null when neither says it was counted at all.
     */
    private function since(string $kind): ?string
    {
        $first = $this->firsts[self::family($kind)] ?? null;

        foreach ((array) config('counts.breaks') as $date => $entry) {
            if ((string) $date < self::OPENED || (string) $date > ReportDay::today()) {
                continue;
            }

            foreach (array_is_list((array) $entry) ? (array) $entry : [$entry] as $break) {
                $kinds = ((array) $break)['kinds'] ?? [];

                if (is_array($kinds) && Str::is(array_map('strval', $kinds), $kind)) {
                    return min($first ?? '9999', $this->start->clip((string) $date));
                }
            }
        }

        return $first;
    }

    /**
     * The first whole day every one of these is counted: the day after the latest of their first days.
     *
     * @param  list<string>  $kinds
     */
    private function wholeFrom(array $kinds): ?string
    {
        $since = array_map(fn (string $kind): ?string => $this->since($kind), $kinds);

        return in_array(null, $since, true) || $since === [] ? null : CarbonImmutable::parse(max($since))->addDay()->toDateString();
    }

    /**
     * One headline number and its comparison, as Growth's cards take them.
     *
     * @param  array<string, mixed>  $current
     * @param  array<string, mixed>  $before
     * @return array<string, mixed>
     */
    private function metric(string $key, array $current, array $before, CarbonImmutable $now): array
    {
        $kinds = self::METRICS[$key];
        $n = array_sum(array_map(fn (string $day): int => $this->total($kinds, $day), self::dates($current)));
        $since = array_values(array_filter(array_map(fn (string $kind): ?string => $this->since($kind), $kinds)));
        $whole = $this->wholeFrom($kinds);
        $row = ['key' => $key, 'now' => $n, 'since' => $since === [] ? null : min($since), 'usual' => null, 'rate' => null];

        if ($whole === null || (string) $before['from'] < $whole) {
            // The first day this window's earlier one is all whole days.
            $from = $whole === null ? null : $now->startOfDay()->addDays((int) CarbonImmutable::parse((string) $before['from'])->diffInDays(CarbonImmutable::parse($whole)))->toDateString();

            return [...$row, 'previous' => ['expected' => null, 'estimated' => false, 'verdict' => 'noHistory', 'change' => null, 'comparesFrom' => $from]];
        }

        $day = (string) $before['partial'];
        $full = array_sum(array_map(fn (string $d): int => $d === $day ? 0 : $this->total($kinds, $d), self::dates($before)));
        $part = FairCompare::partial($this->total($kinds, $day), $this->hoursOf($kinds, $day), FairCompare::cutMoment($day, $now->format('H:i'), ReportDay::zone()), true, ($now->hour * 60 + $now->minute) / 1440);
        $expected = $full + $part['value'];
        $judged = FairCompare::judge($n, $expected, 1.0, $part['estimated']);

        return [...$row, 'previous' => ['expected' => round($expected, 1), 'estimated' => $part['estimated'], 'verdict' => $judged['verdict'], 'change' => $judged['change'], 'comparesFrom' => null]];
    }

    /**
     * Flights by the hour today, or by the day, each beside the same place before. A slot is null when it hasn't come yet
     * or wasn't counted for a whole day, and so is the earlier total unless all of it was.
     *
     * @param  array<string, mixed>  $current
     * @param  array<string, mixed>  $before
     * @return array<string, mixed>
     */
    private function chart(string $period, array $current, array $before, CarbonImmutable $now): array
    {
        $kinds = self::METRICS['flights'];
        $whole = $this->wholeFrom($kinds);
        $known = $whole !== null && (string) $before['from'] >= $whole;
        $minutes = $now->hour * 60 + $now->minute;
        $today = $now->toDateString();

        if ($period === 'today') {
            $slots = array_map(static fn (int $h): string => sprintf('%02d:00', $h), range(0, 23));
            $line = $this->byHour($kinds, $today);
            $earlier = $this->byHour($kinds, (string) $before['partial']);

            return [
                'kind' => 'hours', 'slots' => $slots, 'now' => ['slot' => $now->hour, 'fraction' => round($now->minute / 60, 2)],
                'metrics' => ['flights' => [
                    'now' => array_map(static fn (int $h): ?int => $h <= $now->hour ? $line[$h] : null, range(0, 23)),
                    'previous' => $known ? $earlier : array_fill(0, 24, null),
                    'previousTotal' => $known ? array_sum($earlier) : null,
                ]],
            ];
        }

        $opened = $this->start->clip(self::OPENED);
        $earlier = array_map(fn (string $d): ?int => $whole !== null && $d >= $whole ? $this->total($kinds, $d) : null, self::dates($before));

        return [
            'kind' => 'days', 'slots' => self::dates($current), 'now' => ['slot' => count(self::dates($current)) - 1, 'fraction' => round($minutes / 1440, 3)],
            'metrics' => ['flights' => [
                'now' => array_map(fn (string $d): ?int => $d >= $opened ? $this->total($kinds, $d) : null, self::dates($current)),
                'previous' => $earlier,
                'previousTotal' => $known ? array_sum($earlier) : null,
            ]],
        ];
    }

    /**
     * Each kind's total over the period and the day it began: null for one nothing has reached yet.
     *
     * @param  array<string, mixed>  $current
     * @return list<array{kind: string, n: int|null, since: string|null}>
     */
    private function counts(array $current): array
    {
        $out = [];

        foreach (self::kinds() as $kind) {
            $since = $this->since($kind);
            $out[] = ['kind' => $kind, 'n' => $since === null ? null : array_sum(array_map(fn (string $day): int => $this->total([$kind], $day), self::dates($current))), 'since' => $since];
        }

        return $out;
    }

    /**
     * Our library's songs, the most flown first, the rest as one row. A song somebody brought is only in the flights' total.
     *
     * @param  array<string, mixed>  $current
     * @return array{top: list<array{song: string, title: string|null, started: int, finished: int}>, rest: array{songs: int, started: int, finished: int}}
     */
    private function songs(array $current): array
    {
        $songs = [];

        foreach ($this->start->counts()->where(static fn (Builder $query): Builder => $query->where('kind', 'like', 'fly\_s:%')->orWhere('kind', 'like', 'fly\_d:%'))
            ->whereBetween('day', [max(self::OPENED, (string) $current['from']), (string) $current['to']])
            ->selectRaw('kind, sum(count) as n')->groupBy('kind')->get() as $row) {
            [$kind, $song] = explode(':', (string) $row->kind, 2);
            $songs[$song] ??= ['song' => $song, 'started' => 0, 'finished' => 0];
            $songs[$song][$kind === 'fly_s' ? 'started' : 'finished'] = (int) $row->n;
        }

        usort($songs, static fn (array $a, array $b): int => [$b['started'], $b['finished'], $a['song']] <=> [$a['started'], $a['finished'], $b['song']]);
        $rest = array_slice($songs, self::SONGS_SHOWN);
        $top = array_slice($songs, 0, self::SONGS_SHOWN);
        // Its title as the songs page has it; null for a song no longer in the library.
        $titles = Template::query()->whereIn('slug', array_column($top, 'song'))->pluck('title', 'slug');

        return [
            'top' => array_map(static fn (array $song): array => ['song' => $song['song'], 'title' => $titles[$song['song']] ?? null, 'started' => $song['started'], 'finished' => $song['finished']], $top),
            'rest' => ['songs' => count($rest), 'started' => array_sum(array_column($rest, 'started')), 'finished' => array_sum(array_column($rest, 'finished'))],
        ];
    }

    /**
     * Flights kept on an account in the period: a total from our own records, an admin's left out.
     *
     * @param  array<string, mixed>  $current
     */
    private function kept(array $current): int
    {
        $from = ReportDay::start($this->start->clip(max(self::OPENED, (string) $current['from'])));

        return Take::query()->where('created_at', '>=', $from)->where('source', 'flight')->where('status', Take::READY)->whereNotIn('user_id', Counts::admins())->count();
    }

    /**
     * @param  list<string>  $kinds
     */
    private function total(array $kinds, string $day): int
    {
        return array_sum(array_map(fn (string $kind): int => $this->days[$day][$kind] ?? 0, $kinds));
    }

    /**
     * A day's hours (UTC), these kinds together.
     *
     * @param  list<string>  $kinds
     * @return array<string, int>
     */
    private function hoursOf(array $kinds, string $day): array
    {
        [$from, $to] = array_map(static fn (CarbonImmutable $at): string => $at->format('Y-m-d H:i:s'), self::bounds($day));
        $hours = [];

        foreach ($kinds as $kind) {
            foreach ($this->hours[$kind] ?? [] as $hour => $n) {
                if ($hour >= $from && $hour < $to) {
                    $hours[$hour] = ($hours[$hour] ?? 0) + $n;
                }
            }
        }

        return $hours;
    }

    /**
     * A day's count in each of its 24 local hours.
     *
     * @param  list<string>  $kinds
     * @return list<int>
     */
    private function byHour(array $kinds, string $day): array
    {
        $slots = array_fill(0, 24, 0);

        foreach ($this->hoursOf($kinds, $day) as $hour => $n) {
            $slots[(int) CarbonImmutable::parse($hour, 'UTC')->setTimezone(ReportDay::zone())->format('G')] += $n;
        }

        return array_values($slots);
    }

    /**
     * A report day's start and end, as UTC moments.
     *
     * @return array{0: CarbonImmutable, 1: CarbonImmutable}
     */
    private static function bounds(string $day): array
    {
        $start = CarbonImmutable::parse($day, ReportDay::zone())->startOfDay();

        return [$start->utc(), $start->addDay()->utc()];
    }

    /**
     * A window's days, first to last.
     *
     * @param  array<string, mixed>  $window
     * @return list<string>
     */
    private static function dates(array $window): array
    {
        $dates = [];

        for ($d = CarbonImmutable::parse((string) $window['from']); $d->toDateString() <= (string) $window['to']; $d = $d->addDay()) {
            $dates[] = $d->toDateString();
        }

        return $dates;
    }
}
