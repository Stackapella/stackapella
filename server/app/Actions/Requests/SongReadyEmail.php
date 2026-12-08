<?php

declare(strict_types=1);

namespace App\Actions\Requests;

use App\Mail\Account\SongReady;
use App\Models\EmailSuppression;
use App\Models\SongRequest;
use App\Models\User;
use App\Support\FirstSong\PartEmails;
use App\Support\Flags;
use App\Support\Mail\MailKinds;
use App\Support\Mail\MailPreferences;
use Illuminate\Support\Facades\Mail;

/**
 * "Your song is ready": one email a request, to whoever asked for it and nobody else, only when Hillel ticks it as the
 * request is marked ready (Hillel's exception to no recurring email, 2026-12-08), and none until the `request_emails`
 * switch is on. Only to a confirmed address that hasn't bounced or said stop, of an account that's still here.
 *
 * The limit isn't this class's alone: as an email goes, the mailer's own check (App\Listeners\MailOptOut) asks go(), which
 * looks again and lets each request's out once. So no retry, second press or later status can send another.
 */
final class SongReadyEmail
{
    public const FLAG = 'request_emails';

    public function __construct(private readonly Flags $flags) {}

    /**
     * Whether it could be sent: `sent` already, `can`, or `no` (switched off, nobody to send it to, or they said no).
     *
     * @param  list<string>|null  $stopped  for a list, the addresses that bounced or said stop, read once (stopped())
     */
    public function state(SongRequest $request, ?array $stopped = null): string
    {
        return match (true) {
            $request->emailed_at !== null => 'sent',
            $this->asker($request, $stopped) !== null => 'can',
            default => 'no',
        };
    }

    /**
     * Of these requests' askers, the addresses nothing unasked goes to.
     *
     * @param  iterable<SongRequest>  $requests  with their users
     * @return list<string>
     */
    public function stopped(iterable $requests): array
    {
        $addresses = collect($requests)->map(static fn (SongRequest $r): string => strtolower((string) $r->user?->email))->filter()->unique()->values();

        return $addresses->isEmpty() ? [] : array_values(array_map(strval(...), EmailSuppression::query()->whereIn('email', $addresses)->pluck('email')->all()));
    }

    public function send(SongRequest $request): void
    {
        $asker = $this->asker($request);

        if ($asker === null || $request->emailed_at !== null || $request->status !== 'ready' || $request->template === null) {
            return;
        }

        Mail::to((string) $asker->email)->locale($asker->locale)->queue(new SongReady($request->id, $asker->name, $request->template->title, $request->template->slug));
    }

    /** As it goes out: still right, and the only one this request will ever send. */
    public function go(int $requestId, string $address): bool
    {
        // The email renderer's made-up reader (app:emails:render), never an account and never delivered.
        if ($requestId === 0) {
            return $address === PartEmails::SAMPLE;
        }

        // (The mailer's check has just asked whether the address bounced or said stop.)
        $request = SongRequest::query()->with('user')->find($requestId);

        if ($request === null || $request->status !== 'ready' || strcasecmp((string) $this->asker($request, [])?->email, $address) !== 0) {
            return false;
        }

        return SongRequest::query()->whereKey($requestId)->whereNull('emailed_at')->update(['emailed_at' => now()]) === 1;
    }

    /**
     * Whoever asked, if an email may go to them now.
     *
     * @param  list<string>|null  $stopped
     */
    private function asker(SongRequest $request, ?array $stopped = null): ?User
    {
        $asker = $request->user;

        if ($asker === null || ! $this->flags->on(self::FLAG) || ! is_string($asker->email) || $asker->email === '' || $asker->email_verified_at === null || $asker->isSuspended()) {
            return null;
        }

        $kind = MailKinds::of(SongReady::class);
        $allowed = $stopped === null ? MailPreferences::allows($asker->email, $kind) : ! in_array(strtolower($asker->email), $stopped, true) && ! in_array($kind, MailPreferences::off($asker), true);

        return $allowed ? $asker : null;
    }
}
