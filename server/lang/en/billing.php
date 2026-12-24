<?php

declare(strict_types=1);

return [
    'return' => [
        'done_title' => 'You\'re on Plus',
        'done_body' => 'Thank you. Plus is on: room for every take, stems and MP3, private arrangements and singing together.',
        // By what led to it: the welcome email's own line for it (PlusWelcome::lineFor).
        'done_for' => 'Thank you. Plus is on. :what You can carry on where you were.',
        'waiting_title' => 'Still confirming...',
        'waiting_body' => 'Stripe is telling us about your payment; it takes a few seconds. You can go back to the app now: Plus turns on by itself.',
        'back' => 'Go back to the app',
    ],

    // Shown on Stripe's Checkout page, above the button (docs/pricing-plan.md, "At checkout").
    'checkout_terms' => [
        'renews' => 'Plus renews every :interval at :price until you cancel. Cancel online any time in Settings.',
        'trial' => 'Your free trial ends on :date. Then Plus renews every :interval at :price until you cancel. Cancel online any time in Settings, before :date to pay nothing.',
        'trial_no_card' => 'Your free trial ends on :date, and Plus ends with it unless you add a card in Settings. With a card, Plus renews every :interval at :price until you cancel. Cancel online any time in Settings.',
        'plus_tax' => ':price plus tax',
        'interval' => ['month' => 'month', 'year' => 'year'],
    ],

    'start_now_consent_required' => 'Please confirm that Plus should start now.',
    // On every Stripe receipt and invoice once agreed (a durable copy of the consent; Stripe allows 40 and 140 characters).
    'start_now_receipt_name' => 'Plus started at once',
    // The consent's words the app shows before Checkout (Plus and a choir's plan alike), at config
    // billing.start_now_consent_version: marketing's wording 2026-11-26 (Hillel: "Ship it"); the lawyer confirms.
    'start_now_words' => 'I want it to start now, and I understand that I lose my 14-day right to cancel for the time I\'ve already used.',
    'start_now_receipt' => 'On :date you asked for Plus to start at once and agreed that you lose the 14-day right to cancel for the time used.',

    // A choir's plan (docs/plus-sales-plan.md section 1), above Stripe's Checkout button: its own words, as a choir plan
    // is canceled from its group's page (Billing), never in Settings (the UX review's item 10, 2026-11-30).
    'choir_terms' => 'Your choir, up to :singers singers: :price a year, renewing until you cancel. Cancel online any time from your choir group\'s page, under Billing.',
    // The class licence's Checkout terms (docs/class-license-plan.md).
    'class_terms' => 'A class license, up to :students students: :price a year, renewing until you cancel. Cancel online any time from your class codes page, under Billing.',
];
