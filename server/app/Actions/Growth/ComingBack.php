<?php

declare(strict_types=1);

namespace App\Actions\Growth;

use App\Actions\Counts\Funnel;
use App\Support\Stats\GrowthStart;
use App\Support\Stats\ReportDay;
use App\Support\Stats\ReturnTails;
use Illuminate\Support\Carbon;

/**
 * Coming back (Hillel, 2026-11-30: "how often/many are people coming back"), from the anonymous daily counts only:
 * each first week's new devices and how many were back on exactly day 1, 7, 14 and 30 after (back_dN, as the app counts
 * them, against the arrivals of the day they follow; docs/retention-plan.md section 8), and on any of days 1 to 6
 * (back_w1, against the day before's, as admin.growth.firstWeek reads it); and each day's returning devices, the day's
 * app_day less its arrivals, beside sang_back once the app sends it. A device isn't a person; nothing links one day to
 * another. A rate shows only when its arrivals reach the floor admin.growth.firstWeek uses.
 */
/**
 * @phpstan-type Back array{n: int, of: int, rate: float|null}
 * @phpstan-type More array{form: array<string, array<string, Back>>, site: array{d1: Back, d7: Back}, song: Back, calendar: array<string, array{shown: int, added: int}>, at: array{morning: int, evening: int}, welcome: int, fromCalendar: int, via: array{calendar: int, welcome: int}}
 */
final class ComingBack
{
    /** Each return's kind and the days after its arrival it follows. */
    public const BACK = ['d1' => ['back_d1', 1], 'w1' => ['back_w1', 1], 'd7' => ['back_d7', 7], 'd14' => ['back_d14', 14], 'd30' => ['back_d30', 30]];

    public const WEEKS = 10;

    /** The digest's Coming back reads this many days to its day (the coming back plan: one day is too few to read). */
    public const SUM_DAYS = 7;

    public const DAYS = 56;

    /** The two forms arrivals and returns carry (decision 5 of docs/coming-back-plan.md). */
    public const FORMS = ['phone', 'desktop'];

    /** The extra kinds day() reads for more(). */
    private const MORE = ['site_first', 'site_back_d1', 'site_back_d7', 'cal_tomorrow_shown:l1', 'cal_tomorrow_shown:wall', 'cal_tomorrow_tap:l1',
        'cal_tomorrow_tap:wall', 'cal_at:morning', 'cal_at:evening', 'welcome_sent:google', 'welcome_sent:apple', 'back_via:calendar', 'back_via:welcome'];

    /** The arrival days byStep reads. */
    public const STEP_DAYS = 28;

    /** @var array<string, array<string, int>> kind, then day, then its total */
    private array $byDay = [];

    /**
     * admin.growth.comingBack.
     *
     * @return array{timezone: string, to: string, floor: int, sangBackLive: bool, cohorts: list<array<string, mixed>>, daily: list<array{day: string, returning: int, sangBack: int, soFar: bool}>}
     */
    public function build(): array
    {
        $last = ReportDay::now()->startOfDay()->subDay();
        $monday = $last->copy()->startOfWeek(Carbon::MONDAY);
        // To today: the chart ends on today so far (docs/design-rules.md); the cohorts stop at yesterday.
        $this->load(min($monday->copy()->subWeeks(self::WEEKS - 1), $last->copy()->subDays(self::DAYS - 1)), $last->copy()->addDay());
        $cohorts = [];

        for ($w = 0; $w < self::WEEKS; $w++) {
            $start = $monday->copy()->subWeeks($w);
            $end = $start->copy()->addDays(6);
            $row = ['week' => $start->toDateString(), 'newDevices' => $this->sum(Funnel::ARRIVALS, $start, min($end, $last))];

            foreach (self::BACK as $key => [$kind, $after]) {
                // Shown once the whole week's window has passed, never a falsely low count from days still to come.
                $row[$key] = $end->copy()->addDays($kind === 'back_w1' ? 6 : $after)->gt($last) ? null
                    : $this->cell($this->sum([$kind], $start->copy()->addDays($after), $end->copy()->addDays($after)), $this->sum(Funnel::ARRIVALS, $start, $end));
            }

            $cohorts[] = $row;
        }

        $daily = [];

        for ($d = self::DAYS - 1; $d >= -1; $d--) {
            $day = $last->copy()->subDays($d);
            $daily[] = ['day' => $day->toDateString(), 'returning' => $this->returning($day), 'sangBack' => $this->sum(['sang_back'], $day, $day), 'soFar' => $d === -1];
        }

        return [
            'timezone' => ReportDay::zone(),
            'to' => $last->toDateString(),
            'floor' => self::floor(),
            'sangBackLive' => array_sum(array_column($daily, 'sangBack')) > 0,
            'cohorts' => $cohorts,
            'daily' => $daily,
            'byStep' => $this->byStep($last),
        ];
    }

    /**
     * The digest's Coming back over the 7 days to one day (docs/coming-back-plan.md, "How we'd read it"): its returning
     * devices (or singers, once sang_back has data), summed, and the day 1, 7 and 14 returns whose windows closed in those
     * days, each against the arrivals of the days they follow. `$sang` chooses singers or devices (default: singers once
     * sang_back has data in the 7 days).
     *
     * @return array{returning: int, sang: bool, back: array<string, array{n: int, of: int, rate: float|null}>, more: More}
     */
    public function day(string $day, ?bool $sang = null): array
    {
        $on = Carbon::parse($day)->startOfDay();
        $from = $on->copy()->subDays(self::SUM_DAYS - 1);
        $this->load($from->copy()->subDays(14), $on);
        // Singers once sang_back has data, else devices; a comparison passes the same choice for both weeks.
        $sang ??= $this->sum(['sang_back'], $from, $on) > 0;
        $back = [];

        foreach (['d1', 'd7', 'd14'] as $key) {
            [$kind, $after] = self::BACK[$key];
            $of = $this->sum(Funnel::ARRIVALS, $from->copy()->subDays($after), $on->copy()->subDays($after));
            $back[$key] = ['of' => $of, ...$this->cell($this->sum([$kind], $from, $on), $of)];
        }

        $returning = 0;

        for ($d = $from->copy(); $d->lte($on); $d->addDay()) {
            $returning += $sang ? $this->sum(['sang_back'], $d, $d) : $this->returning($d);
        }

        return ['returning' => $returning, 'sang' => $sang, 'back' => $back, 'more' => $this->more($from, $on)];
    }

    /**
     * What came on 1 December, over the same 7 days (ai-voice, 2026-12-01): day 1 and 7 returns by phone or desktop, each
     * against its own form's arrivals; the site's own returns against its first visits; the week song's pickers back on
     * day 7; the way back's use (tomorrow in the calendar shown and added, by lesson 1's end and the course wall, and the
     * time chosen; the welcome emails sent; arrivals from a calendar entry). Each return's `of` is the arrivals of the days
     * it follows, as `back`'s.
     *
     * @return More
     */
    private function more(Carbon $from, Carbon $on): array
    {
        $form = [];

        foreach (['d1' => 1, 'd7' => 7] as $key => $days) {
            foreach (self::FORMS as $f) {
                $form[$key][$f] = $this->backOf("back_{$key}:{$f}", array_values(array_map(static fn (string $k): string => "{$k}:{$f}", Funnel::ARRIVALS)), $days, $from, $on);
            }
        }

        // The week song's pickers: an arrival day X picked on X+k (k 1 to 6) and is back on X+7.
        $picked = 0;

        foreach (ReturnTails::SONG_DAYS as $k) {
            $picked += $this->sum(['week_song_pick:d'.$k], $from->copy()->subDays(7 - $k), $on->copy()->subDays(7 - $k));
        }

        $cal = [];

        foreach (['l1', 'wall'] as $place) {
            $cal[$place] = ['shown' => $this->sum(['cal_tomorrow_shown:'.$place], $from, $on), 'added' => $this->sum(['cal_tomorrow_tap:'.$place], $from, $on)];
        }

        return [
            'form' => $form,
            'site' => ['d1' => $this->backOf('site_back_d1', ['site_first'], 1, $from, $on), 'd7' => $this->backOf('site_back_d7', ['site_first'], 7, $from, $on)],
            'song' => ['of' => $picked, ...$this->cell($this->sum(['back_d7:song.app', 'back_d7:song.browser'], $from, $on), $picked)],
            'calendar' => $cal,
            'at' => ['morning' => $this->sum(['cal_at:morning'], $from, $on), 'evening' => $this->sum(['cal_at:evening'], $from, $on)],
            'welcome' => $this->sum(['welcome_sent:google', 'welcome_sent:apple'], $from, $on),
            // Returns opened from a calendar entry or the welcome email (back_via, on the return's first open of the day).
            'via' => ['calendar' => $this->sum(['back_via:calendar'], $from, $on), 'welcome' => $this->sum(['back_via:welcome'], $from, $on)],
            // A calendar entry's link opened on a new device: its arrival keeps the source. A return on the same device
            // keeps none (sources ride on firsts only), so this is arrivals, never returns.
            'fromCalendar' => (int) app(GrowthStart::class)->counts()->whereBetween('day', [$from->toDateString(), $on->toDateString()])
                ->whereIn('kind', Funnel::ARRIVALS)->where('source', 'back-calendar')->sum('count'),
        ];
    }

    /** The first day sang_back has a count (Y-m-d), or null: when "Returning singers" begins. */
    public static function sangSince(): ?string
    {
        $day = app(GrowthStart::class)->counts()->where('kind', 'sang_back')->min('day');

        return $day === null ? null : substr((string) $day, 0, 10);
    }

    /**
     * What day one held (docs/retention-batch-2026-11-30.md item 1): for each tailed return, over the last STEP_DAYS
     * arrival days whose window has passed, each day-one step's devices and how many came back, by how they opened it.
     * A step's devices are f_step:X less the next step's (none: the arrivals less f_step:note).
     *
     * @return array<string, array{from: string, to: string, steps: list<array{step: string, newDevices: int, n: int, app: int, browser: int, rate: float|null}>}>
     */
    private function byStep(Carbon $last): array
    {
        $out = [];

        foreach (ReturnTails::BACK as $kind => $after) {
            $end = $last->copy()->subDays($kind === 'back_w1' ? 6 : $after);
            $start = $end->copy()->subDays(self::STEP_DAYS - 1);
            $reached = fn (string $step): int => $step === 'none' ? $this->sum(Funnel::ARRIVALS, $start, $end) : $this->sum(['f_step:'.$step], $start, $end);
            $steps = [];

            foreach (ReturnTails::STEPS as $i => $step) {
                $next = ReturnTails::STEPS[$i + 1] ?? null;
                $of = max(0, $reached($step) - ($next === null ? 0 : $reached($next)));
                $app = $this->sum(["{$kind}:{$step}.app"], $start->copy()->addDays($after), $end->copy()->addDays($after));
                $browser = $this->sum(["{$kind}:{$step}.browser"], $start->copy()->addDays($after), $end->copy()->addDays($after));
                $steps[] = ['step' => $step, 'newDevices' => $of, 'n' => $app + $browser, 'app' => $app, 'browser' => $browser, ...array_intersect_key($this->cell($app + $browser, $of), ['rate' => true])];
            }

            if (isset(ReturnTails::SONG_BACK[$kind])) {
                $steps[] = $this->song($kind, $after, $start, $end);
            }

            $out[substr($kind, 5)] = ['from' => $start->toDateString(), 'to' => $end->toDateString(), 'steps' => $steps];
        }

        return $out;
    }

    /**
     * The week song's row (retention item 4), for day 7 and 14 only: the window's arrivals that picked a song (week_song_pick:d<k>
     * read k days after each arrival day) and how many of them came back. It overlaps the step rows: a picker also has a step.
     *
     * @return array{step: string, newDevices: int, n: int, app: int, browser: int, rate: float|null}
     */
    private function song(string $kind, int $after, Carbon $start, Carbon $end): array
    {
        $of = 0;

        foreach (ReturnTails::SONG_DAYS as $k) {
            $of += $this->sum(['week_song_pick:d'.$k], $start->copy()->addDays($k), $end->copy()->addDays($k));
        }

        $app = $this->sum(["{$kind}:song.app"], $start->copy()->addDays($after), $end->copy()->addDays($after));
        $browser = $this->sum(["{$kind}:song.browser"], $start->copy()->addDays($after), $end->copy()->addDays($after));

        return ['step' => 'song', 'newDevices' => $of, 'n' => $app + $browser, 'app' => $app, 'browser' => $browser, 'rate' => $this->cell($app + $browser, $of)['rate']];
    }

    /**
     * A return `$kind` over the days, against the arrivals (`$of`) of the days `$days` before them.
     *
     * @param  list<string>  $of
     * @return Back
     */
    private function backOf(string $kind, array $of, int $days, Carbon $from, Carbon $on): array
    {
        $arrived = $this->sum($of, $from->copy()->subDays($days), $on->copy()->subDays($days));

        return ['of' => $arrived, ...$this->cell($this->sum([$kind], $from, $on), $arrived)];
    }

    /**
     * The phone and desktop kinds more() reads: the arrivals and the day 1 and 7 returns.
     *
     * @return list<string>
     */
    private static function formKinds(): array
    {
        $out = [];

        foreach (self::FORMS as $f) {
            foreach ([...Funnel::ARRIVALS, 'back_d1', 'back_d7'] as $kind) {
                $out[] = "{$kind}:{$f}";
            }
        }

        return $out;
    }

    public static function floor(): int
    {
        return (int) config('counts.dropoffs.floor', 30);
    }

    /**
     * @return array{n: int, rate: float|null}
     */
    private function cell(int $n, int $of): array
    {
        // The rate follows the cohort's size alone (the UX review, 2026-11-30): its count shows anyway, so a small count
        // in a big enough week still has its rate, and Admin and the digest agree.
        return ['n' => $n, 'rate' => $of >= self::floor() && $of > 0 ? round($n / $of, 3) : null];
    }

    /** A day's devices that opened the app having first come on an earlier day. */
    private function returning(Carbon $day): int
    {
        return max(0, $this->sum(['app_day'], $day, $day) - $this->sum(Funnel::ARRIVALS, $day, $day));
    }

    private function load(Carbon $from, Carbon $to): void
    {
        $this->byDay = [];
        $rows = app(GrowthStart::class)->counts()->whereBetween('day', [$from->toDateString(), $to->toDateString()])
            ->whereIn('kind', [...array_column(self::BACK, 0), ...Funnel::ARRIVALS, 'app_day', 'sang_back', ...ReturnTails::kinds(), ...self::MORE, ...self::formKinds()])
            ->selectRaw('day, kind, sum(count) as n')->groupBy('day', 'kind')->get();

        foreach ($rows as $row) {
            $this->byDay[(string) $row->kind][(string) $row->day] = (int) $row->n;
        }
    }

    /**
     * @param  list<string>  $kinds
     */
    private function sum(array $kinds, Carbon $from, Carbon $to): int
    {
        $total = 0;

        foreach ($kinds as $kind) {
            foreach ($this->byDay[$kind] ?? [] as $day => $n) {
                if ($day >= $from->toDateString() && $day <= $to->toDateString()) {
                    $total += $n;
                }
            }
        }

        return $total;
    }
}
