<?php

declare(strict_types=1);

namespace App\Support\Ops;

use App\Support\Groups\ChoirPlans;
use Laravel\Cashier\Cashier;
use Throwable;

/**
 * The choir plans' Stripe prices against config (docs/choir-plans-go-live.md): each set, active, yearly, USD at
 * billing.choir.plan_amounts with its tax behaviour, and the EUR and GBP options at theirs. It only reads from Stripe.
 * A problem names the plan and the field ("choir_60: GBP option 21900 expected, none set"), never a key.
 */
final class ChoirPrices
{
    public function check(): Check
    {
        $label = 'Choir plan prices';
        $ids = [];

        foreach (ChoirPlans::PLANS as $plan) {
            $ids[$plan] = (string) config('billing.choir.plans.'.$plan.'.price');
        }

        // The founding season's one-time price (Admin's invoice), checked beside them.
        $ids['founding'] = (string) config('billing.choir.founding.price');

        if (in_array('', $ids, true)) {
            $unset = implode(', ', array_keys(array_filter($ids, static fn (string $id): bool => $id === '')));

            return new Check('payments', 'choir_prices', $label, Check::WARN, "Not set: {$unset}. Choir plans or the founding season can't be bought (choir_seats stays off until they are).", 'Set STRIPE_PRICE_CHOIR_25, STRIPE_PRICE_CHOIR_60 and STRIPE_PRICE_FOUNDING (docs/choir-plans-go-live.md).');
        }

        $problems = [];

        foreach ($ids as $plan => $id) {
            array_push($problems, ...$this->problems($plan, $id));
        }

        return $problems === []
            ? Check::pass('payments', 'choir_prices', $label, 'Choir 25, Choir 60 and the founding season match config: amounts in USD, EUR and GBP, how often, and their tax behaviour.')
            : new Check('payments', 'choir_prices', $label, Check::FAIL, implode('; ', $problems).'.', 'Fix the price in Stripe, or billing.choir.plan_amounts if the price is right (docs/choir-plans-go-live.md).');
    }

    /**
     * @return list<string>
     */
    private function problems(string $plan, string $id): array
    {
        try {
            $price = Cashier::stripe()->prices->retrieve($id, ['expand' => ['currency_options']]);
        } catch (Throwable) {
            return ["{$plan}: Stripe can't find its price"];
        }

        $problems = [];

        if ($price->active !== true) {
            $problems[] = "{$plan}: the price isn't active";
        }

        if ($plan === 'founding' ? $price->type !== 'one_time' : ($price->recurring->interval ?? null) !== 'year') {
            $problems[] = $plan === 'founding' ? "{$plan}: not one-time" : "{$plan}: not yearly";
        }

        $amounts = $plan === 'founding' ? self::founding() : (array) config('billing.choir.plan_amounts');
        $usd = (array) ($amounts['usd'] ?? []);

        if ($price->currency !== 'usd' || $price->unit_amount !== (int) ($usd[$plan] ?? 0)) {
            $problems[] = "{$plan}: USD ".(int) ($usd[$plan] ?? 0).' expected, '.($price->currency !== 'usd' ? 'its currency is '.strtoupper((string) $price->currency) : 'it is '.(int) $price->unit_amount);
        }

        if (($price->tax_behavior ?? null) !== (($usd['tax_inclusive'] ?? false) ? 'inclusive' : 'exclusive')) {
            $problems[] = "{$plan}: USD tax behaviour ".(($usd['tax_inclusive'] ?? false) ? 'inclusive' : 'exclusive').' expected';
        }

        $options = $price->currency_options?->toArray() ?? [];

        foreach (['eur', 'gbp'] as $currency) {
            $want = (array) ($amounts[$currency] ?? []);
            $expected = (int) ($want[$plan] ?? 0);
            $option = (array) ($options[$currency] ?? []);

            if ($option === []) {
                $problems[] = "{$plan}: ".strtoupper($currency)." option {$expected} expected, none set";

                continue;
            }

            if ((int) ($option['unit_amount'] ?? 0) !== $expected) {
                $problems[] = "{$plan}: ".strtoupper($currency)." option {$expected} expected, it is ".(int) ($option['unit_amount'] ?? 0);
            }

            if (($option['tax_behavior'] ?? null) !== (($want['tax_inclusive'] ?? false) ? 'inclusive' : 'exclusive')) {
                $problems[] = "{$plan}: ".strtoupper($currency).' tax behaviour '.(($want['tax_inclusive'] ?? false) ? 'inclusive' : 'exclusive').' expected';
            }
        }

        return $problems;
    }

    /**
     * The founding season's amounts in plan_amounts' shape (a currency's amount under the key "founding").
     *
     * @return array<string, array<string, int|bool>>
     */
    private static function founding(): array
    {
        $out = [];

        foreach ((array) config('billing.choir.founding.amounts') as $currency => $row) {
            $row = (array) $row;
            $out[(string) $currency] = ['founding' => (int) ($row['amount'] ?? 0), 'tax_inclusive' => (bool) ($row['tax_inclusive'] ?? false)];
        }

        return $out;
    }
}
