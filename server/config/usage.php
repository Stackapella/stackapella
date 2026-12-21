<?php

declare(strict_types=1);

/*
|--------------------------------------------------------------------------
| Plans and limits
|--------------------------------------------------------------------------
|
| docs/backend-plan.md C6 and docs/pricing-plan.md: what each plan keeps. Since 2026-11-07 (every
| singer is free) storage is the free plan's only limit: no project limit, and friends on a song as
| many as on Plus. Storage is proposed at 1 GB and 50 GB (pricing question 4), to be confirmed from
| real FLAC sizes. A null limit is unlimited. The bin never counts.
|
*/

return [

    // The CPU review (2026-11-21): a new take, mix or guide recording waits while this many of the account's of that
    // kind are still being made (App\Support\Usage\InFlight); and no account keeps more projects than this, bin
    // included (far past any singer's; each holds up to 256 KB of settings).
    'processing_at_once' => 2,
    'max_projects' => 2000,

    'plans' => [
        // `singers`: friends on one of the owner's projects; `templates`: private or unlisted
        // templates kept on the server (docs/pricing-plan.md).
        'free' => [
            'projects' => null,
            'storage_bytes' => 1024 ** 3,
            'singers' => 20,
            'templates' => 1,
            // Own songs whose mix (MP3 or WAV) they may download (docs/plus-sales-plan.md section 7.4; mixes.claim).
            'mixes' => 3,
            // Parts with a take on one of their own songs (docs/plus-value-plan.md, feature 1; App\Support\Usage\PartLimit),
            // while the part_limit switch is on: only a new part's first take is gated.
            'parts' => 2,
        ],
        'plus' => [
            'projects' => null,
            'storage_bytes' => 50 * 1024 ** 3,
            'singers' => 20,
            'templates' => null,
            'mixes' => null,
            'parts' => null,
        ],
    ],

    // The day the parts limit went on (UTC): a part made on a device before it is never limited, so nothing recorded
    // before, a guest's offline songs included, is ever refused at sync.
    'part_limit_since' => (string) (env('PART_LIMIT_SINCE') ?: '2026-12-21'),

    // Choir groups (contract/api.md, "Choir groups"): members a group, groups a director.
    'group_members' => 60,
    // Who may direct or join one, until Hillel decides how minors take part (Needs Hillel #29):
    // 18, asked on joining; 13 would open groups to every account.
    'group_min_age' => 18,
    'groups_per_director' => 5,

    // How long a project invite link works.
    'invite_days' => 14,

    // The longest take, in seconds (docs/backend-plan.md C1).
    'take_max_seconds' => 600,

];
