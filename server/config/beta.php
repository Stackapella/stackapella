<?php

declare(strict_types=1);

/*
|--------------------------------------------------------------------------
| The beta singers (docs/beta-singers-plan.md)
|--------------------------------------------------------------------------
*/

return [

    // The singers' agreement's version (resources/legal/en/beta-agreement.md). A singer accepts this
    // one before sending a take; a new version asks again.
    'agreement_version' => 3,

    // The first version of that agreement that covers speaking, as well as singing (approved by Hillel, 2026-12-08). Null
    // would mean none does, and nobody could be asked for a spoken clip.
    'speech_from_version' => 2,

    // Lend your voice (docs/lend-your-voice-plan.md): volunteers accept their own agreement
    // (resources/legal/en/lend-your-voice.md) instead of this one; a claim is held this long, says
    // it's ending (in the app) this many days in, and someone holds at most this many at once.
    'volunteer_agreement_version' => 2,
    'claim_days' => 14,
    'claim_remind_after_days' => 10,
    'claims_at_once' => 3,

    // The recorded voices of the beginner course's unit 1, on its public lesson page: held while the first song's launch was
    // read, on since 2026-12-14 (Hillel: "Lets make Daneilla's new audio live now"; docs/human-voice-plan.md). The app's own
    // switch is web/js/unit1-voices.js; they go on together.
    'unit_one_voices' => true,

    // A take: at most 10 minutes, mono 16-bit WAV, at a sample rate a browser records at.
    'max_seconds' => 600,
    'sample_rates' => [16000, 22050, 24000, 32000, 44100, 48000, 88200, 96000],

    // Guides are levelled to about this loudness (RMS, dBFS) when published.
    'guide_rms_dbfs' => -20.0,

    // A course clip's perceived loudness (integrated LUFS) when published, against the app's own sounds as measured
    // 2026-12-14 (a lesson's guide note -20.6 LUFS, lesson 1's chord moment -16.4): speech 2 to 3 LU under the guide
    // notes, singing level with them, and a slot beside a louder sound its own. Each is cut to its voice first: this
    // much before the first sound and after the last (docs/human-voice-plan.md, "Even loudness").
    'clip_lufs' => [
        'spoken' => -23.0,
        'sung' => -21.0,
        'slots' => ['stackapella-course.lesson1-end' => -19.5],
    ],
    'clip_lead_seconds' => 0.2,
    'clip_tail_seconds' => 0.35,

    // A guide's AAC bitrate (kbps, mono): 64 since Hillel heard the pairs (2026-11-13); app:guides:reencode brought the
    // published guides to it from their masters, in place.
    'guide_kbps' => 64,

    // Rejected takes' masters are deleted after this many days; accepted ones are kept.
    'rejected_master_days' => 90,

];
