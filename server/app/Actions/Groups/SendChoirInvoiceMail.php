<?php

declare(strict_types=1);

namespace App\Actions\Groups;

use App\Mail\Account\ChoirInvoiceMail;
use App\Models\Group;
use App\Models\User;
use App\Support\Groups\ChoirPlans;
use App\Support\Pages\Prices;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Mail;

/**
 * A choir plan's invoice, finalized by Stripe (invoice.finalized): its link to the billing contact the director gave,
 * once an invoice (Hillel's pick A, 2026-11-30). Only an invoiced plan (send_invoice) that carries a billing email; a
 * card plan's invoices are paid on their own.
 */
final class SendChoirInvoiceMail
{
    public function __construct(private readonly ChoirPlans $plans) {}

    /**
     * @param  array<string, mixed>  $invoice  Stripe's invoice object
     */
    public function handle(int $groupId, array $invoice): bool
    {
        $id = $invoice['id'] ?? null;
        $url = $invoice['hosted_invoice_url'] ?? null;
        $email = self::billingEmail($invoice);

        // Never the $0 invoice Stripe opens a plan chosen in the trial with: nothing to pay (the real one comes at its end).
        if (($invoice['collection_method'] ?? null) !== 'send_invoice' || (int) ($invoice['amount_due'] ?? 0) <= 0 || ! is_string($id) || ! is_string($url) || ! str_starts_with($url, 'https://') || $email === null) {
            return false;
        }

        $group = Group::query()->find($groupId);
        $director = $group === null ? null : User::query()->find($group->director_id);
        // The founding season's one-off invoice names itself (FoundingInvoice); a plan's comes from its price.
        $founding = (($invoice['metadata'] ?? [])['kind'] ?? null) === FoundingInvoice::KIND;
        $plan = $founding ? 'founding' : (ChoirPlans::planOfPrice(self::price($invoice)) ?? ($group === null ? null : $this->plans->plan($group)));

        if ($group === null || $director === null || $plan === null || (! $founding && ! in_array($plan, ChoirPlans::PLANS, true))) {
            return false;
        }

        // Once an invoice: Stripe may send the event again.
        if (! Cache::add('choir-invoice-mail:'.$id, true, now()->addDays(60))) {
            return false;
        }

        $locale = $director->preferredLocale();
        $due = is_int($invoice['due_date'] ?? null) ? $invoice['due_date'] : now()->addDays(30)->getTimestamp();

        Mail::to($email)->locale($locale)->send(new ChoirInvoiceMail(
            (string) $group->name,
            (string) $director->name,
            $plan,
            $founding ? (int) config('billing.choir.founding.singers') : ChoirPlans::singers($plan),
            Prices::format((int) ($invoice['amount_due'] ?? 0), (string) ($invoice['currency'] ?? 'usd'), $locale),
            Carbon::createFromTimestamp($due)->setTimezone($director->zone())->settings(['locale' => $locale])->isoFormat('LL'),
            $url,
            self::metadata($invoice, 'organisation'),
            $founding ? Carbon::parse((string) config('billing.choir.founding.until'))->settings(['locale' => $locale])->isoFormat('LL') : null,
        ));

        return true;
    }

    /**
     * The billing email, from the subscription's metadata Stripe copies onto the invoice (its older and newer shapes).
     *
     * @param  array<string, mixed>  $invoice
     */
    private static function billingEmail(array $invoice): ?string
    {
        foreach ([$invoice['subscription_details']['metadata'] ?? null, $invoice['parent']['subscription_details']['metadata'] ?? null, $invoice['metadata'] ?? null] as $metadata) {
            $email = is_array($metadata) ? ($metadata['billing_email'] ?? null) : null;

            if (is_string($email) && filter_var($email, FILTER_VALIDATE_EMAIL) !== false) {
                return $email;
            }
        }

        return null;
    }

    /**
     * A value of the subscription's metadata, copied onto the invoice.
     *
     * @param  array<string, mixed>  $invoice
     */
    private static function metadata(array $invoice, string $key): ?string
    {
        foreach ([$invoice['subscription_details']['metadata'] ?? null, $invoice['parent']['subscription_details']['metadata'] ?? null, $invoice['metadata'] ?? null] as $metadata) {
            $value = is_array($metadata) ? ($metadata[$key] ?? null) : null;

            if (is_string($value) && trim($value) !== '') {
                return trim($value);
            }
        }

        return null;
    }

    /**
     * The invoice's plan price (its first line, in Stripe's older and newer shapes).
     *
     * @param  array<string, mixed>  $invoice
     */
    private static function price(array $invoice): ?string
    {
        $line = $invoice['lines']['data'][0] ?? null;
        $price = is_array($line) ? ($line['price']['id'] ?? $line['pricing']['price_details']['price'] ?? null) : null;

        return is_string($price) ? $price : null;
    }
}
