<?php

declare(strict_types=1);

namespace App\Support\Site;

use App\Support\Pages\Prices;

/**
 * The flat choir plans' prices as the site says them (docs/plus-sales-plan.md section 1, Hillel 2026-11-28: Choir 25
 * and Choir 60 a year, larger on request), in a currency: the billing config's, through Prices::choirPlans, so a
 * page never says what Stripe won't charge (pounds are £129 and £219, not the dollar figures).
 */
final class ChoirPlans
{
    /**
     * @return array{':choir25_price': string, ':choir60_price': string}
     */
    public static function prices(string $currency): array
    {
        $prices = Prices::choirPlans($currency) ?? Prices::choirPlans('usd');

        return [
            ':choir25_price' => $prices['choir25'] ?? '',
            ':choir60_price' => $prices['choir60'] ?? '',
        ];
    }
}
