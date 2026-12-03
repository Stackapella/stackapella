<?php

declare(strict_types=1);

namespace App\Actions\School;

use App\Actions\Groups\SendChoirInvoiceMail;
use App\Mail\Account\ClassLicenseInvoiceMail;
use App\Models\SchoolLicense;
use App\Support\Pages\Prices;
use App\Support\School\ClassLicenses;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Mail;

/**
 * An invoiced class licence's invoice, finalized by Stripe (invoice.finalized): its link to the billing contact the
 * teacher gave, once an invoice, as a choir plan's (SendChoirInvoiceMail). A card licence's invoices pay themselves.
 */
final class SendClassLicenseInvoiceMail
{
    /**
     * @param  array<string, mixed>  $invoice  Stripe's invoice object
     */
    public function handle(int $licenseId, array $invoice): bool
    {
        $id = $invoice['id'] ?? null;
        $url = $invoice['hosted_invoice_url'] ?? null;
        $email = SendChoirInvoiceMail::billingEmail($invoice);
        $license = SchoolLicense::query()->with('teacher')->find($licenseId);

        if ($license === null || ($invoice['collection_method'] ?? null) !== 'send_invoice' || (int) ($invoice['amount_due'] ?? 0) <= 0 || ! is_string($id) || ! is_string($url) || ! str_starts_with($url, 'https://') || $email === null) {
            return false;
        }

        // Once an invoice: Stripe may send the event again.
        if (! Cache::add('class-invoice-mail:'.$id, true, now()->addDays(60))) {
            return false;
        }

        $teacher = $license->teacher;
        $locale = $teacher->preferredLocale();
        $due = is_int($invoice['due_date'] ?? null) ? $invoice['due_date'] : now()->addDays(BuyClassLicense::INVOICE_DAYS)->getTimestamp();

        Mail::to($email)->locale($locale)->send(new ClassLicenseInvoiceMail(
            (string) $teacher->name,
            ClassLicenses::seatsEach(),
            Prices::format((int) ($invoice['amount_due'] ?? 0), (string) ($invoice['currency'] ?? 'usd'), $locale),
            Carbon::createFromTimestamp($due)->setTimezone($teacher->zone())->settings(['locale' => $locale])->isoFormat('LL'),
            $url,
            SendChoirInvoiceMail::metadata($invoice, 'organisation') ?? $license->organisation,
        ));

        return true;
    }
}
