<?php

declare(strict_types=1);

/*
|--------------------------------------------------------------------------
| Sharing (docs/backend-plan.md D6, docs/more-features-plan.md feature 4)
|--------------------------------------------------------------------------
|
| Harmonies shared by link, the videos made from them, and reports. The limits on how often are
| in config/limits.php (`shares`, `share-videos`, `reports`).
|
*/

return [

    // The mix check (docs/trust-and-safety-plan.md, "Uploads and shared audio").
    'max_seconds' => 600,
    'tail_seconds' => 15,
    'sample_rates' => [8000, 48000],

    // Reports from this many different people hide a page until Hillel looks.
    'reports_to_hide' => 3,

    // An upheld report lowers the owner to trust level 1 for this long.
    'upheld_days' => 30,

    'videos' => [
        // Renders at once, across everyone: the global cap protects the bill. Below the two
        // `long` workers (.do/app.yaml), so a take or a mix never waits behind videos.
        'concurrent' => 1,
        'keep_days' => 7,
        // A video that can't start within this long (paused, or a long queue) fails as timed_out.
        'wait_minutes' => 60,
        'min_seconds' => 3,
        'max_seconds' => 60,
        'end_card_seconds' => 2,
        // 24 frames a second: smooth for a scrolling strip, and a fifth less to encode on the one-vCPU worker (2026-11-23).
        'fps' => 24,
        // ffmpeg's threads: one. The one-vCPU `long` worker shows ffmpeg 8 cores, and its own choice of 8 threads on one
        // vCPU took about twice the CPU and time of one thread (2026-11-23). 0 leaves it to ffmpeg.
        'threads' => 1,
        // The grid video (docs/plus-value-plan.md, feature 4): a tile a part. What bounds a render on the one vCPU: its
        // tiles, and its length by plan. A longer free grid is one number here, if the renders stay cheap.
        'grid' => [
            'tiles' => 9,
            'max_seconds_free' => 30,
            'max_seconds_plus' => 60,
        ],
    ],

    // Our fonts, for the share cards and the video (resources/fonts, SIL Open Font License).
    'fonts' => [
        'bold' => resource_path('fonts/Figtree-Bold.ttf'),
        'medium' => resource_path('fonts/Figtree-Medium.ttf'),
        // Fly the Song's lettering, for a shared flight's card (web/js/flight-paper.js has the same two).
        'flight_title' => resource_path('fonts/Alegreya-ExtraBold.ttf'),
        'flight_line' => resource_path('fonts/AlegreyaSans-Bold.ttf'),
    ],

];
