<?php

declare(strict_types=1);

/*
|--------------------------------------------------------------------------
| Hear yourself as a choir (docs/ai-voices-build-plan.md, track B phase 3, behind own_choir)
|--------------------------------------------------------------------------
|
| The pricing Hillel is to set (proposed: one free song, 20 a month with Plus, a daily cap of 5), the clip's length,
| and the worker's claim. A failed song gives its place back.
|
*/

return [
    'free_songs' => 1,
    // The GPU review (2026-11-21): paid Plus counts part-minutes (each part's length, summed), Plus not paid for (a
    // trial, a school code, a coach, a grant) a few songs, each over a rolling 30 days from when a song reached the
    // renderer. Hillel sets the numbers; these are the review's defaults.
    'plus_minutes' => 60,
    'comped_songs' => 3,
    // Where dots in an address's name make no new address (one mailbox): the first is the one they're counted as.
    'dotless_domains' => ['gmail.com', 'googlemail.com'],
    'window_days' => 30,
    'daily' => 5,

    // The tune every choir clip sings, whatever song is being made (Hillel, 2026-11-23: "let's go with Happy Birthday"):
    // voice-capture, a hidden one-part template (Happy Birthday once, then For He's a Jolly Good Fellow once, about 30
    // seconds), listed nowhere; a singer may sing the song's own tune instead.
    'clip_template' => 'voice-capture',
    // Twinkle is a first flight of Fly the Song (2026-12-23): five of its six lines, 30 seconds. While it's hidden in the library it's
    // listed for staff alone (ClipTune::songs).
    // The tunes a singer may choose for their clip (Hillel, 2026-11-23), in the order shown, voice-capture (shown as Happy
    // Birthday) first, each with the beat it stops on (a phrase start, about 30 seconds in; null: the whole tune).
    'clip_templates' => ['voice-capture' => null, 'silent-night' => 36, 'amazing-grace' => 36, 'joy-to-the-world' => 63, 'twinkle-twinkle-little-star' => 40],
    // The free song is the song they sang (Hillel, 2026-11-23: "more expected"): each clip tune's song, itself unless
    // named here.
    'clip_songs' => ['voice-capture' => 'happy-birthday'],
    // The slow tunes, which make a voice that sounds less robotic than Happy Birthday's quick one (Hillel, 2026-11-28),
    // and the one offered first, all year: Amazing Grace (Hillel, 2026-11-28, with guided capture's two choices).
    'clip_slow' => ['silent-night', 'amazing-grace'],
    'clip_recommended' => 'amazing-grace',
    // A clip tune whose first section is a whole song: that stretch is the song's lead, the song moved by keyShift
    // semitones to the key it's in there (voice-capture's Happy Birthday is in F, the song in G; 2026-11-23).
    'clip_leads' => ['voice-capture' => ['song' => 'happy-birthday', 'beats' => 25, 'keyShift' => -2]],
    // Across everyone, part-minutes rendered a day: past it, new songs wait for tomorrow and the admins are told once.
    'daily_part_minutes' => 600,
    // A remake at fine quality (64 steps) costs its real GPU time: 1.92x measured, rounded (Hillel, 2026-11-23: "make
    // sure limits align with our costs").
    'fine_factor' => 2.0,
    // What a GPU second costs us, in US dollars (Modal's A10: about 57 s for a 63 s part, about 2 cents; voices,
    // 2026-11-23), for Admin > Choir's month.
    'gpu_cost_per_second' => 0.00035,
    // An own song's singing across all its parts, at most (so one song fits one claim).
    'max_total_seconds' => 1200,
    // A claim kept alive by the worker (worker.choir.jobs.extend) never lasts past this from when it was claimed.
    'claim_limit_minutes' => 60,
    // A made song's full-quality links for Download (ownChoir.requests.download).
    'download_minutes' => 5,
    // A choir with friends (docs/choir-together-plan.md): the coordinator's defaults until Hillel confirms them
    // (2026-11-22). Friends a song can have (never more than its parts minus one), an invite's days, invites an
    // account makes a day, and choirs one person joins a day.
    'together' => [
        'free_friends' => 1,
        'plus_friends' => 7,
        'invite_days' => 14,
        'invites_a_day' => 30,
        'joins_a_day' => 5,
    ],
    'clip_min_seconds' => 5,
    // The voice-capture tune is about 31 seconds, with a lead-in and a tail about 32.5 (2026-11-23).
    'clip_max_seconds' => 35,
    'claim_minutes' => 20,
    'max_tries' => 3,
    // How long a ready part's private link lasts (the app keeps the part to play offline).
    'link_minutes' => 120,
    // A kept voice is deleted after this many months unused (Hillel's 12; the lawyer confirms the period).
    'voice_months' => 12,
    // A prepared reference's metadata, at most (the renderer's own JSON).
    'meta_bytes' => 65536,
    // What one song may cost the renderer (the security review): its parts at most, and each part's length in seconds.
    'max_parts' => 8,
    'max_part_seconds' => 300,
    // What an unusable take's measures say about fixing it (OwnChoir::failureHints; worker.choir.jobs.finish's
    // detailNumbers, signed margins: the measure less its threshold, negative missed). The singer's app shows the hint,
    // never the numbers (ai-modal, 2026-11-23): near passing, or noise with quiet singing (louder or closer may fix it).
    // The choir gallery (docs/choir-gallery-plan.md): the sheet's version (a new wording is a new number), and the limits.
    'gallery' => ['consent_version' => 1, 'adds_a_day' => 3, 'live' => 20],
    'failure_hints' => [
        ['detail' => 'noisy', 'hint' => 'near', 'measure' => 'noiseMargin', 'atLeast' => -6.0],
        // Sung quietly beside the room: below about -26 dBFS (Hillel's own take, 2026-12-20, sang at -29.5 and was told only
        // the room was noisy; his "do both choir fixes"), singing closer or louder is the fix to say.
        ['detail' => 'noisy', 'hint' => 'quietSinger', 'measure' => 'levelDb', 'below' => -26.0],
        ['detail' => 'quiet', 'hint' => 'near', 'measure' => 'levelMargin', 'atLeast' => -5.0],
        ['detail' => 'notes', 'hint' => 'near', 'measure' => 'fitMargin', 'atLeast' => -0.10],
        // Sung in another key, or drifting from one, with no starting note to hold to (ai-modal, 2026-11-24): the tuning
        // pinned at its 50-cent cap, or the last phrase a semitone or more from the first, either way ('abs': its size).
        ['detail' => 'notes', 'hint' => 'noReference', 'measure' => 'tuningCents', 'atLeast' => 50.0, 'abs' => true],
        ['detail' => 'notes', 'hint' => 'noReference', 'measure' => 'driftCents', 'atLeast' => 100.0, 'abs' => true],
    ],
];
