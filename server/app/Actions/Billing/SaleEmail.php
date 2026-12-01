<?php

declare(strict_types=1);

namespace App\Actions\Billing;

use App\Enums\SecurityEventType;
use App\Http\Resources\Admin\AccountAdminResource;
use App\Models\CheckoutSession;
use App\Models\SecurityEvent;
use App\Models\User;
use App\Notifications\Admin\OpsAlert;
use App\Support\Admin\Admins;
use App\Support\Pages\Prices;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Notification;

/**
 * A Plus sale, to the admins (Hillel, 2026-11-30: "when there are plus sales send me an email with info about the sale,
 * who are they, where they came from, what features they're using"): one email an invoice, on an account's first payment
 * and on a fresh subscription after one ended, never a renewal. Only what's already kept: the account, its sign-up
 * (method, ref and what they said they heard from), the checkout's moment, and Admin's own summary of their use.
 */
final class SaleEmail
{
    public function __construct(private readonly Admins $admins) {}

    /**
     * @param  array<string, mixed>  $invoice  Stripe's paid invoice
     */
    public function send(User $user, array $invoice): bool
    {
        $id = $invoice['id'] ?? null;

        if (! is_string($id) || ! Cache::add('sale-mail:'.$id, true, now()->addDays(60)) || ($recipients = $this->admins->all())->isEmpty()) {
            return false;
        }

        Notification::send($recipients, new OpsAlert(
            (string) __('ops.sale.subject', ['name' => $user->name !== '' ? $user->name : (string) $user->email, 'plan' => $this->plan($invoice)]),
            (string) __('ops.sale.title'),
            [(string) __('ops.sale.kept')],
            $this->tables($user, $invoice),
        ));

        return true;
    }

    /**
     * @param  array<string, mixed>  $invoice
     * @return list<array{title: string, head: list<string>, rows: list<list<string>>, numbers: list<int>}>
     */
    public function tables(User $user, array $invoice): array
    {
        $checkout = CheckoutSession::query()->where('user_id', $user->id)->whereNotNull('completed_at')->latest('id')->first();
        $t = static fn (string $key, array $with = []): string => (string) __('ops.sale.'.$key, $with);
        $row = static fn (string $key, string $value): array => [$t('rows.'.$key), $value === '' ? '-' : $value];
        [$who, $from, $use] = $this->account($user, (string) $checkout?->moment);

        return [
            $who,
            self::table($t('sale'), [
                $row('plan', $this->plan($invoice)),
                $row('paid', Prices::format((int) ($invoice['amount_paid'] ?? 0), (string) ($invoice['currency'] ?? 'usd'))),
                $row('trial', $checkout === null ? '' : $t($checkout->trial ? 'yes' : 'no')),
                $row('stripe', $user->stripe_id === null ? '' : 'https://dashboard.stripe.com/customers/'.$user->stripe_id),
            ]),
            $from,
            $use,
        ];
    }

    /**
     * Who bought, where they came from and what they use, from what's already kept (the account, its sign-up and
     * Admin's own summary): the Plus sale's tables, and a choir plan's sale's (ChoirSaleEmail).
     *
     * @return array{0: array{title: string, head: list<string>, rows: list<list<string>>, numbers: list<int>}, 1: array{title: string, head: list<string>, rows: list<list<string>>, numbers: list<int>}, 2: array{title: string, head: list<string>, rows: list<list<string>>, numbers: list<int>}}
     */
    public function account(User $user, string $moment = ''): array
    {
        $account = (new AccountAdminResource(AccountAdminResource::query()->whereKey($user->id)->firstOrFail()))->detailed()->resolve();
        /** @var array<string, mixed> $stats */
        $stats = (array) ($account['stats'] ?? []);
        $signUp = SecurityEvent::query()->where('user_id', $user->id)->where('type', SecurityEventType::SignUp)->oldest('id')->first();
        $method = is_array($signUp?->context) && is_string($signUp->context['method'] ?? null) ? $signUp->context['method'] : ($user->google_id !== null ? 'google' : ($user->apple_id !== null ? 'apple' : 'password'));
        $created = $user->created_at;
        $t = static fn (string $key, array $with = []): string => (string) __('ops.sale.'.$key, $with);
        $row = static fn (string $key, string $value): array => [$t('rows.'.$key), $value === '' ? '-' : $value];
        $groups = (array) ($stats['groups'] ?? []);
        $choir = (array) ($stats['choir'] ?? []);
        $minutes = (array) ($stats['practiceMinutes'] ?? []);
        $last = (array) ($stats['lastActivity'] ?? []);
        $mixes = json_decode((string) $user->free_mix_projects, true);

        return [
            self::table($t('who'), [
                $row('name', $user->name),
                $row('email', (string) $user->email),
                $row('country', (string) $user->country),
                $row('locale', $user->locale),
                $row('age', $created === null ? '' : $t('days', ['days' => (int) $created->diffInDays(now()), 'date' => $created->toFormattedDateString()])),
                $row('method', $t('methods.'.(in_array($method, ['google', 'apple', 'password', 'event_schedule'], true) ? $method : 'password'))),
            ]),
            self::table($t('from'), [
                $row('moment', $moment),
                $row('ref', (string) $user->ref),
                $row('heard', (string) $user->heard_from),
            ]),
            self::table($t('use'), [
                $row('songs', (string) ($stats['songs'] ?? 0)),
                $row('takes', (string) ($stats['takes'] ?? 0)),
                $row('lessons', (string) ($stats['lessonsDone'] ?? 0)),
                $row('courses', (string) (is_array($stats['coursesStarted'] ?? null) ? count($stats['coursesStarted']) : (int) ($stats['coursesStarted'] ?? 0))),
                $row('choirs', $t('choirs', ['made' => (int) ($choir['made'] ?? 0), 'joined' => (int) ($choir['joined'] ?? 0)])),
                $row('groups', $t('groups', ['led' => (int) ($groups['led'] ?? 0), 'member' => (int) ($groups['member'] ?? 0)])),
                $row('tracks', (string) $user->free_track_song),
                $row('mixes', (string) (is_array($mixes) ? count($mixes) : 0)),
                $row('practice', $t('minutes', ['week' => (int) ($minutes['lastWeek'] ?? 0), 'total' => (int) ($minutes['total'] ?? 0)])),
                $row('last', is_string($last['at'] ?? null) ? Carbon::parse($last['at'])->toFormattedDateString().' ('.(string) ($last['kind'] ?? '').')' : ''),
            ]),
        ];
    }

    /**
     * "Plus yearly", "Plus monthly", or the price's own id when it's neither.
     *
     * @param  array<string, mixed>  $invoice
     */
    private function plan(array $invoice): string
    {
        $line = $invoice['lines']['data'][0] ?? null;
        $price = is_array($line) ? ($line['price']['id'] ?? $line['pricing']['price_details']['price'] ?? null) : null;
        $interval = is_string($price) ? array_search($price, (array) config('billing.prices'), true) : false;

        return is_string($interval) ? (string) __('ops.sale.plans.'.$interval) : (is_string($price) ? $price : (string) __('ops.sale.plans.plus'));
    }

    /**
     * @param  list<list<string>>  $rows
     * @return array{title: string, head: list<string>, rows: list<list<string>>, numbers: list<int>}
     */
    public static function table(string $title, array $rows): array
    {
        return ['title' => $title, 'head' => [(string) __('ops.sale.field'), (string) __('ops.sale.value')], 'rows' => $rows, 'numbers' => []];
    }
}
