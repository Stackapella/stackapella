<?php

declare(strict_types=1);

// The site's words while taking a library song's practice track away is paid (the tracks_plus switch, Hillel through
// ai-voice, 2026-11-28; docs/plus-sales-plan.md): hearing and playing every part stays free; taking a practice track
// with you (your part louder, or the song without it, MP3 or WAV) is free for your first song, then comes with Plus,
// or one song at a time, or a December pass. Laid over the words last, after teams.php and seats.php
// (App\Support\Site\Teams::words), keyed by the full key it changes and holding only what changes. Prices appear only
// where the page knows the visitor's currency (/pricing fills :song_price and :pass_price from Prices::tracks); Plus's
// own list says it too (plus.items.tracks).
return [
    // /pricing (InfoPagesController::pricing adds the row, fills its prices and adds the pass while it's on sale).
    'pages.pricing.lede' => 'Every course and every song is free to learn and to hear. Plus lets you take every part with you, and is for singers who record a lot or keep their arrangements private.',
    'pages.pricing.faq_free' => [1 => 'Yes. Every course and every song is free to learn and to hear, with no card and no time limit. Taking a practice track with you is free for your first song; after that it comes with Plus, or :song_price for one song.'],
    'pages.pricing.rows' => ['tracks' => ['Practice tracks to take with you', 'Your first song, then :song_price a song', 'Every song']],
    // A part page's search title: hearing it stays free, so the title says that, not a track to take.
    'site.song_part.title_learn' => ':title: Hear It Free',
    // The features page's Files to keep, the choir singers' page and the choir panel.
    'site.features.pages.share' => ['sections' => [2 => ['points' => [3 => 'Practice tracks of library songs to take with you: your first song free, then Plus or by the song']]]],
    'site.for.pages.choir-singers' => ['sections' => [1 => ['body' => 'Hear every part free on its song\'s page. To take a practice track with you, everything but your part or your part louder, your first song is free with an account; after that it comes with Plus, or one song at a time.']]],
    'site.teams.items' => [0 => [1 => 'Each part has a guide voice, in a key that fits and slower while it\'s new. Singers take their first song\'s practice tracks with them free, and every song with Plus.']],
    // Help: what Plus adds, and the practice track in Export.
    'pages.help.pages.plus-and-billing.sections' => [1 => [1 => [2 => 'MP3 export, practice tracks of every song to take with you, and each part on its own (stems).']]],
    'pages.help.pages.studio.sections' => [9 => [1 => [1 => '**Export**, at the top (in the More menu on a phone), makes a file. Under **What to export**, choose **The whole song**, a **Practice track** (one part louder, or left out, for learning it), or **Each part separately**, a ZIP of WAVs. A library song\'s practice track is free for your first song, then comes with Plus or by the song.']]],
    'pages.help.pages.sharing.sections' => [2 => [1 => [3 => 'A "Practice track" is for one part: "Everything but this part" to sing over, or "This part louder", with a click and a bar of count-in if you like. For a library song, your first song\'s practice tracks are free, then they come with Plus or by the song.']]],
    // Joined to the free answer on /pricing while the December pass is on sale (Prices::tracks' passUntil).
    'pages.pricing.faq_pass' => 'Or :pass_price for every song through December.',
];
