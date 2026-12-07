<?php

declare(strict_types=1);

namespace App\Actions\School;

use App\Actions\Counts\RecordCounts;
use App\Exceptions\Refusal;
use App\Models\CheckoutSession;
use App\Models\SchoolLicense;
use App\Models\SchoolTeacher;
use App\Models\User;
use App\Services\Billing\BillingGateway;
use App\Support\Billing\CheckoutCounts;
use App\Support\Billing\Withdrawal;
use App\Support\Gallery\Gallery;
use App\Support\Pages\Prices;
use App\Support\School\ClassLicenses;
use App\Support\Trust\TrustLevel;
use Illuminate\Validation\ValidationException;

/**
 * An approved teacher buys a class licence (docs/class-license-plan.md): by card through Stripe Checkout, or by invoice
 * or purchase order, as a choir plan is bought (the same gateway calls, with the licence's own subscription type).
 * Each licence is a new subscription: a teacher with three classes holds three.
 */
final class BuyClassLicense
{
    public const INVOICE_DAYS = 30;

    public function __construct(private readonly ClassLicenses $licenses, private readonly BillingGateway $gateway, private readonly TrustLevel $trust) {}

    /** school.licenses.checkout: the Checkout page's address. */
    public function checkout(User $teacher, string $currency, ?string $country, bool $startNowConsent): string
    {
        return CheckoutCounts::counted('school_class', function () use ($teacher, $currency, $country, $startNowConsent): string {
            $this->ready($teacher, $country, $startNowConsent);
            $this->closeOpen($teacher);
            $currency = self::currency($teacher, $currency);
            $license = new SchoolLicense(['method' => SchoolLicense::CARD, 'currency' => $currency]);
            $license->forceFill(['teacher_id' => $teacher->id])->save();

            $session = $this->gateway->choirCheckout(
                $teacher,
                $license->type(),
                ClassLicenses::price(),
                $currency,
                url('/settings/classes').'?licence=bought',
                url('/settings/classes').'?licence=cancelled',
                ['user' => $teacher->sqid(), 'license' => (string) $license->id, 'kind' => 'school_class'],
                self::terms($currency, $teacher),
            );
            $license->forceFill(['stripe_checkout_id' => $session['id']])->save();

            return $session['url'];
        });
    }

    /**
     * school.licenses.invoice: a licence by invoice or PO, holding from now, its invoice due in 30 days.
     *
     * @param  array{country?: string, postal_code?: string, line1?: string, city?: string}  $address
     */
    public function invoice(User $teacher, string $currency, ?string $country, bool $startNowConsent, string $billingEmail, ?string $po, array $address, ?string $organisation): SchoolLicense
    {
        return CheckoutCounts::counted('school_class', function () use ($teacher, $currency, $country, $startNowConsent, $billingEmail, $po, $address, $organisation): SchoolLicense {
            $this->ready($teacher, $country, $startNowConsent);
            $this->closeOpen($teacher);
            $currency = self::currency($teacher, $currency);
            $license = new SchoolLicense(['method' => SchoolLicense::INVOICE, 'currency' => $currency, 'organisation' => $organisation]);
            $license->forceFill(['teacher_id' => $teacher->id, 'invoice_due_at' => now()->addDays(self::INVOICE_DAYS)])->save();

            $this->gateway->choirInvoice($teacher, $license->type(), ClassLicenses::price(), $currency, $billingEmail, $po, self::INVOICE_DAYS,
                ['user' => $teacher->sqid(), 'license' => (string) $license->id, 'kind' => 'school_class'], $address, $organisation);
            app(RecordCounts::class)->server('class_license_invoice_requested', true, null);
            app(SchoolSaleEmail::class)->send('invoice', $license->load('teacher'), (int) config('billing.choir.class_amounts.'.$currency, 0), $license->id.':requested');

            return $license;
        });
    }

    /** The checks card and invoice share. */
    private function ready(User $teacher, ?string $country, bool $startNowConsent): void
    {
        if (! $this->licenses->on()) {
            throw new Refusal(404, 'not_found');
        }

        // Until Stripe is set up (a key and the licence's price).
        if ((string) config('cashier.secret') === '' || ClassLicenses::price() === '') {
            throw new Refusal(423, 'paused');
        }

        if ($this->trust->of($teacher) < TrustLevel::VERIFIED) {
            throw new Refusal(403, 'email_unverified');
        }

        Gallery::ensureAdult($teacher);

        // A teacher Admin has approved (docs/school-offer-plan.md), as for their codes.
        if (SchoolTeacher::query()->where('user_id', $teacher->id)->whereNotNull('approved_at')->doesntExist()) {
            throw new Refusal(403, 'school_not_approved');
        }

        if (Withdrawal::needsConsent($country) && ! $startNowConsent) {
            throw ValidationException::withMessages(['startNowConsent' => __('billing.start_now_consent_required')]);
        }
    }

    /**
     * A Checkout of theirs left open and unpaid is closed at Stripe, so the one licence can't be paid for twice (ai-voice,
     * 2026-12-07). One that's paid is a licence of its own: another bought after it goes through. Stripe closes one by
     * itself within a day, so only the day's are asked about, once each.
     */
    private function closeOpen(User $teacher): void
    {
        foreach (SchoolLicense::query()->where('teacher_id', $teacher->id)->whereNotNull('stripe_checkout_id')->where('created_at', '>', now()->subDay())->orderBy('id')->get() as $license) {
            $this->gateway->closeCheckout((string) $license->stripe_checkout_id);
            $license->forceFill(['stripe_checkout_id' => null])->save();
        }
    }

    /** Stripe ties a customer to its first currency (an earlier Checkout's, if any). */
    private static function currency(User $teacher, string $currency): string
    {
        $first = CheckoutSession::query()->where('user_id', $teacher->id)->whereNotNull('completed_at')->oldest('id')->value('currency');

        return is_string($first) ? $first : $currency;
    }

    /** What Stripe's Checkout page says above the button: up to 60 students, what it renews at, how to cancel. */
    private static function terms(string $currency, User $teacher): string
    {
        $locale = $teacher->locale ?: 'en';
        $price = Prices::format((int) config('billing.choir.class_amounts.'.$currency, 0), $currency, $locale);
        $tax = (bool) config('billing.choir.plan_amounts.'.$currency.'.tax_inclusive', true);

        return (string) __('billing.class_terms', [
            'students' => (string) ClassLicenses::seatsEach(),
            'price' => $tax ? $price : (string) __('billing.checkout_terms.plus_tax', ['price' => $price], $locale),
        ], $locale);
    }
}
