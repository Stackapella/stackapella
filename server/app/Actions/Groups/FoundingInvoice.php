<?php

declare(strict_types=1);

namespace App\Actions\Groups;

use App\Actions\Counts\RecordCounts;
use App\Exceptions\Refusal;
use App\Models\AuditLog;
use App\Models\Group;
use App\Models\User;
use App\Services\Billing\BillingGateway;
use App\Support\Groups\ChoirPlans;
use Illuminate\Support\Carbon;

/**
 * The founding season's invoice (Hillel, 2026-11-30: "automatci is good"; docs/plus-sales-plan.md section 4): staff send
 * it from Admin to a director Hillel emailed, one per choir. Stripe sends the invoice to the director and our email to the
 * billing contact; paid, the group is on Choir 60's limits until config's end. Voided or unpaid, nothing changes.
 */
final class FoundingInvoice
{
    /** Its invoices' metadata kind, as the webhooks know it. */
    public const KIND = 'choir_founding';

    public const STATUSES = ['open', 'paid', 'void', 'uncollectible'];

    public function __construct(private readonly BillingGateway $gateway, private readonly ChoirPlans $plans) {}

    /**
     * admin.groups.founding.create.
     *
     * @param  array{currency: string, billingEmail: string, po?: string|null, organisation?: string|null, address: array{country?: string, postal_code?: string, line1?: string, city?: string}, reason: string}  $data
     */
    public function send(User $admin, Group $group, array $data, ?string $ip): Group
    {
        $price = (string) config('billing.choir.founding.price');

        // Dark until Stripe has the price (the doctor warns while it's unset).
        if ($price === '' || (string) config('cashier.secret') === '') {
            throw new Refusal(423, 'paused');
        }

        // One per choir: an open or paid one stands; a voided or uncollectible one may be sent again.
        if (in_array($group->founding_invoice_status, ['open', 'paid'], true)) {
            throw new Refusal(409, 'founding_exists');
        }

        $director = $group->director;
        $sent = $this->gateway->foundingInvoice($director, $price, $data['currency'], $data['billingEmail'], $data['po'] ?? null, $data['address'], $data['organisation'] ?? null,
            (int) config('billing.choir.founding.days_to_pay'), ['kind' => self::KIND, 'group' => $group->sqid(), 'group_id' => (string) $group->id, 'user' => $director->sqid()]);
        $group->forceFill(['founding_invoice_id' => $sent['id'], 'founding_invoice_status' => 'open', 'founding_invoice_url' => $sent['hostedUrl']])->save();

        AuditLog::record('admin.groups.founding_invoice', $director, $admin, after: ['group' => $group->id, 'invoice' => $sent['id'], 'currency' => $data['currency']], reason: $data['reason'], ip: $ip);

        return $group;
    }

    /**
     * invoice.paid: the founding season starts, Choir 60's limits until its end; counted once, and to the admins.
     *
     * @param  array<string, mixed>  $invoice  Stripe's paid invoice
     */
    public function paid(int $groupId, string $invoiceId, array $invoice = []): void
    {
        $group = Group::query()->whereKey($groupId)->where('founding_invoice_id', $invoiceId)->first();

        if ($group === null || $group->founding_invoice_status === 'paid') {
            return;
        }

        $group->forceFill([
            'founding_invoice_status' => 'paid',
            'plan_override' => 'founding',
            'plan_limit' => (int) config('billing.choir.founding.singers'),
            'plan_until' => Carbon::parse((string) config('billing.choir.founding.until'))->endOfDay()->utc(),
        ])->save();
        $this->plans->forget($group->id);
        app(RecordCounts::class)->server('choir_paid:founding', true, null);
        app(ChoirSaleEmail::class)->paid('founding_paid', $group, 'founding', ['id' => $invoiceId, ...$invoice]);
    }

    /** invoice.voided or invoice.marked_uncollectible: its state, and nothing else changes. */
    public function closed(int $groupId, string $invoiceId, string $status): void
    {
        Group::query()->whereKey($groupId)->where('founding_invoice_id', $invoiceId)->where('founding_invoice_status', '!=', 'paid')
            ->update(['founding_invoice_status' => $status]);
    }

    /**
     * The group a founding invoice is for, from its own metadata, or null for any other invoice.
     *
     * @param  array<string, mixed>  $invoice
     */
    public static function groupOf(array $invoice): ?int
    {
        $metadata = (array) ($invoice['metadata'] ?? []);

        return ($metadata['kind'] ?? null) === self::KIND && is_numeric($metadata['group_id'] ?? null) ? (int) $metadata['group_id'] : null;
    }
}
