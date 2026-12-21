<?php

declare(strict_types=1);

/*
 * "Teaming up is Plus" (docs/pricing-plan.md, top section): what each page says while the plus_teams switch is on, keyed
 * by the full key it changes (App\Support\Site\Teams). Learning alone stays free; whoever starts a shared song or a choir
 * group needs Plus; everyone they invite joins free; listening stays free. Only the changed words are here: a list's item
 * by its index, a page's words by their keys.
 */
return [
    // The plan cards (landing and /pricing).
    'pages.landing.plans_free_list' => [3 => 'Join any song or choir group you\'re invited to'],
    'pages.landing.plans_choirs_link' => 'singers join free, and learning tracks for your choir',
    // The landing's questions.
    // /pricing.
    'pages.pricing.rows' => [
        'singers' => ['Inviting friends to sing on your songs', 'No', ':plus'],
        'groups' => ['Choir groups (18 and over)', 'Join free', 'Start and join'],
    ],
    // The choir question, the third since the trial question left (2026-11-21).
    'pages.pricing.faq' => [2 => [1 => 'Nothing for your singers: they join free. Starting the group takes Plus. We also make learning tracks of a choir\'s own songs, and your first song is free. See the page for choir directors.']],
    // Help.
    'pages.help.pages.plus-and-billing.sections' => [0 => [1 => [2 => 'Record every part of a library song and two parts on each song of your own, polish the mix, download the mixes of your first 3 songs, and share links and videos. You can join any song or choir group you\'re invited to; inviting friends to sing on your songs and starting a choir group take Plus, and everyone you invite joins free.']]],
    'pages.help.pages.groups.sections' => [0 => [1 => [0 => 'A choir director starts a choir group, sends the singers its link, shares songs, and says who sings which part. Starting a choir group takes Plus; every singer joins free.']]],
    // The choirs feature page.
    // Friends and family: inviting is Plus for whoever invites (the 2026-11-29 sync audit: the page never said so).
    'site.for.pages.friends-and-family' => ['sections' => [2 => ['body' => 'Inviting friends to sing on your song takes Plus, and everyone you invite joins free, with their own account from 13 years old. Up to 20 friends can sing on one song.']]],
    'site.features.pages.choirs' => [
        'description' => 'Directors share songs, give each singer a part, and see who has started and recorded it. Members learn at home with guide voices and join free. 18 and over.',
        'sections' => [2 => ['heading' => 'Members join free', 'body' => 'Starting a choir group takes Plus; every member joins free. Each member learns the group\'s songs at home with a free account.']],
    ],
    // The landing's together section.
    'site.teams.items' => [2 => [1 => 'Start one with Plus and your singers join free: share songs with your choir, give each singer a part, and see who has started and who has recorded it. You never see their recordings or contact details. For singers 18 and over.']],
    // The carols page.
    'site.carols.choirs_body' => 'Start a choir group with Plus and your singers join free: one link brings them in, you give each their part, and you see who has started and recorded it before rehearsal.',
    // For choir directors.
    'site.for.pages.choir-directors' => ['faq' => [0 => [1 => 'Your first song\'s learning tracks are free, and your singers never pay: they join your group free. Starting the group takes Plus.']]],
    // The compare pages' "Is Stackapella free?" (each page's third question), the same answer on every page.
    'site.compare.pages.howli' => ['faq' => [2 => [1 => 'Yes: every course and every song in the library, with a free account, and unlimited workouts, your history, and joining any song or choir group you\'re invited to. Plus, for :price_month a month or :price_year a year, lets you invite friends to sing and start choir groups, and adds learning tracks of every song to take with you, more storage, MP3 and stems, and unlimited private arrangements.']]],
    'site.compare.pages.harmony-helper' => ['faq' => [2 => [1 => 'Yes: every course and every song in the library, with a free account, and unlimited workouts, your history, and joining any song or choir group you\'re invited to. Plus, for :price_month a month or :price_year a year, lets you invite friends to sing and start choir groups, and adds learning tracks of every song to take with you, more storage, MP3 and stems, and unlimited private arrangements.']]],
    'site.compare.pages.sing-harmonies' => ['faq' => [2 => [1 => 'Yes: every course and every song in the library, with a free account, and unlimited workouts, your history, and joining any song or choir group you\'re invited to. Plus, for :price_month a month or :price_year a year, lets you invite friends to sing and start choir groups, and adds learning tracks of every song to take with you, more storage, MP3 and stems, and unlimited private arrangements.']]],
    'site.compare.pages.acapella' => ['faq' => [2 => [1 => 'Yes: every course and every song in the library, with a free account, and unlimited workouts, your history, and joining any song or choir group you\'re invited to. Plus, for :price_month a month or :price_year a year, lets you invite friends to sing and start choir groups, and adds learning tracks of every song to take with you, more storage, MP3 and stems, and unlimited private arrangements.']]],
    'site.compare.pages.yousician' => ['faq' => [2 => [1 => 'Yes: every course and every song in the library, with a free account, and unlimited workouts, your history, and joining any song or choir group you\'re invited to. Plus, for :price_month a month or :price_year a year, lets you invite friends to sing and start choir groups, and adds learning tracks of every song to take with you, more storage, MP3 and stems, and unlimited private arrangements.']]],
    'site.compare.pages.smule' => ['faq' => [2 => [1 => 'Yes: every course and every song in the library, with a free account, and unlimited workouts, your history, and joining any song or choir group you\'re invited to. Plus, for :price_month a month or :price_year a year, lets you invite friends to sing and start choir groups, and adds learning tracks of every song to take with you, more storage, MP3 and stems, and unlimited private arrangements.']]],
    'site.compare.pages.choirmate' => ['faq' => [2 => [1 => 'Yes: every course and every song in the library, with a free account, and unlimited workouts, your history, and joining any song or choir group you\'re invited to. Plus, for :price_month a month or :price_year a year, lets you invite friends to sing and start choir groups, and adds learning tracks of every song to take with you, more storage, MP3 and stems, and unlimited private arrangements.']]],
    'site.compare.pages.cyberbass-and-choralia' => ['faq' => [2 => [1 => 'Yes: every course and every song in the library, with a free account, and unlimited workouts, your history, and joining any song or choir group you\'re invited to. Plus, for :price_month a month or :price_year a year, lets you invite friends to sing and start choir groups, and adds learning tracks of every song to take with you, more storage, MP3 and stems, and unlimited private arrangements.']]],
    // /pricing's lede and choir callout (the blueprint).
    'pages.pricing.lede' => 'Every course and every song is free to learn. Plus is for singers who record a lot, keep their arrangements private, or start a choir group.',
    'pages.pricing.choir_callout' => 'Leading a choir? Your singers join free. Starting the group takes Plus, and your first song\'s learning tracks are on us.',
    // For choir directors (the new page): starting a group takes Plus.
    'site.for_directors.note' => 'Starting a choir group takes Plus. Your singers join free.',
    'site.for_directors.steps' => [0 => [1 => 'Starting a choir group takes Plus. Choir groups are for singers 18 and over.']],
    'site.for_directors.faq' => [0 => [1 => 'Your singers never pay. Starting the group takes Plus, and your first song\'s learning tracks are free.']],
    // Who it's for's question about a whole choir (ai-marketing, 2026-11-26).
    'site.for.index.faq' => ['whole_choir' => [1 => 'Yes. Start a choir group with Plus and invite your singers by link; they join free with a free account. Give each singer a part and see who has started and who has recorded it. Choir groups are for singers 18 and over.']],
    // Who it's for's directors band, its cost line (ai-marketing, 2026-11-26), as whole_choir says it.
    'site.for.index.cards' => ['choir-directors' => ['cost' => 'Starting a choir group takes Plus. Singers join free, and your first song\'s tracks are free.']],
];
