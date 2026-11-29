<?php

declare(strict_types=1);

// The site's words while taking a library song's learning track away is paid (the tracks_plus switch, Hillel through
// ai-voice, 2026-11-28; docs/plus-sales-plan.md): hearing and playing every part stays free; taking a learning track
// with you (your part louder, or the song without it, MP3 or WAV) is free for your first song with an account, then
// comes with Plus. There's no single-song price or pass (Hillel, 2026-11-28, later the same day). Laid over the words
// last, after teams.php and seats.php (App\Support\Site\Teams::words), keyed by the full key it changes and holding only
// what changes; Plus's own list says it too (plus.items.tracks).
return [
    // /pricing (InfoPagesController::pricing puts the row first in Share and export).
    'pages.pricing.lede' => 'Every course and every song is free to learn and to hear. Plus lets you take every part with you, and is for singers who record a lot or keep their arrangements private.',
    // While starting a choir group is Plus too (plus_teams on, choir_seats off), the lede keeps saying so.
    'with_teams' => [
        'pages.pricing.lede' => 'Every course and every song is free to learn and to hear. Plus lets you take every part with you, and is for singers who record a lot, keep their arrangements private, or start a choir group.',
    ],
    'pages.pricing.faq_free' => [1 => 'Yes. Every course and every song is free to learn and to hear, with no card and no time limit. Taking a learning track with you is free for your first song with an account; after that it comes with Plus.'],
    'pages.pricing.rows' => ['tracks' => ['Learning tracks to take with you', 'Your first song, with an account', 'Every song']],
    // The home page's free question: Plus isn't only for what you make any more.
    'pages.landing.faq' => ['free' => [1 => 'Yes. Every course and every song is free to learn and to hear, with no card and no time limit. Plus, :price_month a month or :price_year a year, lets you take every part with you and is for what you make.']],
    // A part page's search title: hearing it stays free, so the title says that, not a track to take.
    'site.song_part.title_learn' => ':title: Hear It Free',
    // The features page's Files to keep, the choir singers' page and the choir panel.
    'site.features.pages.share' => ['sections' => [2 => ['points' => [3 => 'Learning tracks of library songs to take with you: your first song free with an account, then Plus']]]],
    'site.for.pages.choir-singers' => ['sections' => [2 => ['body' => 'Hear every part free on its song\'s page. To take a learning track with you, everything but your part or your part louder, your first song is free with an account; after that it comes with Plus.']]],
    'site.teams.items' => [0 => [1 => 'Each part has a guide voice, in a key that fits and slower while it\'s new. Singers take their first song\'s learning tracks with them free, and every song with Plus.']],
    // Help: what Plus adds, and the learning track in Export.
    'pages.help.pages.plus-and-billing.sections' => [1 => [1 => [0 => 'Plus lets you take every song\'s learning tracks with you, and is for working with what you make. Learning stays free.', 2 => 'Every song\'s mix to download, learning tracks of every song to take with you, and each part on its own (stems).']]],
    'pages.help.pages.studio.sections' => [9 => [1 => [1 => '**Export**, at the top (in the More menu on a phone), makes a file. Under **What to export**, choose the **Mix**, a **Learning track** (one part louder, left out, in one ear or on its own, for learning it), **Learning tracks for every part** (each part louder and without it, in one ZIP) or **Each part on its own**, a ZIP of WAVs. A library song\'s learning tracks are free for your first song with an account, then come with Plus.']]],
    'pages.help.pages.sharing.sections' => [2 => [1 => [3 => 'A "Learning track" is for one part: "Everything but this part" to sing over, "This part louder", "Split ears" (your part in one ear) or "This part alone", with a click and a bar of count-in if you like. For a library song, your first song\'s learning tracks are free with an account, then they come with Plus.']]],
    // The directors' page: the tracks pack (Export's Learning tracks for every part) is a learning track too.
    'site.for_directors.faq' => [4 => [1 => 'Yes. Open a library song in the app, choose Export, then Learning tracks for every part: each part louder and each part left out, in one ZIP to send round your choir. Your first song\'s are free with an account, then every song\'s come with Plus.']],
];
