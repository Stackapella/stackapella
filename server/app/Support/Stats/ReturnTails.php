<?php

declare(strict_types=1);

namespace App\Support\Stats;

/**
 * What day one held, for the returns (docs/retention-batch-2026-11-30.md item 1, agreed with ai-frontend): the device
 * keeps one word, its arrival day's furthest step, and a return on exactly day 1, 7 or 14 (or once in days 1 to 6) is
 * counted beside the plain kind as back_d1:<step>.<how>, with how it was opened (the installed app or a browser). The
 * denominator, f_step:<step>, is counted live on the arrival day when day one first reaches that step or beyond, so it
 * reads "reached at least this step". Categories only: no ID, no time, nothing linking one day to another.
 */
final class ReturnTails
{
    /** Day one's furthest step, lowest first. */
    public const STEPS = ['none', 'note', 'lesson1', 'lesson3', 'take', 'harmony'];

    public const HOW = ['app', 'browser'];

    /** The returns that carry a tail, and the days after the arrival each follows (back_w1 read as the day before's). */
    public const BACK = ['back_d1' => 1, 'back_w1' => 1, 'back_d7' => 7, 'back_d14' => 14];

    /**
     * Every kind the app may send: the 48 tails and the 5 firsts (none is the arrivals themselves).
     *
     * @return list<string>
     */
    public static function kinds(): array
    {
        $kinds = [];

        foreach (array_keys(self::BACK) as $back) {
            foreach (self::STEPS as $step) {
                foreach (self::HOW as $how) {
                    $kinds[] = "{$back}:{$step}.{$how}";
                }
            }
        }

        foreach (array_slice(self::STEPS, 1) as $step) {
            $kinds[] = 'f_step:'.$step;
        }

        return $kinds;
    }
}
