<?php

declare(strict_types=1);

/*
 * A song's versions (Hillel, 2026-11-18, "One song, US/UK switch"): where the UK sings a carol to another tune or
 * harmony, that version is its own song file linked to the song (`versionOf`: {song, name}), and the song keeps one page
 * with a small switch. App\Support\Templates\SongVersions reads it.
 */
return [
    // The name a song's own file goes by beside its versions: the switch's first choice. "us" beside versions named for
    // where they're sung (`regions`: the UK's carols); beside a version in another language ("de", O Haupt voll Blut und
    // Wunden beside O Sacred Head), the song's own language, `language_base` (2026-12-10: "English / Deutsch", never
    // "US / DE").
    'base' => 'us',
    'regions' => ['us', 'uk'],
    'language_base' => 'en',

    // The versions people start on, by where they are (Cloudflare's country, read per request and never stored): the UK
    // and the Crown Dependencies, whose churches sing from the same books. Anyone may switch, and a pick is kept on the
    // device.
    'starts' => [
        'uk' => ['GB', 'IM', 'JE', 'GG'],
    ],
];
