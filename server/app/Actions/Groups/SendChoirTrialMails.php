<?php

declare(strict_types=1);

namespace App\Actions\Groups;

use App\Mail\Account\ChoirTrialMail;
use App\Models\CheckoutSession;
use App\Models\ChoirTrial;
use App\Models\Group;
use App\Models\User;
use App\Support\Groups\ChoirPlans;
use App\Support\Ids;
use App\Support\Pages\Prices;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Mail;

/**
 * The choir trial's two emails to the director (docs/director-path-v2.md fix 9), each once: when it starts (within its
 * first 2 days, so turning them on never writes to old trials), and in its last END_OFFER_DAYS while a group of theirs
 * is still on it (none with a plan). Only to a confirmed email, and only while choir plans are on (Hillel approved the
 * words, 2026-11-29).
 */
final class SendChoirTrialMails
{
    public function __construct(private readonly ChoirPlans $plans) {}

    /** @return array{started: int, ending: int} */
    public function handle(): array
    {
        $sent = ['started' => 0, 'ending' => 0];

        if (! $this->plans->on()) {
            return $sent;
        }

        $starting = ChoirTrial::query()->whereNull('started_mail_at')->where('started_at', '>=', now()->subDays(2))
            ->where('ends_at', '>', now()->addDays(ChoirPlans::END_OFFER_DAYS))->get();

        foreach ($starting as $trial) {
            $sent['started'] += $this->send($trial, 'started') ? 1 : 0;
        }

        $ending = ChoirTrial::query()->whereNull('ending_mail_at')->where('ends_at', '>', now())
            ->where('ends_at', '<=', now()->addDays(ChoirPlans::END_OFFER_DAYS))->get();

        foreach ($ending as $trial) {
            $sent['ending'] += $this->send($trial, 'ending') ? 1 : 0;
        }

        return $sent;
    }

    /** @param 'started'|'ending' $kind */
    private function send(ChoirTrial $trial, string $kind): bool
    {
        $director = User::query()->find($trial->user_id);
        $groups = Group::query()->where('director_id', $trial->user_id)->oldest('created_at')->oldest('id')->get();
        // The group the email is about: the first still on the trial (none: every group has a plan, nothing to say).
        $group = $groups->first(fn (Group $group): bool => $this->plans->status($group) === 'trial');
        $column = $kind === 'started' ? 'started_mail_at' : 'ending_mail_at';
        // Marked first, so a mail that fails to queue is never sent twice by the next hour's run.
        $trial->forceFill([$column => now()])->save();

        if ($director === null || $director->email === null || $director->email_verified_at === null || $group === null) {
            return false;
        }

        $date = Carbon::parse($trial->ends_at)->subSecond()->setTimezone($director->zone())->settings(['locale' => $director->locale])->isoFormat('LL');
        $currency = CheckoutSession::query()->where('user_id', $director->id)->whereNotNull('completed_at')->oldest('id')->value('currency');
        // Written as the director's language writes prices, as the email is ("149 US$" in Spanish).
        $locale = $director->preferredLocale();
        $prices = Prices::choirPlans(is_string($currency) ? $currency : 'usd', $locale) ?? Prices::choirPlans('usd', $locale);

        Mail::to($director->email)->locale($locale)->send(new ChoirTrialMail(
            $kind,
            (string) $director->name,
            (string) $group->name,
            Ids::encode((int) $group->id),
            $date,
            $trial->rehearsal_on !== null,
            $prices === null ? null : ['choir25' => $prices['choir25'], 'choir60' => $prices['choir60']],
        ));

        return true;
    }
}
