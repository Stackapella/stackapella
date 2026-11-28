<?php

declare(strict_types=1);

// Plus's features, one list every page reads (App\Support\Site\PlusFeatures; Hillel's approved marketing review,
// 2026-11-22): marketing owns the words. Each item is [gain, fact] and its short name for the one-line form, in this
// order; `tracks` shows only while tracks_plus is on, `choir` only while own_choir is on, `together` only while plus_teams is on. :storage, :minutes and
// :songs are filled from config. Prices stay outside the list.
return [
    'items' => [
        // Only while tracks_plus is on (taking a part away is Plus): first, the plainest reason to pay.
        'tracks' => ['Take your part with you.', 'Your part louder, or the song without it, for every song in the library, as MP3 or WAV.'],
        'choir' => ['Your own AI choir.', 'Every part of a song sung by AI in a voice like yours: :minutes minutes a month, about :songs songs, each one yours to download.'],
        'together' => ['Start choir groups.', 'Invite friends to your songs, and give each singer in a group a part. Everyone you invite joins free.'],
        'storage' => ['Room for every take.', ':storage for your recordings.'],
        'stems' => ['Every part as its own file.', 'Each voice as its own audio file, and the mix as MP3.'],
        'private' => ['Unlimited private arrangements.', 'Shared by link or with your choir.'],
    ],
    // With choir seats on, a group starts free and its singers pay by the seat, so singing together isn't Plus's lead:
    // it comes last, as singing with friends, and Plus is also your seat in any choir group (seats.php's words).
    'together_seats_gain' => 'Sing with friends.',
    'together_seats' => 'Invite friends to sing on your songs, and they join free. Plus is also your seat in any choir group.',
    'short' => [
        'tracks' => 'practice tracks of every song to take with you',
        'choir' => 'about :songs songs a month in a voice like yours',
        'together' => 'singing together',
        'storage' => 'more storage',
        'stems' => 'each voice as its own file',
        'private' => 'private arrangements',
    ],
    'sentence' => 'Plus adds :list.',
    'and' => ' and ',
];
