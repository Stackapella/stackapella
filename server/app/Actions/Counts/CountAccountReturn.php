<?php

declare(strict_types=1);

namespace App\Actions\Counts;

use App\Models\User;
use App\Support\Stats\ReturnTails;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * A signed-in device starting its day (ai-voice, 2026-12-01; the data read's point 2): an account back on another browser
 * counted as a new device, so a signed-in return counts here, against the account's own first day, once an account a
 * day. The same kinds a guest's device counts (back_dN, back_w1 and their tails, the week song's), as the account
 * audience, with no ID: the account keeps only the last day counted (back_on), never a list of days.
 */
final class CountAccountReturn
{
    /** The exact days after the first that are counted, and those that carry the tail. */
    public const DAYS = [1, 7, 14, 30];

    public const TAILED = [1, 7, 14];

    public function __construct(private readonly RecordCounts $counts) {}

    /**
     * $today is the device's own local day (Y-m-d), as the account's first day is (its devices' funnel.arrived), so a
     * return counts by the singer's days, not ours (ai-frontend: report-zone days lost about 1 in 5 day-1 returns).
     *
     * @return list<string> the kinds counted (none on the first day, or a second time the same day)
     */
    public function handle(User $user, string $today, ?string $step, string $how, bool $song, ?string $country, ?string $form = null): array
    {
        $first = $user->firstDay();

        if ($first === null || $first >= $today) {
            return [];
        }

        // Claimed in one statement, so two devices opening the same day count it once.
        $before = DB::table('users')->where('id', $user->id)->value('back_on');
        $before = is_string($before) ? substr($before, 0, 10) : null;
        $claimed = DB::table('users')->where('id', $user->id)
            ->where(static fn ($q) => $q->whereNull('back_on')->orWhere('back_on', '<', $today))->update(['back_on' => $today]);

        if ($claimed === 0) {
            return [];
        }

        // The tail (ReturnTails): day one's furthest step on this device, when it kept one, and how it was opened.
        $tail = $step !== null ? "{$step}.{$how}" : null;
        $days = (int) Carbon::parse($first)->diffInDays(Carbon::parse($today));
        $kinds = [];

        if (in_array($days, self::DAYS, true)) {
            $kinds[] = "back_d{$days}";

            if ($tail !== null && in_array($days, self::TAILED, true)) {
                $kinds[] = "back_d{$days}:{$tail}";
            }

            if ($form !== null && in_array($days, self::TAILED, true)) {
                $kinds[] = "back_d{$days}:{$form}";
            }
        }

        // Once in days 1 to 6: unless an earlier return already fell in them (the last one counted is the only one kept,
        // and the returns run in order, so it is enough).
        $earlier = $before !== null && $before > $first;

        if ($days >= 1 && $days <= 6 && ! $earlier) {
            $kinds[] = 'back_w1';

            if ($tail !== null) {
                $kinds[] = "back_w1:{$tail}";
            }

            if ($form !== null) {
                $kinds[] = "back_w1:{$form}";
            }
        }

        $back = "back_d{$days}";

        if ($song && isset(ReturnTails::SONG_BACK[$back])) {
            $kinds[] = "{$back}:song.{$how}";
        }

        $this->counts->handle(array_map(static fn (string $kind): array => ['kind' => $kind], $kinds), true, $country);

        return $kinds;
    }
}
