<?php

declare(strict_types=1);

namespace App\Actions\Groups;

use App\Exceptions\Refusal;
use App\Models\AuditLog;
use App\Models\Group;
use App\Models\User;
use App\Support\Groups\ChoirPlans;
use Illuminate\Support\Carbon;

/**
 * Admin's look at a choir's plan (admin.groups.plan.*; docs/plus-sales-plan.md section 1): where it stands, its trial,
 * and Stripe's page for it. Staff set a larger choir's plan or the founding season's by hand, or end one: in sudo,
 * with a reason, audited.
 */
final class AdminPlan
{
    public function __construct(private readonly ChoirPlans $plans) {}

    /**
     * @return array<string, mixed>
     */
    public function show(string $sqid): array
    {
        return $this->shown($this->group($sqid));
    }

    /**
     * @param  array{plan: string, limit?: int|null, until?: string|null, reason: string}  $data
     * @return array<string, mixed>
     */
    public function update(User $admin, string $sqid, array $data, ?string $ip): array
    {
        $group = $this->group($sqid);
        $before = ['plan' => $group->plan_override, 'limit' => $group->plan_limit, 'until' => $group->plan_until?->toIso8601ZuluString()];
        $none = $data['plan'] === 'none';

        $group->forceFill([
            'plan_override' => $none ? null : $data['plan'],
            'plan_limit' => $none ? null : (int) ($data['limit'] ?? ChoirPlans::singers('choir_60')),
            'plan_until' => $none || ($data['until'] ?? null) === null ? null : Carbon::parse((string) $data['until'])->utc(),
        ])->save();
        $this->plans->forget($group->id);

        AuditLog::record('admin.groups.plan_set', $group->director, $admin, before: $before, after: ['group' => $group->id, 'plan' => $group->plan_override, 'limit' => $group->plan_limit, 'until' => $group->plan_until?->toIso8601ZuluString()], reason: $data['reason'], ip: $ip);

        return $this->shown($group);
    }

    /**
     * admin.groups.founding.create: the founding season's invoice sent, and the plan as it now stands.
     *
     * @param  array{currency: string, billingEmail: string, po?: string|null, organisation?: string|null, address: array{country?: string, postal_code?: string, line1?: string, city?: string}, reason: string}  $data
     * @return array<string, mixed>
     */
    public function founding(User $admin, string $sqid, array $data, ?string $ip): array
    {
        return $this->shown(app(FoundingInvoice::class)->send($admin, $this->group($sqid), $data, $ip));
    }

    /**
     * @return array<string, mixed>
     */
    private function shown(Group $group): array
    {
        $subscription = $this->plans->subscription($group);
        $trial = $this->plans->trial($group);
        $test = str_starts_with((string) config('cashier.secret'), 'sk_test');

        return [
            'group' => ['id' => $group->sqid(), 'name' => $group->name, 'director' => ['id' => $group->director->sqid(), 'name' => (string) $group->director->name]],
            'plan' => $this->plans->view($group, true) ?? ['status' => 'off'],
            'override' => $group->plan_override === null ? null : ['plan' => $group->plan_override, 'limit' => $group->plan_limit, 'until' => $group->plan_until?->utc()->toIso8601ZuluString()],
            'founding' => $group->founding_invoice_id === null ? null : ['invoiceId' => $group->founding_invoice_id, 'status' => (string) $group->founding_invoice_status, 'hostedUrl' => $group->founding_invoice_url],
            // Whether the founding invoice can be sent (its price set), and its amounts, for Admin's confirm to name.
            'foundingOffer' => ['ready' => (string) config('billing.choir.founding.price') !== '' && (string) config('cashier.secret') !== '',
                'amounts' => array_map(static fn (mixed $row): int => (int) ((array) $row)['amount'], (array) config('billing.choir.founding.amounts'))],
            'trial' => $trial === null ? null : ['startedAt' => $trial->started_at->utc()->toIso8601ZuluString(), 'endsAt' => $trial->ends_at->utc()->toIso8601ZuluString(), 'rehearsalOn' => $trial->rehearsal_on?->toDateString(), 'firstGroup' => $trial->firstGroup?->name],
            'invoiceDueAt' => $group->invoice_due_at?->utc()->toIso8601ZuluString(),
            'startedAt' => $subscription?->created_at?->utc()->toIso8601ZuluString(),
            'stripeUrl' => $subscription !== null ? 'https://dashboard.stripe.com/'.($test ? 'test/' : '').'subscriptions/'.$subscription->stripe_id : null,
        ];
    }

    private function group(string $sqid): Group
    {
        return Group::query()->with('director')->whereSqid($sqid)->first() ?? throw new Refusal(404, 'not_found');
    }
}
