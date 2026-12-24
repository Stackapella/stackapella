<?php

declare(strict_types=1);

namespace App\Support\Billing;

use App\Actions\Billing\StartCheckout;
use App\Actions\Counts\RecordCounts;
use App\Exceptions\Refusal;
use Closure;
use Illuminate\Validation\ValidationException;
use Stripe\Exception\ExceptionInterface as StripeException;

/**
 * The Plus and seats checkouts' own anonymous daily counts (the coordinator, 2026-11-26: the funnel in Admin from now):
 * a Checkout started, and one refused, by why (the refusal's code, or `consent` for a missing EU start-now tick). Since
 * 2026-12-07 (Hillel's sales review), one that failed at Stripe (it refused, or couldn't be reached) by what was being
 * bought, and the app's: the Plus page opened by someone not on Plus, by where from, and Stripe's window not opening. Since
 * 2026-12-23, a Plus checkout started (checkout_from) and paid (plus_bought) by the moment that led to it, a day's total and
 * nothing of whose: whether a flight's video, say, brings anyone to Plus.
 */
final class CheckoutCounts
{
    public const KIND = ['plus', 'choir_25', 'choir_60', 'school_class'];

    public const REFUSED = ['paused', 'email_unverified', 'already_plus', 'consent', 'trial_used', 'checkout_pending', 'plan_active', 'too_many_singers', 'school_not_approved', 'invalid'];

    /**
     * Run a checkout, counting how it went.
     *
     * @template T
     *
     * @param  Closure(): T  $checkout
     * @param  string|null  $moment  what led to it, for Plus alone (StartCheckout::MOMENTS, or other)
     * @return T
     */
    public static function counted(string $kind, Closure $checkout, ?string $moment = null): mixed
    {
        try {
            $url = $checkout();
        } catch (Refusal $e) {
            self::count('checkout_refused:'.(in_array($e->refusalCode, self::REFUSED, true) ? $e->refusalCode : 'invalid'));
            self::count('checkout_refused:'.(in_array($kind, self::KIND, true) ? $kind : 'plus'));

            throw $e;
        } catch (ValidationException $e) {
            self::count('checkout_refused:'.(array_key_exists('startNowConsent', $e->errors()) ? 'consent' : 'invalid'));
            self::count('checkout_refused:'.(in_array($kind, self::KIND, true) ? $kind : 'plus'));

            throw $e;
        } catch (StripeException $e) {
            // Counted, and thrown on as it was: Sentry still gets it.
            self::count('checkout_failed:'.(in_array($kind, self::KIND, true) ? $kind : 'plus'));

            throw $e;
        }

        self::count('checkout_started:'.$kind);

        if ($moment !== null) {
            self::count('checkout_from:'.self::known($moment));
        }

        return $url;
    }

    /** A Plus Checkout paid, by what led to it: once, as it's marked done (CheckoutSession::paid). */
    public static function bought(string $moment): void
    {
        self::count('plus_bought:'.self::known($moment));
    }

    /** A moment we count: one from an older app, kept on its Checkout since, is `other`. */
    private static function known(string $moment): string
    {
        return in_array($moment, StartCheckout::MOMENTS, true) ? $moment : 'other';
    }

    /**
     * Where the Plus page is opened from: billing.checkout's moments, and `other` for one the app doesn't know.
     *
     * @return list<string>
     */
    public static function pageFrom(): array
    {
        return [...StartCheckout::MOMENTS, 'other'];
    }

    /**
     * What the app may count: the Plus page opened (plus_page_shown:<from>), and in the installed app Stripe's window not
     * opening (checkout_open:blocked) and the page's own link to it tapped (checkout_open:link).
     *
     * @return list<string>
     */
    public static function kinds(): array
    {
        return [...array_map(static fn (string $from): string => 'plus_page_shown:'.$from, self::pageFrom()), 'checkout_open:blocked', 'checkout_open:link'];
    }

    /**
     * @return list<string>
     */
    public static function serverKinds(): array
    {
        return [...array_map(static fn (string $k): string => 'checkout_started:'.$k, self::KIND), ...array_map(static fn (string $k): string => 'checkout_failed:'.$k, self::KIND), ...array_map(static fn (string $r): string => 'checkout_refused:'.$r, [...self::REFUSED, ...self::KIND]), ...array_map(static fn (string $m): string => 'checkout_from:'.$m, self::pageFrom()), ...array_map(static fn (string $m): string => 'plus_bought:'.$m, self::pageFrom())];
    }

    private static function count(string $kind): void
    {
        app(RecordCounts::class)->serverAmount($kind, 1);
    }
}
