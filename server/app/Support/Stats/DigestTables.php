<?php

declare(strict_types=1);

namespace App\Support\Stats;

use App\Actions\Counts\Funnel;
use App\Actions\Counts\Growth;
use App\Actions\Counts\RecordCounts;
use App\Actions\Growth\ComingBack;
use App\Enums\SecurityEventType;
use App\Models\Harmony;
use App\Models\SecurityEvent;
use App\Models\User;
use App\Support\Outreach\Outreach;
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
        return [self::yesterday($day), self::comingBack($day), self::sources($day)];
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
        $rows = [[(string) __('ops.digest.table.back.'.($now['sang'] ? 'singers' : 'devices')), (string) $now['returning'], (string) $then['returning'], self::change($now['returning'], $then['returning'])]];
        $tones = [self::tone($now['returning'], $then['returning'])];

        foreach (['d1' => 1, 'd7' => 7, 'd14' => 14] as $key => $n) {
            [$a, $b] = [$now['back'][$key], $then['back'][$key]];
            // The rate's change in points when both days reach the floor (Hillel, 2026-11-30), else the count's.
            $points = $a['rate'] !== null && $b['rate'] !== null ? (int) round(($a['rate'] - $b['rate']) * 100) : null;
            $rows[] = [(string) __('ops.digest.table.back.day', ['n' => $n]), self::backCell($a), self::backCell($b), $points === null ? self::change($a['n'], $b['n']) : self::points($points)];
            $tones[] = $points === null ? self::tone($a['n'], $b['n']) : self::tone($points, 0);
        }

        return [
            'title' => (string) __('ops.digest.table.back.title'),
            'head' => [(string) __('ops.digest.table.measure'), (string) __('ops.digest.table.day'), (string) __('ops.digest.table.week'), (string) __('ops.digest.table.change')],
            'rows' => $rows,
            'numbers' => [1, 2, 3],
            'note' => (string) __('ops.digest.table.back.note', ['floor' => ComingBack::floor()]),
            'tones' => $tones,
            'toneColumn' => 3,
            // "38 of 412 (9%)" may break at its spaces on a phone.
            'wrap' => true,
        ];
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

    private static function weekBefore(string $day): string
    {
        return Carbon::parse($day)->subDays(7)->toDateString();
    }
}
