<?php

declare(strict_types=1);

namespace App\Support\Ops;

use App\Support\Groups\ChoirPlans;
use App\Support\School\ClassLicenses;
use Laravel\Cashier\Cashier;
use Throwable;

/**
 * The choir plans' Stripe prices against config (docs/choir-plans-go-live.md): each set, active, yearly, USD at
 * billing.choir.plan_amounts with its tax behaviour, and the EUR and GBP options at theirs. It only reads from Stripe.
 * A problem names the plan and the field ("choir_60: GBP option 21900 expected, none set"), never a key.
 */
final class ChoirPrices
{
    public function __construct(private readonly ClassLicenses $licences) {}

    public function check(): Check
    {
        $label = 'Choir plan prices';
        $ids = [];

        foreach (ChoirPlans::PLANS as $plan) {
            $ids[$plan] = (string) config('billing.choir.plans.'.$plan.'.price');
        }

        // The founding season's one-time price (Admin's invoice), checked beside them.
        $ids['founding'] = (string) config('billing.choir.founding.price');
        // The school class licence's yearly price (docs/class-license-plan.md).
        $ids['school_class'] = (string) config('billing.choir.class_price');

        // What a missing price blocks, named one by one (ai-voice, 2026-12-01: "Not set: founding" once said choir plans
        // couldn't be bought while both of theirs passed). The prices that are set are still checked against Stripe.
        $unset = array_keys(array_filter($ids, static fn (string $id): bool => $id === ''));
        // The class licence's price is needed only once teachers can buy one (ai-voice, 2026-12-03: "Not set:
        // school_class" emailed Hillel while class_license was off). Unset then, it passes and says why.
        $idle = '';

        if (in_array('school_class', $unset, true) && ! $this->licences->on()) {
            $unset = array_values(array_diff($unset, ['school_class']));
            $idle = ' Not set: school_class, not needed while class_license is off.';
        }

        $problems = [];

        foreach (array_filter($ids, static fn (string $id): bool => $id !== '') as $plan => $id) {
            array_push($problems, ...$this->problems($plan, $id));
        }

        if ($problems !== []) {
            return new Check('payments', 'choir_prices', $label, Check::FAIL, implode('; ', $problems).'.'.($unset === [] ? '' : ' '.self::unset($unset)).$idle,
                'Fix the price in Stripe, or billing.choir.plan_amounts if the price is right (docs/choir-plans-go-live.md).');
        }

        if ($unset !== []) {
            return new Check('payments', 'choir_prices', $label, Check::WARN, self::unset($unset).$idle, 'Set '.implode(' and ', array_map(static fn (string $plan): string => self::ENV[$plan], $unset)).' (docs/choir-plans-go-live.md).');
        }

        if ($idle !== '') {
            return Check::pass('payments', 'choir_prices', $label, 'Choir 25, Choir 60 and the founding season match config: amounts in USD, EUR and GBP, how often, and their tax behaviour.'.$idle);
        }

        return Check::pass('payments', 'choir_prices', $label, 'Choir 25, Choir 60, the founding season and the class licence match config: amounts in USD, EUR and GBP, how often, and their tax behaviour.');
    }

    /** Each price's setting. */
    private const ENV = ['choir_25' => 'STRIPE_PRICE_CHOIR_25', 'choir_60' => 'STRIPE_PRICE_CHOIR_60', 'founding' => 'STRIPE_PRICE_FOUNDING', 'school_class' => 'STRIPE_PRICE_SCHOOL_CLASS'];

    /**
     * "Not set: founding. The founding season's invoice stays hidden in Admin until STRIPE_PRICE_FOUNDING is set.", and for
     * a choir plan's own price, that directors can't choose it (and choir_seats shouldn't go on) until it is.
     *
     * @param  list<string>  $unset
     */
    private static function unset(array $unset): string
    {
        $plans = array_values(array_intersect($unset, ChoirPlans::PLANS));
        $said = ['Not set: '.implode(', ', $unset).'.'];

        if ($plans !== []) {
            $names = implode(' or ', array_map(static fn (string $plan): string => $plan === 'choir_25' ? 'Choir 25' : 'Choir 60', $plans));
            $said[] = "Directors can't choose {$names} (and choir_seats shouldn't go on) until ".implode(' and ', array_map(static fn (string $plan): string => self::ENV[$plan], $plans)).(count($plans) > 1 ? ' are' : ' is').' set.';
        }

        if (in_array('founding', $unset, true)) {
            $said[] = "The founding season's invoice stays hidden in Admin until STRIPE_PRICE_FOUNDING is set.";
        }

        if (in_array('school_class', $unset, true)) {
            $said[] = "Teachers can't buy a class licence (and class_license shouldn't go on) until STRIPE_PRICE_SCHOOL_CLASS is set.";
        }

        return implode(' ', $said);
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

        $amounts = match ($plan) {
            'founding' => self::founding(),
            'school_class' => self::schoolClass(),
            default => (array) config('billing.choir.plan_amounts'),
        };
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
     * The class licence's amounts in plan_amounts' shape (a currency's amount under "school_class", its tax as the plans').
     *
     * @return array<string, array<string, int|bool>>
     */
    private static function schoolClass(): array
    {
        $out = [];

        foreach ((array) config('billing.choir.class_amounts') as $currency => $cents) {
            $out[(string) $currency] = ['school_class' => (int) $cents, 'tax_inclusive' => (bool) config('billing.choir.plan_amounts.'.$currency.'.tax_inclusive', false)];
        }

        return $out;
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
