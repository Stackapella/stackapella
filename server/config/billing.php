<?php

declare(strict_types=1);

/*
|--------------------------------------------------------------------------
| Plus billing
|--------------------------------------------------------------------------
|
| docs/pricing-plan.md ("Prices", "At checkout") and docs/backend-plan.md D8: Stripe Checkout and
| the portal through Cashier, with Stripe Tax. Two Stripe prices (monthly and yearly), each with
| currency options for EUR and GBP; the amounts here are what the app shows before Checkout, and
| must match Stripe's. Prices include tax where the law expects it (EUR, GBP); USD adds it.
| Keys stay in env (STRIPE_KEY, STRIPE_SECRET, STRIPE_WEBHOOK_SECRET, read by Cashier's config).
|
*/

return [

    'prices' => [
        'month' => env('STRIPE_PRICE_MONTH'),
        'year' => env('STRIPE_PRICE_YEAR'),
    ],

    'amounts' => [
        'usd' => ['month' => 499, 'year' => 3999, 'tax_inclusive' => false],
        'eur' => ['month' => 499, 'year' => 3999, 'tax_inclusive' => true],
        'gbp' => ['month' => 449, 'year' => 3499, 'tax_inclusive' => true],
    ],

    // No free trial since 2026-11-21 (Hillel: "better to charge people from the start"): 0 turns
    // it off everywhere (Checkout starts paid, nothing offers one). Anyone already in one keeps it to
    // its end. Set above 0, the old trial comes back: yearly with a card for anyone who hasn't had
    // one; monthly without a card only from trust level 2 (Singer).
    'trial_days' => 0,
    'no_card_trial_level' => 2,

    // Plus through Stripe stops this many days after a failed payment's last retry, whatever Stripe
    // does with the subscription (the billing review, 2026-11-21).
    'past_due_grace_days' => 3,

    // How long a paid Checkout counts as "pending" until its subscription comes (one only started never does).
    'pending_minutes' => 30,

    // The 14-day offline grace for Plus songs (docs/operations-plan.md).
    'offline_days' => 14,

    // A card that had a trial: the notice lasts this long.
    'notice_days' => 7,

    // The EU, EEA and UK consent to start Plus at once (App\Support\Billing\Withdrawal): the
    // version of the words the app shows, moved on when the lawyer changes them.
    // 2 since 2026-11-26: marketing's words, after version 1's draft (a new number with every change of words).
    'start_now_consent_version' => 2,

    // Stripe's own "I agree to the terms" box on Checkout: on once the terms' address is set in
    // Stripe's settings (Stripe refuses it before).
    'terms_checkbox' => (bool) env('STRIPE_TERMS_CHECKBOX', false),

    // Choir plans (Hillel, 2026-11-28; docs/plus-sales-plan.md, behind choir_seats): Choir 25 and Choir 60, yearly, by
    // card or invoice, and the founding season. The amounts are what the app shows before Checkout and must match Stripe's.
    'choir' => [
        // How long a second purchase of one choir's plan waits for the first to be made, before it's told to try again.
        'buy_wait_seconds' => 10,
        // The flat choir plans (Hillel, 2026-11-28, docs/plus-sales-plan.md section 1; they replace per-singer seats): a
        // yearly Stripe price each, with Plus's currency options. What the app and site show must match Stripe's.
        'plans' => [
            'choir_25' => ['price' => env('STRIPE_PRICE_CHOIR_25'), 'singers' => 25],
            'choir_60' => ['price' => env('STRIPE_PRICE_CHOIR_60'), 'singers' => 60],
        ],
        // The school class licence, a class a year (docs/plus-sales-plan.md section 3; docs/class-license-plan.md): what the
        // site quotes and Checkout charges in each currency (tax as plan_amounts says, per currency), its Stripe price
        // ("School class licence", yearly, USD with EUR and GBP options), and the students a licence adds to the teacher's
        // seat allowance. Bought by the teacher behind class_license; sold by hand until then.
        'class_amounts' => ['usd' => 9900, 'eur' => 9900, 'gbp' => 8900],
        'class_price' => env('STRIPE_PRICE_SCHOOL_CLASS'),
        'class_seats' => 60,
        'plan_amounts' => [
            'usd' => ['choir_25' => 14900, 'choir_60' => 24900, 'tax_inclusive' => false],
            'eur' => ['choir_25' => 14900, 'choir_60' => 24900, 'tax_inclusive' => true],
            'gbp' => ['choir_25' => 12900, 'choir_60' => 21900, 'tax_inclusive' => true],
        ],
        // The founding season (Hillel's emails to 30 to 50 directors, docs/plus-sales-plan.md section 4): a one-time price,
        // invoiced from Admin; paid, the group is on Choir 60's limits until `until`.
        'founding' => [
            'price' => env('STRIPE_PRICE_FOUNDING'),
            'until' => '2027-06-30',
            'singers' => 60,
            'amounts' => [
                'usd' => ['amount' => 9900, 'tax_inclusive' => false],
                'eur' => ['amount' => 9900, 'tax_inclusive' => true],
                'gbp' => ['amount' => 8900, 'tax_inclusive' => true],
            ],
            'days_to_pay' => 30,
        ],
    ],

];
