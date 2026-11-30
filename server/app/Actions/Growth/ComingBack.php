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
final class ComingBack
{
    /** Each return's kind and the days after its arrival it follows. */
    public const BACK = ['d1' => ['back_d1', 1], 'w1' => ['back_w1', 1], 'd7' => ['back_d7', 7], 'd14' => ['back_d14', 14], 'd30' => ['back_d30', 30]];

    public const WEEKS = 10;

    public const DAYS = 56;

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
     * The digest's Coming back on one day: its returning devices (or singers, once sang_back has data), and the day 1, 7
     * and 14 returns whose window closed that day. `$sang` chooses singers or devices (default: singers once sang_back
     * has data that week).
     *
     * @return array{returning: int, sang: bool, back: array<string, array{n: int, of: int, rate: float|null}>}
     */
    public function day(string $day, ?bool $sang = null): array
    {
        $on = Carbon::parse($day)->startOfDay();
        $this->load($on->copy()->subDays(14), $on);
        // Singers once sang_back has data, else devices; a comparison passes the same choice for both days.
        $sang ??= $this->sum(['sang_back'], $on->copy()->subDays(6), $on) > 0;
        $back = [];

        foreach (['d1', 'd7', 'd14'] as $key) {
            [$kind, $after] = self::BACK[$key];
            $of = $this->sum(Funnel::ARRIVALS, $on->copy()->subDays($after), $on->copy()->subDays($after));
            $back[$key] = ['of' => $of, ...$this->cell($this->sum([$kind], $on, $on), $of)];
        }

        return ['returning' => $sang ? $this->sum(['sang_back'], $on, $on) : $this->returning($on), 'sang' => $sang, 'back' => $back];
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

            $out[substr($kind, 5)] = ['from' => $start->toDateString(), 'to' => $end->toDateString(), 'steps' => $steps];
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
            ->whereIn('kind', [...array_column(self::BACK, 0), ...Funnel::ARRIVALS, 'app_day', 'sang_back', ...ReturnTails::kinds()])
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
