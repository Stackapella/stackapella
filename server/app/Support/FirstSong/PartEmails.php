<?php

declare(strict_types=1);

namespace App\Support\FirstSong;

use App\Actions\Counts\RecordCounts;
use App\Mail\Account\NextPartReady;
use App\Models\PartEmail;
use App\Models\Template;
use App\Models\User;
use App\Support\Flags;
use App\Support\Mail\MailKinds;
use App\Support\Mail\MailPreferences;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;

/**
 * "Email me when my next part is ready" (docs/first-song-plan.md, "The emails"): Hillel's one exception to no recurring
 * email (2026-12-07), so its limits are hard. Only someone who tapped it, three emails at most, ever, and none until the
 * `part_emails` switch is on. About a day after a part is sung the next one is offered, once; it stops when that part is
 * sung, when they unsubscribe (lesson emails off, however it's done), two weeks after the tap, or with the account.
 *
 * The limit isn't this class's alone. An email is a row of part_email_sends, whose number the database holds to 1 to 3
 * an account; and as each one goes, the mailer's own check (App\Listeners\MailOptOut) asks go(), which lets a row out
 * once. So no other code, retry or second run can send one more.
 */
final class PartEmails
{
    public const FLAG = 'part_emails';

    public const MOST = 3;

    /** The first line of Amazing Grace; any other song is a library song's slug. */
    public const FIRST = 'first';

    /** Its parts after the first, in order: what's next after one, two and three sung. */
    public const FIRST_NEXT = [1 => 'tune', 2 => 'low', 3 => 'high'];

    /**
     * The next part is offered the day after one is sung, where they are: in that day's DAY_FROM to DAY_UNTIL (their
     * account's zone), and at least AFTER_HOURS after the singing, so the email's "Yesterday you sang" is true and it never
     * comes at night. A day missed isn't made up: the next tap or part starts it again. BEFORE_HOURS bounds the hourly run's
     * read (the day after ends within it).
     */
    public const AFTER_HOURS = 12;

    public const BEFORE_HOURS = 48;

    public const DAY_FROM = 8;

    public const DAY_UNTIL = 21;

    /** Days after the tap that they end by themselves. */
    public const DAYS = 14;

    /** The email renderer's made-up reader (app:emails:render), never an account and never delivered. */
    public const SAMPLE = 'ana@example.com';

    public function __construct(private readonly Flags $flags, private readonly RecordCounts $counts) {}

    /** The tap: the only thing that starts them. */
    public function ask(User $user, string $song, int $sung, ?string $next): PartEmail
    {
        $row = PartEmail::query()->where('user_id', $user->id)->first() ?? new PartEmail;

        if (! $row->exists || $row->stopped_at !== null || ! $this->fresh($row)) {
            $this->counts->server('ys_email_on', true, null);
        }

        // The same part tapped for again keeps its own time.
        if ($row->song !== $song || $sung > $row->sung) {
            $row->fill(['song' => $song, 'sung' => $sung, 'next_part' => $next, 'sung_at' => now()]);
        }

        $row->forceFill(['user_id' => $user->id, 'asked_at' => now(), 'stopped_at' => null])->save();

        // They asked for these: the kind they come as is on.
        if (in_array('lessons', MailPreferences::off($user), true)) {
            MailPreferences::set($user, ['lessons' => true]);
        }

        return $row;
    }

    /** A part sung: only for someone who tapped, and only further on in that song. */
    public function sung(User $user, string $song, int $sung, ?string $next): void
    {
        PartEmail::query()->where('user_id', $user->id)->whereNull('stopped_at')->where('song', $song)->where('sung', '<', $sung)
            ->update(['sung' => $sung, 'next_part' => $next, 'sung_at' => now()]);
    }

    /** Stopped by them: the app's own switch, or lesson emails turned off. Only a new tap starts them again. */
    public static function stop(User $user): void
    {
        PartEmail::query()->where('user_id', $user->id)->whereNull('stopped_at')->update(['stopped_at' => now()]);
    }

    /**
     * @return array{on: bool, song: string|null, left: int}
     */
    public function view(User $user): array
    {
        $row = PartEmail::query()->where('user_id', $user->id)->first();
        $left = max(0, self::MOST - self::sends($user->id));
        $on = $row !== null && $row->stopped_at === null && $this->fresh($row) && $left > 0;

        return ['on' => $on, 'song' => $on ? $row->song : null, 'left' => $left];
    }

    /** The hourly run: every part that's ready, offered. How many emails it queued. */
    public function send(): int
    {
        if (! $this->flags->on(self::FLAG)) {
            return 0;
        }

        $sent = 0;

        PartEmail::query()->with('user')->whereNull('stopped_at')->where('asked_at', '>', now()->subDays(self::DAYS))
            ->where('sung_at', '<=', now()->subHours(self::AFTER_HOURS))->where('sung_at', '>', now()->subHours(self::BEFORE_HOURS))
            ->chunkById(200, function ($rows) use (&$sent): void {
                foreach ($rows as $row) {
                    $sent += $this->offer($row) ? 1 : 0;
                }
            });

        return $sent;
    }

    private function offer(PartEmail $row): bool
    {
        $user = $row->user;
        $next = $this->next($row);

        if ($next === null || ! $this->reaches($user) || ! self::dayAfter($user, $row->sung_at)) {
            return false;
        }

        // The email's place, taken before it's queued: the account's next number, and this part of this song only once.
        // A run at the same moment, or a fourth, takes none.
        $taken = DB::table('part_email_sends')->insertOrIgnore(['user_id' => $user->id, 'number' => self::sends($user->id) + 1, 'song' => $row->song, 'sung' => $row->sung, 'queued_at' => now()]);
        $number = $taken === 1 ? DB::table('part_email_sends')->where(['user_id' => $user->id, 'song' => $row->song, 'sung' => $row->sung])->value('number') : null;

        if ($number === null) {
            return false;
        }

        Mail::to((string) $user->email)->locale($user->preferredLocale())->send(new NextPartReady($user->id, (int) $number, (string) $user->name, $row->sung, $next['part'], $next['song'], $next['last']));

        return true;
    }

    /** Whether now is the day after `$sung` where they are, in its daytime (DAY_FROM to DAY_UNTIL in their zone). */
    public static function dayAfter(User $user, ?Carbon $sung): bool
    {
        if ($sung === null || $sung->gt(now()->subHours(self::AFTER_HOURS))) {
            return false;
        }

        $here = now()->setTimezone($user->zone());
        $hour = (int) $here->format('G');

        return $here->toDateString() === $sung->copy()->setTimezone($user->zone())->addDay()->toDateString()
            && $hour >= self::DAY_FROM && $hour < self::DAY_UNTIL;
    }

    /**
     * May this email go now (App\Listeners\MailOptOut, as the mailer sends it)? Only one with its own row, to its own
     * account's address, while that account still wants it and hasn't sung the part; and once: letting it go marks the row.
     */
    public function go(int $userId, int $number, string $address): bool
    {
        if ($userId === 0 && $address === self::SAMPLE) {
            return true;
        }

        $row = PartEmail::query()->with('user')->where('user_id', $userId)->whereNull('stopped_at')->first();
        $send = DB::table('part_email_sends')->where(['user_id' => $userId, 'number' => $number])->first();

        if ($row === null || $send === null || ! $this->flags->on(self::FLAG) || ! $this->fresh($row) || $send->song !== $row->song || (int) $send->sung !== $row->sung
            || ! $this->reaches($row->user) || strcasecmp((string) $row->user->email, $address) !== 0) {
            return false;
        }

        if (DB::table('part_email_sends')->where(['user_id' => $userId, 'number' => $number])->whereNull('sent_at')->update(['sent_at' => now()]) !== 1) {
            return false;
        }

        $this->counts->server('ys_mail:'.min(self::MOST, $row->sung), true, null);

        return true;
    }

    /**
     * What's next in their song, or null when there's nothing to say (every part sung, or the song isn't one of ours).
     * Never a word anyone typed: our own names, or a library song's.
     *
     * @return array{part: string, song: string|null, last: bool}|null
     */
    private function next(PartEmail $row): ?array
    {
        if ($row->song === self::FIRST) {
            $part = self::FIRST_NEXT[$row->sung] ?? null;

            return $part === null ? null : ['part' => $part, 'song' => null, 'last' => $row->sung === count(self::FIRST_NEXT)];
        }

        $template = Template::query()->listed()->with('currentVersion')->where('slug', $row->song)->first();
        $parts = (array) ($template?->currentVersion?->data['parts'] ?? []);

        foreach ($parts as $part) {
            if ($template !== null && is_array($part) && $row->next_part !== null && ($part['key'] ?? null) === $row->next_part && $row->sung < count($parts)) {
                return ['part' => (string) ($part['name'] ?? ''), 'song' => $template->title, 'last' => $row->sung === count($parts) - 1];
            }
        }

        return null;
    }

    /** An account with a confirmed address that lesson emails may go to. */
    private function reaches(User $user): bool
    {
        return is_string($user->email) && $user->email !== '' && $user->email_verified_at !== null && ! $user->isSuspended()
            && MailPreferences::allows($user->email, MailKinds::of(NextPartReady::class));
    }

    private function fresh(PartEmail $row): bool
    {
        return $row->asked_at instanceof Carbon && $row->asked_at->gt(now()->subDays(self::DAYS));
    }

    private static function sends(int $userId): int
    {
        return DB::table('part_email_sends')->where('user_id', $userId)->count();
    }
}
