<?php

declare(strict_types=1);

// Plus's features, one list every page reads (App\Support\Site\PlusFeatures; Hillel's approved marketing review,
// 2026-11-22): marketing owns the words. Each item is [label, line, fact], Hillel's Plus page design (2026-12-07): the app's
// tiles show the three (web/locales' plus.page, the same words); the site says the label in bold, then the line and the fact
// as sentences. Then its short name for the one-line form. In this order; `parts` shows only while part_limit is on (it leads:
// docs/plus-value-plan.md, "What Plus's page says"), `tracks` shows only while tracks_plus is on, `choir` only while own_choir is on, `flights` only while fly_song and flight_shares are, `together` only while plus_teams is on. :storage, :minutes and
// :songs are filled from config. Prices stay outside the list.
return [
    'items' => [
        // Only while part_limit is on (2 parts on your own songs, then Plus): the plan's lead after wave 1.
        'parts' => ['Unlimited parts', 'Stack every harmony on your own songs', 'Two are free on each song of your own. Library songs and lessons are never limited.'],
        // Only while tracks_plus is on (taking a part away is Plus): first, the plainest reason to pay.
        'tracks' => ['Learning tracks', 'Every song, your way', 'Your part louder, or the song without it, to download as MP3 or WAV.'],
        // The grid video's HD and no mark (docs/plus-value-plan.md, feature 4); the 720p one is free.
        'video' => ['Grid videos of your songs', 'Every part on screen, in HD', 'A tile for each part, lit as it sings, with no mark. Free in 720p with our small mark.'],
        // Fly the Song's, while it's open and flights are shared (fly_song, flight_shares): an account's first video free, and
        // friends singing with a flight (its sharer's Plus). Never in the one-line form: a flight means nothing out of the game.
        'flights' => ['Fly the Song', 'Every flight as a video, to post anywhere', 'Your first one is free. Friends can sing with your flights too, free for them.'],
        'choir' => ['AI choir', 'Every part, in a voice like yours', ':minutes minutes a month, about :songs songs, yours to download.'],
        'together' => ['Choir groups', 'Sing together, free for them', 'Invite friends to your songs, and give each singer in a group a part.'],
        'mixes' => ['Mixes', 'Every song you make, to keep', 'Download each one as MP3 or WAV. Your first 3 are free.'],
        'storage' => ['Storage', ':storage for all your takes', 'Your recordings, saved to your account.'],
        'stems' => ['Separate parts', 'Every part as its own file', 'All in one ZIP.'],
        'private' => ['Private arrangements', 'As many as you like', 'Shared by link or with your choir.'],
        // The small extras, last (docs/plus-value-plan.md, feature 11): in the lists, never in the one-line form (no short
        // name). `early` shows only while a feature is in early access, so it's never a promise of nothing.
        'badge' => ['Plus badge', 'A small Plus by your name', 'On the page of each song you share. Turn it off any time.'],
        'early' => ['Early access', 'New features before everyone', 'Turn it on in Settings, and tell us what you think.'],
    ],
    // With choir_seats on, a choir group runs on its own yearly plan (seats.php's words), so singing together isn't Plus's
    // lead: it comes last, as singing with friends.
    // No "they don't need Plus": a private arrangement shared with them does (plus_private).
    'together_seats' => ['Friends', 'Sing together, free for them', 'Invite friends to sing on your songs.'],
    'together_seats_short' => 'singing with friends',
    'short' => [
        'parts' => 'unlimited parts on your own songs',
        'tracks' => 'learning tracks of every song to take with you',
        'video' => 'grid videos in HD',
        'choir' => 'about :songs songs a month in a voice like yours',
        'together' => 'singing together',
        'mixes' => 'every mix to download',
        'storage' => 'more storage',
        'stems' => 'each part as its own file',
        'private' => 'private arrangements',
    ],
    'sentence' => 'Plus adds :list.',
    'and' => ' and ',
];
