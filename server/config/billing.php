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

    // How long a Checkout counts as "pending" without the webhook.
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

    // Learning tracks one-offs (Hillel, 2026-11-28, docs/plus-sales-plan.md; behind tracks_plus): after the first song's
    // practice tracks (free with an account), one song's every part, or the December pass until its last day. What the
    // app and the site show before Checkout, in each currency: they must match Stripe's prices.
    'tracks' => [
        'song_price' => env('STRIPE_PRICE_TRACKS_SONG'),
        'pass_price' => env('STRIPE_PRICE_TRACKS_DECEMBER'),
        // The pass's last day as the words say it, and the moment it ends: the end of that day, 2027-01-01 00:00 UTC
        // (sold, and taking tracks, only before then).
        'pass_until' => '2026-12-31',
        'pass_ends_at' => '2027-01-01T00:00:00Z',
        'amounts' => [
            'usd' => ['song' => 299, 'pass' => 499, 'tax_inclusive' => false],
            'eur' => ['song' => 299, 'pass' => 499, 'tax_inclusive' => true],
            'gbp' => ['song' => 249, 'pass' => 449, 'tax_inclusive' => true],
        ],
    ],
    // Choir seats (docs/choir-seats-plan.md; Hillel, 2026-11-18): every member of a choir group needs a seat, bought
    // by the group's leader, yearly, per seat, from 10 seats. A third Stripe price, "Choir seats" (per unit, yearly,
    // with the same currency options as Plus), made in Stripe by Hillel: unset, the seats Checkout is simply off.
    // The amounts are what the app shows before Checkout, and must match Stripe's.
    'choir' => [
        // The flat choir plans (Hillel, 2026-11-28, docs/plus-sales-plan.md section 1; they replace per-singer seats): a
        // yearly Stripe price each, with Plus's currency options. What the app and site show must match Stripe's.
        'plans' => [
            'choir_25' => ['price' => env('STRIPE_PRICE_CHOIR_25'), 'singers' => 25],
            'choir_60' => ['price' => env('STRIPE_PRICE_CHOIR_60'), 'singers' => 60],
        ],
        // The school class license, a class a year (docs/plus-sales-plan.md; sold by hand until its Stripe price is set):
        // what the site quotes, "about", in the visitor's currency.
        'class_amounts' => ['usd' => 9900, 'eur' => 9900, 'gbp' => 8900],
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
        'price' => env('STRIPE_PRICE_CHOIR'),
        'amounts' => [
            'usd' => ['seat' => 1500, 'tax_inclusive' => false],
            'eur' => ['seat' => 1500, 'tax_inclusive' => true],
            'gbp' => ['seat' => 1300, 'tax_inclusive' => true],
        ],
        // A pack is at least this many seats, and at most a group's members (config usage.group_members).
        'min_seats' => 10,
        // No choir trial (the coordinator for Hillel, 2026-11-21, matching "charged from the start"): 0 turns it off.
        // Above 0, the whole choir's days once a group: its first seats' trial, or from the day the switch went on for
        // a group made before it.
        'trial_days' => 0,
        // A group's seats move from one member to another at most this many times in 30 days, each move logged.
        'moves_a_month' => 3,
    ],

];
