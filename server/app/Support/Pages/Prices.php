<?php

declare(strict_types=1);

namespace App\Support\Pages;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\App;
use NumberFormatter;

/**
 * Plus's prices as the public pages show them (docs/pricing-plan.md, "Prices"), in the visitor's
 * currency: pounds in the UK, euros in the euro area, dollars elsewhere (Cloudflare's country, or
 * the browser's language), or the one they picked (?currency=). From config/billing.php, so the
 * pages never say what Checkout won't charge.
 */
final class Prices
{
    public const CURRENCIES = ['usd', 'eur', 'gbp'];

    private const EURO_AREA = ['AT', 'BE', 'HR', 'CY', 'EE', 'FI', 'FR', 'DE', 'GR', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PT', 'SK', 'SI', 'ES'];

    private const SYMBOLS = ['usd' => '$', 'eur' => '€', 'gbp' => '£'];

    public static function currency(Request $request): string
    {
        $chosen = $request->query('currency');

        if (is_string($chosen) && in_array($chosen, self::CURRENCIES, true)) {
            return $chosen;
        }

        $country = strtoupper((string) $request->header('CF-IPCountry'));

        if ($country === '' || $country === 'XX') {
            $language = (string) $request->getPreferredLanguage();
            $country = strtoupper((string) (explode('_', str_replace('-', '_', $language))[1] ?? ''));
        }

        return match (true) {
            $country === 'GB' => 'gbp',
            in_array($country, self::EURO_AREA, true) => 'eur',
            default => 'usd',
        };
    }

    /**
     * A choir seat's yearly price in a currency, as the billing config says it (config/billing.php's choir amounts,
     * which must match Stripe's), written as the page's language writes prices; null where the currency has none.
     */
    public static function seat(string $currency): ?string
    {
        $cents = config('billing.choir.amounts.'.$currency.'.seat');

        return is_int($cents) ? self::format($cents, $currency) : null;
    }

    /**
     * The learning tracks one-offs in a currency (config/billing.php's tracks amounts, which must match Stripe's): one
     * song's tracks, and the December pass with its last day; null where the currency has none.
     *
     * @return array{currency: string, song: string, pass: string, passUntil: string, taxIncluded: bool}|null
     */
    public static function tracks(string $currency): ?array
    {
        $amounts = config('billing.tracks.amounts.'.$currency);

        if (! is_array($amounts) || ! is_int($amounts['song'] ?? null) || ! is_int($amounts['pass'] ?? null)) {
            return null;
        }

        return [
            'currency' => $currency,
            'song' => self::format($amounts['song'], $currency),
            'pass' => self::format($amounts['pass'], $currency),
            'passUntil' => (string) config('billing.tracks.pass_until'),
            'taxIncluded' => (bool) ($amounts['tax_inclusive'] ?? false),
        ];
    }

    /**
     * The flat choir plans' yearly prices in a currency (config/billing.php's choir plan_amounts, which must match
     * Stripe's), with each plan's singers; null where the currency has none.
     *
     * @return array{currency: string, choir25: string, choir60: string, choir25Singers: int, choir60Singers: int, taxIncluded: bool}|null
     */
    public static function choirPlans(string $currency, ?string $locale = null): ?array
    {
        $amounts = config('billing.choir.plan_amounts.'.$currency);

        if (! is_array($amounts) || ! is_int($amounts['choir_25'] ?? null) || ! is_int($amounts['choir_60'] ?? null)) {
            return null;
        }

        return [
            'currency' => $currency,
            'choir25' => self::format($amounts['choir_25'], $currency, $locale),
            'choir60' => self::format($amounts['choir_60'], $currency, $locale),
            'choir25Singers' => (int) config('billing.choir.plans.choir_25.singers'),
            'choir60Singers' => (int) config('billing.choir.plans.choir_60.singers'),
            'taxIncluded' => (bool) ($amounts['tax_inclusive'] ?? false),
        ];
    }

    /**
     * @return array{currency: string, month: string, year: string, yearAsMonth: string, taxIncluded: bool}
     */
    public static function of(string $currency): array
    {
        $amounts = (array) config('billing.amounts.'.$currency);

        return [
            'currency' => $currency,
            'month' => self::format((int) $amounts['month'], $currency),
            'year' => self::format((int) $amounts['year'], $currency),
            'yearAsMonth' => self::format(intdiv((int) $amounts['year'], 12), $currency),
            'taxIncluded' => (bool) $amounts['tax_inclusive'],
            // How much less a year costs than twelve months, in whole percent (the landing's switch).
            'saving' => (int) round(100 - (int) $amounts['year'] * 100 / max(1, 12 * (int) $amounts['month'])),
        ];
    }

    /** The school class license's yearly price in a currency (config billing.choir.class_amounts), US dollars' if none. */
    public static function schoolClass(string $currency): string
    {
        $amounts = (array) config('billing.choir.class_amounts');
        $cents = $amounts[$currency] ?? null;

        return is_int($cents) ? self::format($cents, $currency) : self::format((int) ($amounts['usd'] ?? 9900), 'usd');
    }

    /** A currency's sign alone ("$", "€", "£"), for /pricing's currency switch. */
    public static function symbol(string $currency): string
    {
        return self::SYMBOLS[$currency] ?? strtoupper($currency);
    }

    /**
     * A price as the page's language (or the given one, for an email) writes it: "$3.33" in English, "3,33 US$" and
     * "3,33 €" in Spanish (ICU). A whole amount has no cents, in every language: "$149", "149 US$" (ai-voice, 2026-11-30).
     */
    public static function format(int $cents, string $currency, ?string $locale = null): string
    {
        return self::local($cents, $currency, $locale) ?? self::SYMBOLS[$currency].number_format($cents / 100, $cents % 100 === 0 ? 0 : 2);
    }

    /** Any currency in the page's (or the given) language, or null in English (whose own forms the site keeps exactly). */
    public static function local(int $cents, string $currency, ?string $locale = null): ?string
    {
        $locale ??= App::getLocale();
        if ($locale === 'en' || ! class_exists(NumberFormatter::class)) {
            return null;
        }
        $formatter = new NumberFormatter($locale, NumberFormatter::CURRENCY);

        if ($cents % 100 === 0) {
            $formatter->setAttribute(NumberFormatter::FRACTION_DIGITS, 0);
        }
        $words = $formatter->formatCurrency($cents / 100, strtoupper($currency));
        if ($words === false) {
            return null;
        }

        // ICU writes pounds as "GBP" outside English ("129 GBP"); the sign reads as the other currencies' do ("129 £").
        return $currency === 'gbp' ? str_replace('GBP', '£', $words) : $words;
    }
}
