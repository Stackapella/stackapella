<?php

declare(strict_types=1);

namespace App\Support\Site;

use App\Support\Pages\Prices;

/**
 * The flat choir plans' prices as the site says them (docs/plus-sales-plan.md section 1, Hillel 2026-11-28: Choir 25
 * and Choir 60 a year, larger on request), in a currency. For now these are the plan's dollar figures. Once
 * ai-backend's Prices::choirPlans lands, they come from the billing config through it, before choir_seats goes on.
 */
final class ChoirPlans
{
    /**
     * @return array{':choir25_price': string, ':choir60_price': string}
     */
    public static function prices(string $currency): array
    {
        return [
            ':choir25_price' => Prices::format(14900, $currency),
            ':choir60_price' => Prices::format(24900, $currency),
        ];
    }
}
