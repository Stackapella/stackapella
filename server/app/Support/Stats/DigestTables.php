<?php

declare(strict_types=1);

namespace App\Support\Stats;

use App\Actions\Counts\Funnel;
use App\Actions\Counts\Growth;
use App\Actions\Counts\RecordCounts;
use App\Actions\Growth\ComingBack;
use App\Enums\SecurityEventType;
use App\Models\ChoirTrial;
use App\Models\Group;
use App\Models\Harmony;
use App\Models\SecurityEvent;
use App\Models\User;
use App\Support\Admin\Revenue;
use App\Support\Groups\ChoirPlans;
use App\Support\Outreach\Outreach;
use App\Support\Pages\Prices;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * The morning digest's two tables (Hillel, 2026-11-30): yesterday against the same day a week before, and where the new
 * visitors came from. Only what's already kept: the day's own rows and the anonymous daily counts.
 *
 * A table is `{title, head, rows, numbers}`: `head` and each row are lists of cells, `numbers` the columns that are numbers.
 *
 * @phpstan-type Table array{title: string, head: list<string>, rows: list<list<string>>, numbers: list<int>, note?: string, tones?: list<string>, toneColumn?: int, wrap?: bool}
 */
final class DigestTables
{
    /**
     * Which way is better for each measure: 1, more is good; -1, less is good (none yet, Hillel 2026-11-30). A change
     * is coloured by it, green for good and red for bad.
     */
    public const BETTER = ['signups' => 1, 'plus' => 1, 'checkouts' => 1, 'shared' => 1, 'arrivals' => 1, 'first_note' => 1, 'lesson1' => 1, 'day2' => 1];

    /** Past this many sources, the rest are one "N more sources" row. */
    public const SOURCE_ROWS = 15;

    /**
     * @return list<Table>
     */
    public static function of(string $day): array
    {
        // Choir plans under Coming back, which stays the lead (ai-voice, 2026-12-01), while they're on.
        // The first song launch's guards lead for three weeks after it (docs/launch-2026-12-12.md).
        return [...(LaunchGuards::shownOn($day) ? [LaunchGuards::table($day)] : []), self::yesterday($day), self::comingBack($day), ...(app(ChoirPlans::class)->on() ? [self::choirPlans($day)] : []), self::sources($day)];
    }

    /**
     * @return Table
     */
    public static function yesterday(string $day): array
    {
        $week = self::weekBefore($day);
        [$now, $then] = [self::measures($day), self::measures($week)];
        $rows = [];
        $tones = [];

        foreach ($now as $measure => $value) {
            $rows[] = [(string) __('ops.digest.table.measures.'.$measure), (string) $value, (string) $then[$measure], self::change($value, $then[$measure])];
            $tones[] = match ($value <=> $then[$measure]) {
                0 => 'flat',
                self::BETTER[$measure] => 'good',
                default => 'bad',
            };
        }

        return [
            'title' => (string) __('ops.digest.table.yesterday'),
            'head' => [(string) __('ops.digest.table.measure'), (string) __('ops.digest.table.day'), (string) __('ops.digest.table.week'), (string) __('ops.digest.table.change')],
            'rows' => $rows,
            'numbers' => [1, 2, 3],
            'tones' => $tones,
            'toneColumn' => 3,
        ];
    }

    /**
     * Coming back (Hillel, 2026-11-30): yesterday's returning devices (singers, once sang_back has data), and the day 1,
     * 7 and 14 returns whose window closed yesterday, each "x of n (y%)", against a week before. Its change is in
     * devices back, coloured by BETTER's rule (more is good).
     *
     * @return Table
     */
    public static function comingBack(string $day): array
    {
        $now = app(ComingBack::class)->day($day);
        $then = app(ComingBack::class)->day(self::weekBefore($day), $now['sang']);
        $since = $now['sang'] ? ComingBack::sangSince() : null;
        $label = $since !== null ? (string) __('ops.digest.table.back.singers_since', ['since' => Carbon::parse($since)->isoFormat('MMM D')]) : (string) __('ops.digest.table.back.devices');
        $rows = [[$label, (string) $now['returning'], (string) $then['returning'], self::change($now['returning'], $then['returning'])]];
        $tones = [self::tone($now['returning'], $then['returning'])];

        // Two or more numbers as "shown / added", compared by `$by` (the added, or the total); left out while both weeks
        // are all zero.
        $pair = static function (string $label, array $a, array $b, callable $by) use (&$rows, &$tones): void {
            if (array_sum($a) + array_sum($b) === 0) {
                return;
            }
            $rows[] = [$label, implode(' / ', $a), implode(' / ', $b), self::change($by($a), $by($b))];
            $tones[] = self::tone($by($a), $by($b));
        };
        $last = static fn (array $n): int => (int) end($n);
        $total = static fn (array $n): int => (int) array_sum($n);
        $t = static fn (string $key, array $with = []): string => (string) __('ops.digest.table.back.'.$key, $with);

        $backs = [];

        foreach (['d1' => 1, 'd7' => 7, 'd14' => 14] as $key => $n) {
            $backs[] = self::backRow($t('day', ['n' => $n]), $now['back'][$key], $then['back'][$key], true);
        }

        // What 1 December brought (ai-voice): phone or desktop, the site's own returns, the week song; each left out while
        // both weeks have none.
        [$more, $was] = [$now['more'], $then['more']];

        foreach (['d1' => 1, 'd7' => 7] as $key => $n) {
            foreach (ComingBack::FORMS as $form) {
                $backs[] = self::backRow($t('form.'.$form, ['n' => $n]), $more['form'][$key][$form], $was['form'][$key][$form], false);
            }
        }

        foreach (['d1' => 1, 'd7' => 7] as $key => $n) {
            $backs[] = self::backRow($t('site', ['n' => $n]), $more['site'][$key], $was['site'][$key], false);
        }

        $backs[] = self::backRow($t('song'), $more['song'], $was['song'], false);

        foreach (array_filter($backs) as [$row, $tone]) {
            $rows[] = $row;
            $tones[] = $tone;
        }

        // Then the way back's use.

        foreach (['l1', 'wall'] as $place) {
            $pair($t('calendar.'.$place), array_values($more['calendar'][$place]), array_values($was['calendar'][$place]), $last);
        }

        $pair($t('at'), array_values($more['at']), array_values($was['at']), $total);
        $pair($t('welcome'), [$more['welcome']], [$was['welcome']], $total);
        $pair($t('via'), array_values($more['via']), array_values($was['via']), $total);
        $pair($t('from_calendar'), [$more['fromCalendar']], [$was['fromCalendar']], $total);
        $note = $t('note', ['floor' => ComingBack::floor()]);
        $changed = self::breaksIn(self::weekBefore($day), $day);

        return [
            'title' => (string) __('ops.digest.table.back.title'),
            'head' => [(string) __('ops.digest.table.measure'), (string) __('ops.digest.table.back.now'), (string) __('ops.digest.table.back.then'), (string) __('ops.digest.table.change')],
            'rows' => $rows,
            'numbers' => [1, 2, 3],
            'note' => $changed === [] ? $note : $note.' '.$t('breaks', ['days' => implode(', ', $changed)]),
            'tones' => $tones,
            'toneColumn' => 3,
            // "38 of 412 (9%)" may break at its spaces on a phone.
            'wrap' => true,
        ];
    }

    /**
     * Choir plans (ai-voice, 2026-12-01, the day they went live): yesterday against a week before, from the anonymous
     * counts and our own rows only. Groups and trials started, trials running and ending within a week at the day's end,
     * plans chosen by card, invoices requested and paid, the founding season paid, and each plan offer's shown / tapped
     * by where it was shown (its change in taps). Then the plans' revenue a year, by currency, as of now. Nobody named.
     *
     * @return Table
     */
    public static function choirPlans(string $day): array
    {
        $week = self::weekBefore($day);
        $rows = [];
        $tones = [];
        $row = static function (string $label, int $now, int $then, bool $neutral = false) use (&$rows, &$tones): void {
            $rows[] = [$label, (string) $now, (string) $then, self::change($now, $then)];
            $tones[] = $neutral ? 'flat' : self::tone($now, $then);
        };
        $t = static fn (string $key): string => (string) __('ops.digest.table.choir.'.$key);
        $surfaces = ['set', 'group_new', 'trial_rehearsal', 'trial_end'];
        // Every count the table reads, both days, in one query.
        $kinds = ['choir_trial_started', 'choir_card_chosen', 'choir_invoice_requested', 'choir_invoice_paid', 'choir_paid:founding',
            'class_license_card', 'class_license_invoice_requested', 'class_license_invoice_paid',
            ...array_map(static fn (string $s): string => 'plan_offer_shown:'.$s, $surfaces), ...array_map(static fn (string $s): string => 'plan_offer_tap:'.$s, $surfaces)];
        $sums = DB::table('usage_counts')->whereIn('day', [$day, $week])->whereIn('kind', $kinds)->selectRaw('day, kind, sum(count) as total')->groupBy('day', 'kind')->get();
        $n = static fn (string $on, string $kind): int => (int) ($sums->first(static fn (object $r): bool => (string) $r->day === $on && $r->kind === $kind)->total ?? 0);
        $both = static fn (string $kind): array => [$n($day, $kind), $n($week, $kind)];

        $row($t('groups'), self::groupsStarted($day), self::groupsStarted($week));
        $row($t('trials_started'), ...$both('choir_trial_started'));
        $row($t('trials_running'), self::trials($day, 0), self::trials($week, 0));
        $row($t('trials_ending'), self::trials($day, 7), self::trials($week, 7), true);
        $row($t('card'), ...$both('choir_card_chosen'));
        $row($t('invoice_requested'), ...$both('choir_invoice_requested'));
        $row($t('invoice_paid'), ...$both('choir_invoice_paid'));
        $row($t('founding'), ...$both('choir_paid:founding'));

        foreach ($surfaces as $surface) {
            [$shown, $wasShown] = $both('plan_offer_shown:'.$surface);
            [$tapped, $wasTapped] = $both('plan_offer_tap:'.$surface);
            $rows[] = [(string) __('ops.digest.table.choir.offer', ['where' => $t('surfaces.'.$surface)]), $shown.' / '.$tapped, $wasShown.' / '.$wasTapped, self::change($tapped, $wasTapped)];
            $tones[] = self::tone($tapped, $wasTapped);
        }

        $arr = app(Revenue::class)->seats()['arr'];
        $rows[] = [$t('arr'), $arr === [] ? '-' : implode(', ', array_map(static fn (array $a): string => Prices::format($a['cents'], $a['currency'], 'en'), $arr)), '-', '-'];
        $tones[] = 'flat';

        // Class licences (docs/class-license-plan.md), their own rows, while class_license is on.
        $licences = app(Revenue::class)->licences();

        if ($licences !== null) {
            $row($t('licence_card'), ...$both('class_license_card'));
            $row($t('licence_invoice_requested'), ...$both('class_license_invoice_requested'));
            $row($t('licence_invoice_paid'), ...$both('class_license_invoice_paid'));
            $rows[] = [(string) __('ops.digest.table.choir.licence_arr', ['count' => $licences['licences']]), $licences['arr'] === [] ? '-' : implode(', ', array_map(static fn (array $a): string => Prices::format($a['cents'], $a['currency'], 'en'), $licences['arr'])), '-', '-'];
            $tones[] = 'flat';
        }

        return [
            'title' => $t('title'),
            'head' => [(string) __('ops.digest.table.measure'), (string) __('ops.digest.table.day'), (string) __('ops.digest.table.week'), (string) __('ops.digest.table.change')],
            'rows' => $rows,
            'numbers' => [1, 2, 3],
            'note' => $t('note'),
            'tones' => $tones,
            'toneColumn' => 3,
            'wrap' => true,
        ];
    }

    /** Choir groups made on the day (any director's; a group's own row, its name never read). */
    private static function groupsStarted(string $day): int
    {
        return Group::query()->whereBetween('created_at', [ReportDay::start($day), ReportDay::end($day)])->count();
    }

    /**
     * At the day's end: directors' trials running (0), or running and ending within that many days.
     */
    private static function trials(string $day, int $endingWithin): int
    {
        $end = ReportDay::end($day);
        $query = ChoirTrial::query()->where('started_at', '<=', $end)->where('ends_at', '>', $end);

        return ($endingWithin > 0 ? $query->where('ends_at', '<=', Carbon::parse($end)->addDays($endingWithin)) : $query)->count();
    }

    /**
     * Every source with an arrival, most first, its blank one named. An outreach organization's tag under
     * Growth::FOLD_UNDER arrivals is folded with the others like it, so a handful never stands for a person there.
     *
     * @return Table
     */
    public static function sources(string $day): array
    {
        $now = self::bySource($day);
        $then = self::bySource(self::weekBefore($day));
        $small = ['arrivals' => 0, 'accounts' => 0, 'n' => 0];
        $named = [];

        foreach ($now as $source => $n) {
            if (str_starts_with($source, Outreach::REF_PREFIX) && $n['arrivals'] < Growth::FOLD_UNDER) {
                $small = ['arrivals' => $small['arrivals'] + $n['arrivals'], 'accounts' => $small['accounts'] + $n['accounts'], 'n' => $small['n'] + 1];
            } elseif ($n['arrivals'] > 0) {
                $named[$source] = $n;
            }
        }

        uasort($named, static fn (array $a, array $b): int => [$b['arrivals'], $b['accounts']] <=> [$a['arrivals'], $a['accounts']]);
        $rows = [];

        foreach (array_slice($named, 0, self::SOURCE_ROWS, true) as $source => $n) {
            $was = $then[$source] ?? ['arrivals' => 0, 'accounts' => 0];
            $rows[] = [self::name((string) $source), (string) $n['arrivals'], (string) $n['accounts'], $was['arrivals'].' / '.$was['accounts']];
        }

        $rest = array_slice($named, self::SOURCE_ROWS, null, true);

        if ($rest !== []) {
            $rows[] = [trans_choice('ops.digest.table.more_sources', count($rest), ['count' => count($rest)]), (string) array_sum(array_column($rest, 'arrivals')), (string) array_sum(array_column($rest, 'accounts')), ''];
        }

        if ($small['n'] > 0) {
            $rows[] = [trans_choice('ops.digest.table.small_outreach', $small['n'], ['count' => $small['n']]), (string) $small['arrivals'], (string) $small['accounts'], ''];
        }

        return [
            'title' => (string) __('ops.digest.table.sources'),
            'head' => [(string) __('ops.digest.table.source'), (string) __('ops.digest.table.arrived'), (string) __('ops.digest.table.signed_up'), (string) __('ops.digest.table.week_source')],
            'rows' => $rows === [] ? [[(string) __('ops.digest.table.no_arrivals'), '', '', '']] : $rows,
            'numbers' => [1, 2, 3],
            'note' => (string) __('ops.digest.table.week_note'),
        ];
    }

    /**
     * A table as plain text, its columns lined up, for the text part and --print.
     *
     * @param  Table  $table
     * @return list<string>
     */
    public static function text(array $table): array
    {
        $all = [$table['head'], ...$table['rows']];
        $widths = [];

        foreach ($all as $row) {
            foreach ($row as $i => $cell) {
                $widths[$i] = max($widths[$i] ?? 0, mb_strlen($cell));
            }
        }

        $lines = [$table['title']];

        foreach ($all as $row) {
            $cells = [];

            foreach ($row as $i => $cell) {
                $pad = str_repeat(' ', $widths[$i] - mb_strlen($cell));
                $cells[] = in_array($i, $table['numbers'], true) ? $pad.$cell : $cell.$pad;
            }

            $lines[] = rtrim(implode('  ', $cells));
        }

        if (($table['note'] ?? '') !== '') {
            $lines[] = (string) $table['note'];
        }

        return $lines;
    }

    /**
     * @return array{signups: int, plus: int, checkouts: int, shared: int, arrivals: int, first_note: int, lesson1: int, day2: int}
     */
    private static function measures(string $day): array
    {
        [$from, $to] = [ReportDay::start($day), ReportDay::end($day)];

        return [
            'signups' => SecurityEvent::query()->where('type', SecurityEventType::SignUp)->whereBetween('created_at', [$from, $to])->count(),
            'plus' => User::query()->whereBetween('plus_paid_at', [$from, $to])->count(),
            'checkouts' => self::counted($day, ['checkout_started:plus']),
            'shared' => Harmony::query()->whereNotNull('ready_at')->whereBetween('ready_at', [$from, $to])->count(),
            'arrivals' => self::counted($day, Funnel::ARRIVALS),
            'first_note' => self::counted($day, ['f_note']),
            'lesson1' => self::counted($day, ['f_lesson1']),
            'day2' => self::counted($day, ['f_day2']),
        ];
    }

    /**
     * @param  list<string>  $kinds
     */
    private static function counted(string $day, array $kinds): int
    {
        return (int) DB::table('usage_counts')->where('day', $day)->whereIn('kind', $kinds)->sum('count');
    }

    /**
     * @return array<string, array{arrivals: int, accounts: int}>
     */
    private static function bySource(string $day): array
    {
        $rows = DB::table('usage_counts')->where('day', $day)->whereIn('kind', [...Funnel::ARRIVALS, 'f_account'])
            ->selectRaw('source, kind, sum(count) as total')->groupBy('source', 'kind')->get();
        $by = [];

        foreach ($rows as $row) {
            $source = (string) $row->source;
            $by[$source] ??= ['arrivals' => 0, 'accounts' => 0];
            $by[$source][$row->kind === 'f_account' ? 'accounts' : 'arrivals'] += (int) $row->total;
        }

        return $by;
    }

    private static function name(string $source): string
    {
        return match (true) {
            $source === '' => (string) __('ops.digest.table.no_ref'),
            str_starts_with($source, RecordCounts::TOOL_PREFIX) => (string) __('ops.digest.tool_source', ['name' => substr($source, strlen(RecordCounts::TOOL_PREFIX))]),
            default => $source,
        };
    }

    /** "▲ +3 (+20%)", "▼ -2 (-50%)", "▲ +4 (new)", or "0": the arrow and sign read without the colour. */
    private static function change(int $now, int $then): string
    {
        $diff = $now - $then;

        if ($diff === 0) {
            return '0';
        }

        $sign = $diff > 0 ? '+' : '-';
        $pct = $then === 0 ? (string) __('ops.digest.table.new') : $sign.(string) round(abs($diff) / $then * 100).'%';

        return ($diff > 0 ? '▲' : '▼').' '.$sign.abs($diff).' ('.$pct.')';
    }

    /**
     * "3 of 41", or "38 of 412 (9%)" once both reach the floor.
     *
     * @param  array{n: int, of: int, rate: float|null}  $cell
     */
    private static function backCell(array $cell): string
    {
        return (string) __('ops.digest.table.back.of', ['n' => $cell['n'], 'of' => $cell['of']]).($cell['rate'] !== null ? ' ('.round($cell['rate'] * 100).'%)' : '');
    }

    /** "▲ +1 pt", "▼ -3 pts" or "0 pts": a rate's change in percentage points. */
    private static function points(int $points): string
    {
        if ($points === 0) {
            return trans_choice('ops.digest.table.back.points', 0, ['n' => '0']);
        }

        return ($points > 0 ? '▲ +' : '▼ -').trans_choice('ops.digest.table.back.points', abs($points), ['n' => abs($points)]);
    }

    /** A change's colour for a "more is good" measure. */
    private static function tone(int $now, int $then): string
    {
        return match ($now <=> $then) {
            0 => 'flat',
            1 => 'good',
            default => 'bad',
        };
    }

    /**
     * A return's row against the arrivals it follows, and its colour: the rate's change in points when both weeks reach
     * the floor (Hillel, 2026-11-30), else the count's. Null when `$always` is false and both weeks have none and nobody
     * to come back.
     *
     * @param  array{n: int, of: int, rate: float|null}  $a
     * @param  array{n: int, of: int, rate: float|null}  $b
     * @return array{0: list<string>, 1: string}|null
     */
    private static function backRow(string $label, array $a, array $b, bool $always): ?array
    {
        if (! $always && $a['n'] + $a['of'] + $b['n'] + $b['of'] === 0) {
            return null;
        }

        $points = $a['rate'] !== null && $b['rate'] !== null ? (int) round(($a['rate'] - $b['rate']) * 100) : null;

        return [[$label, self::backCell($a), self::backCell($b), $points === null ? self::change($a['n'], $b['n']) : self::points($points)],
            $points === null ? self::tone($a['n'], $b['n']) : self::tone($points, 0)];
    }

    /**
     * The days counting changed (config counts.breaks) from the 7 days before `$from` to `$to`, as "Dec 1": a comparison
     * across one reads differently.
     *
     * @return list<string>
     */
    private static function breaksIn(string $from, string $to): array
    {
        $start = Carbon::parse($from)->subDays(ComingBack::SUM_DAYS - 1)->toDateString();
        $days = array_filter(array_keys((array) config('counts.breaks')), static fn (mixed $d): bool => is_string($d) && $d > $start && $d <= $to);

        return array_values(array_map(static fn (string $d): string => Carbon::parse($d)->isoFormat('MMM D'), $days));
    }

    private static function weekBefore(string $day): string
    {
        return Carbon::parse($day)->subDays(7)->toDateString();
    }
}
