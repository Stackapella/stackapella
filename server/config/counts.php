<?php

declare(strict_types=1);
use App\Actions\Growth\FirstWeekGrowth;
use App\Actions\Growth\OnePathGrowth;
use App\Support\Accounts\AiChoice;
use App\Support\Billing\CheckoutCounts;
use App\Support\Feedback\FeedbackCounts;
use App\Support\OwnChoir\ChoirCounts;
use App\Support\OwnChoir\ChoirWait;
use App\Support\Pages\SongCollections;
use App\Support\Stats\ReturnTails;

/*
|--------------------------------------------------------------------------
| Anonymous usage counts (docs/decisions.md, "anonymous usage counts")
|--------------------------------------------------------------------------
|
| Hillel's "all in the app itself, no GA": how the app is used, as one number per day, kind of
| event, guest or account, and country. Nothing about who: no account, address, browser or cookie.
| Off on a self-hosted install unless its owner turns it on.
|
*/

$selfHosted = filter_var(env('SELF_HOSTED', false), FILTER_VALIDATE_BOOL);
// What can be shared (sh:<surface>.<method>); each surface's source tag is share-<surface>.
$shareSurfaces = ['song', 'lesson', 'note', 'daily', 'invite', 'challenge', 'group', 'class', 'arrangement', 'warmup', 'app', 'embed', 'page-song', 'page-part', 'page-course', 'page-lesson', 'page-carols', 'page-collection', 'voice', 'page-set'];
$on = env('USAGE_COUNTS');

return [

    'enabled' => $on === null || $on === '' ? ! $selfHosted : filter_var($on, FILTER_VALIDATE_BOOL),

    // The only kinds counted; anything else is dropped.
    'kinds' => [
        'app_open', 'lesson_start', 'lesson_done', 'unit_done', 'song_created', 'take_recorded', 'share_created', 'harmonise_used', 'export_done', 'sign_up', 'result_shared', 'leaderboard_viewed', 'challenge_accepted',
        // Lesson 1's live chord (2026-11-23, Hillel's "I just sang harmony"): asked to hear their note in a chord, and the chord sounded round it.
        'chord_live_start', 'chord_live_heard',
        // Feedback (docs/feedback-plan.md): Contact us opened, by where from, and the choir ask shown and answered.
        ...FeedbackCounts::appKinds(),
        // The singing test (docs/singing-test-v1.md): started, finished, kept as practice (too few heard), each event
        // finished, and the boards opted into.
        // The choir gallery (docs/choir-gallery-plan.md): the sheet confirmed or closed; the site's page, a play, an item's page.
        'gallery_add', 'gallery_cancel', 'gallery_view', 'gallery_play', 'gallery_item_view',
        // Song pieces in lessons (docs/song-snippets-plan.md): a piece shown, sung through, skipped.
        'song_piece_shown', 'song_piece_done', 'song_piece_skipped',
        // Phase 2: the whole song offered and opened (a guest's account ask in the song's words, shown, opened and its Not now), Back to
        // the course from a detour, and a detour finished.
        'song_offer_shown', 'song_offer_open', 'song_offer_ask_shown', 'song_offer_ask_open', 'song_offer_ask_not', 'song_detour_back', 'song_detour_done',
        'st_start', 'st_done', 'st_practice', 'st_event:match', 'st_event:back', 'st_event:hold', 'st_board_optin',
        // Your voice as the progress page (build plan Brief F): opened, and All your measures opened.
        'prog_view', 'prog_all_open',
        // Engagement by AI choice and age band, from signed-in devices (docs/ai-optional-plan.md).
        ...AiChoice::deviceKinds(),
        // The choir wait (2026-11-24): started by itself, held, started now, stopped after the claim, the banner, the email opened.
        ...ChoirWait::appKinds(),
        // Ready by rehearsal (build plan brief A, docs/rehearsal-ready-plan.md): a part page's date picked, a plan made, a
        // practice day done, a ready check, the days added to a calendar.
        'rr_page_pick', 'rr_home_pick', 'rr_plan_made', 'rr_day_done', 'rr_ready_check', 'rr_cal_add',
        // One path (docs/practice-plan.md slice 1; App\Actions\Growth\OnePathGrowth): the offer, its start and Not now, a plan
        // day done by its week, week 6's then and now, the next six weeks, Also started; and the read, a return 14 days after
        // the answer and back in days 14 to 20 after it, by the answer.
        ...OnePathGrowth::kinds(),
        // Learning tracks to take away (brief C): the song sheet's Take it with you, and a track made, louder or without.
        'tracks_take', 'tracks_made:louder', 'tracks_made:without',
        // Today's song's board seen and sung.
        'daily_viewed', 'daily_sung',
        // Send it to someone: a card made, by kind, and how it left the device (never the name or the song).
        // Written out, so web/tool/counts_check.py reads them; GiftSongs::appKinds() is the same list, tested.
        'gift_made:birthday', 'gift_made:carol', 'gift_made:hanukkah', 'gift_sent:share', 'gift_sent:copy', 'gift_sent:download',
        // Growth: the landing's own script, once a page load (a bot that runs no script isn't counted).
        'site_visit',
        // Every public page's load by its section only (App\Support\Site\SiteVisit; the footer carries it, site.js
        // sends it): no source, no path beyond the section.
        'sv_home', 'sv_courses', 'sv_course', 'sv_lesson', 'sv_tools', 'sv_songs', 'sv_part', 'sv_guides', 'sv_ai', 'sv_pricing', 'sv_directors', 'sv_other',
        // (The next landing page's candidates each had a kind of their own, sv_next_*, 2026-11-15 to 16: no longer
        // taken, since the pages are gone; what was counted stays stored.)
        // A song part page's player played, once a page load at its first play (js/public/song-part-page.js):
        // no song, no part, no path, so guest playing ("Yes, play for guests") can be read against sv_part.
        'part_play',
        // Is this part for me? inside a part page's Sing it (docs/next-features-2026-11-29.md, feature 2): its line shown, then it
        // sits well, or not with a better part linked, or not with none.
        'pf_shown', 'pf_fits', 'pf_other', 'pf_off',
        // A part page's Sing it run that heard singing reached its end (next batch 2026-11-30, item 1): the status line then
        // offers hearing yourself with the other parts, its arrivals tagged part-sung.
        'ps_end',
        // Sheet music: a song made from an imported score (exports are exp_sheet, MusicXML or MIDI).
        'sheet_import',
        // People using the app (docs/admin-analytics-plan.md): each device once a UTC day, ISO week
        // and month, from the date it last counted (kept on the device, never an ID).
        'app_day', 'app_week', 'app_month',
        // Week one's engagement (the arrival day and the six after it, js/funnel.js inWeekOne; part1's measures): a day with
        // the app open, a take kept, and a whole minute of kept takes (their length, never voice care's voiced time).
        'w1_day', 'w1_take', 'w1_min',
        // The practice playlist (docs/practice-playlist-plan.md): a set started, Repeat my part used.
        'set_play', 'set_repeat',
        // I already sing (docs/feature-ideas.md item 3): the quiet link beside lesson 1's start shown and tapped, the check
        // passed or not, and a pass from a part page (offered that part's song course).
        'ias_shown', 'ias_start', 'ias_pass', 'ias_fail', 'ias_part',
        // Tomorrow's two phrases (docs/next-features-2026-11-29.md item 4), and the day 7 share (item 6): each at most once
        // a day, from the device.
        'tp_shown', 'tp_open', 'wk_share_shown', 'wk_share_sent',
        // Can't sing right now? Train your ear (docs/feature-ideas.md item 5, experiment ear1): the panel opened, each of its
        // three rounds answered, all three, and Sing it tonight's calendar entry tapped; each at most once a lesson run.
        'ear_shown', 'ear_round:1', 'ear_round:2', 'ear_round:3', 'ear_done', 'ear_cal',
        // The next part of your song: offered, opened, sung; and a song reaching n parts sung (parts_n:2 to 8).
        'np_shown', 'np_open', 'np_done',
        'parts_n:2', 'parts_n:3', 'parts_n:4', 'parts_n:5', 'parts_n:6', 'parts_n:7', 'parts_n:8',
        // Plus's sheet shown, and its button tapped (the funnel before Checkout, 2026-11-26).
        'plus_sheet_shown', 'plus_sheet_tap',
        // The Plus page opened, by where from, and Stripe's window not opening (App\Support\Billing\CheckoutCounts).
        ...CheckoutCounts::kinds(),
        // The saved voice made from a quick tune: the line offering to sing again with a slow one, shown and tapped.
        'choir_resing_better:shown', 'choir_resing_better:tap',
        // The same by where it opened (sent beside the plain two, which stay the funnel): docs/plus-sales-plan.md's surfaces.
        'plus_sheet_shown:track', 'plus_sheet_shown:choir_download', 'plus_sheet_shown:stems', 'plus_sheet_shown:mp3', 'plus_sheet_shown:choir_first', 'plus_sheet_shown:part_page', 'plus_sheet_shown:course_end', 'plus_sheet_shown:plan_trial', 'plus_sheet_shown:plan_end', 'plus_sheet_shown:seats_tool', 'plus_sheet_shown:choir_friends', 'plus_sheet_shown:choir_settings', 'plus_sheet_shown:group_start', 'plus_sheet_shown:invite_friend', 'plus_sheet_shown:private_shared', 'plus_sheet_shown:mix_download', 'plus_sheet_shown:pack', 'plus_sheet_shown:away',
        'plus_sheet_tap:track', 'plus_sheet_tap:choir_download', 'plus_sheet_tap:stems', 'plus_sheet_tap:mp3', 'plus_sheet_tap:choir_first', 'plus_sheet_tap:part_page', 'plus_sheet_tap:course_end', 'plus_sheet_tap:plan_trial', 'plus_sheet_tap:plan_end', 'plus_sheet_tap:seats_tool', 'plus_sheet_tap:choir_friends', 'plus_sheet_tap:choir_settings', 'plus_sheet_tap:group_start', 'plus_sheet_tap:invite_friend', 'plus_sheet_tap:private_shared', 'plus_sheet_tap:mix_download', 'plus_sheet_tap:pack', 'plus_sheet_tap:away',
        // Practise away started (Plus or the free song).
        'away_play',
        // Parts on your own songs (docs/plus-value-plan.md, feature 1): the Plus sheet at the third part, shown and tapped.
        'plus_sheet_shown:part_limit', 'plus_sheet_tap:part_limit',
        // Trying new features early (Settings; feature 11), shown only while a feature is in early access.
        'plus_sheet_shown:early_access', 'plus_sheet_tap:early_access',
        // The grid video (docs/plus-value-plan.md, feature 4): the Plus sheet at HD, and at ending without our card.
        'plus_sheet_shown:video_hd', 'plus_sheet_tap:video_hd', 'plus_sheet_shown:video_mark', 'plus_sheet_tap:video_mark', 'plus_sheet_shown:video_flight', 'plus_sheet_tap:video_flight',
        // Letting friends sing with a flight of Fly the Song, apart from inviting one onto a song (invite_friend).
        'plus_sheet_shown:flight_friends', 'plus_sheet_tap:flight_friends',
        'plus_sheet_shown:flight_voice', 'plus_sheet_tap:flight_voice',
        'plus_sheet_shown:track', 'plus_sheet_shown:choir_download', 'plus_sheet_shown:stems', 'plus_sheet_shown:mp3', 'plus_sheet_shown:choir_first', 'plus_sheet_shown:part_page', 'plus_sheet_shown:course_end', 'plus_sheet_shown:plan_trial', 'plus_sheet_shown:plan_end', 'plus_sheet_shown:seats_tool', 'plus_sheet_shown:choir_friends', 'plus_sheet_shown:choir_settings', 'plus_sheet_shown:group_start', 'plus_sheet_shown:invite_friend', 'plus_sheet_shown:private_shared', 'plus_sheet_shown:mix_download', 'plus_sheet_shown:pack',
        'plus_sheet_tap:track', 'plus_sheet_tap:choir_download', 'plus_sheet_tap:stems', 'plus_sheet_tap:mp3', 'plus_sheet_tap:choir_first', 'plus_sheet_tap:part_page', 'plus_sheet_tap:course_end', 'plus_sheet_tap:plan_trial', 'plus_sheet_tap:plan_end', 'plus_sheet_tap:seats_tool', 'plus_sheet_tap:choir_friends', 'plus_sheet_tap:choir_settings', 'plus_sheet_tap:group_start', 'plus_sheet_tap:invite_friend', 'plus_sheet_tap:private_shared', 'plus_sheet_tap:mix_download', 'plus_sheet_tap:pack',
        // Plus finishing what was tapped (docs/next-batch-2026-11-30.md item 2): back from Checkout, the export made, by surface.
        'plus_resumed:track', 'plus_resumed:pack', 'plus_resumed:mix_download', 'plus_resumed:stems', 'plus_resumed:choir_download',
        // Back at the flight they wanted Plus for (views/kite.js, `backFromPlus`): its video, or friends singing with it.
        'plus_resumed:video_flight', 'plus_resumed:flight_friends',
        // An own song's mix made as a file, by its format (mixes.claim first, unless Plus).
        'mix_download:wav', 'mix_download:mp3',
        'plus_sheet_shown:track', 'plus_sheet_shown:choir_download', 'plus_sheet_shown:stems', 'plus_sheet_shown:mp3', 'plus_sheet_shown:choir_first', 'plus_sheet_shown:part_page', 'plus_sheet_shown:course_end', 'plus_sheet_shown:plan_trial', 'plus_sheet_shown:plan_end', 'plus_sheet_shown:seats_tool', 'plus_sheet_shown:choir_friends', 'plus_sheet_shown:choir_settings', 'plus_sheet_shown:group_start', 'plus_sheet_shown:invite_friend', 'plus_sheet_shown:private_shared',
        'plus_sheet_tap:track', 'plus_sheet_tap:choir_download', 'plus_sheet_tap:stems', 'plus_sheet_tap:mp3', 'plus_sheet_tap:choir_first', 'plus_sheet_tap:part_page', 'plus_sheet_tap:course_end', 'plus_sheet_tap:plan_trial', 'plus_sheet_tap:plan_end', 'plus_sheet_tap:seats_tool', 'plus_sheet_tap:choir_friends', 'plus_sheet_tap:choir_settings', 'plus_sheet_tap:group_start', 'plus_sheet_tap:invite_friend', 'plus_sheet_tap:private_shared',
        // Guided voice capture: which of the two they start, the range test first, the held notes sung, sung again, back,
        // another song picked, and the clip sent.
        'cap_choice:song', 'cap_choice:notes', 'cap_guided_started', 'cap_range_needed', 'cap_part1_done', 'cap_redo:1', 'cap_back:1', 'cap_song_other', 'cap_sent',
        // The part page's Plus line and its Take your part with you button (behind tracks_plus), and the high point's Not now.
        'pp_plus_shown', 'pp_plus_tap', 'pp_take_shown', 'pp_take_tap', 'ask_plus_high_not',
        // Your first song, one part a day (docs/first-song-plan.md): day 1's part kept, and sung all the way through; a song
        // reaching 2, 3 and 4 parts; the next part shown and tapped, by where; and the finished four shared.
        'ys_line', 'ys_sung', 'ys_part:2', 'ys_part:3', 'ys_part:4', 'ys_share',
        'ys_next_shown:end', 'ys_next_shown:home', 'ys_next_shown:wall', 'ys_next_tap:end', 'ys_next_tap:home', 'ys_next_tap:wall',
        // The lessons' recorded voices (docs/human-voice-plan.md): shown, played (tapped, or by itself: hv_auto), heard to the
        // end and skipped, by which: the hello, the first song's, Home's welcome back (since 2026-12-11), a unit's or a
        // demonstration.
        ...array_merge(...array_map(static fn (string $did): array => array_map(static fn (string $group): string => $did.':'.$group, ['hello', 'song', 'back', 'unit', 'demo']), ['hv_shown', 'hv_play', 'hv_auto', 'hv_end', 'hv_skip'])),
        // The voice UX review (2026-12-14, item 3): a listening round's and a self-check's recorded clips played, heard out and
        // skipped; for every clip, a skip in its first 3 seconds and one late or failed; the step's mic or Start after a demo
        // heard out; and spoken lines turned on or off (Settings, or Turn off voices on a line).
        'hv_play:round', 'hv_end:round', 'hv_skip:round', 'hv_play:check', 'hv_end:check', 'hv_skip:check',
        ...array_merge(...array_map(static fn (string $did): array => array_map(static fn (string $group): string => $did.':'.$group, ['hello', 'song', 'back', 'unit', 'demo', 'round', 'check']), ['hv_early', 'hv_fail'])),
        'hv_try:demo', 'spoken_on:settings', 'spoken_off:settings', 'spoken_off:row', 'spoken_on:row',
        // Spoken lines by themselves by default (Hillel, 2026-12-14): one played again with Replay, by what it's for.
        'hv_replay:hello', 'hv_replay:song', 'hv_replay:back', 'hv_replay:unit', 'hv_replay:demo',
        // Stars and badges turned on or off in Settings (docs/one-look-plan.md).
        'rewards_on', 'rewards_off',
        // The skins, until 2026-12-24 (an app still open from before sends them): app_open split by skin, and the Game mode switch.
        'open_game', 'open_serious', 'game_on', 'game_off',
        // Every part's learning tracks in one tap (docs/next-features-2026-11-29.md item 1): a pack made, and its Plus line shown.
        'pack_made', 'pack_plus_shown',
        // The take review knows what you came for (docs/ux-coherence-2026-11-29.md item 10): its Keep it primary shown, and
        // tapped, by why the part came (a rehearsal plan, a choir group, a part page).
        'came_shown:plan', 'came_shown:group', 'came_shown:page', 'came_keep:plan', 'came_keep:group', 'came_keep:page',
        // A part page's Sing it, then the app (docs/next-batch-2026-11-30.md item 1): a take recorded from that arrival.
        'ps_take',
        // Learn it by heart (docs/next-features-2026-11-29.md feature 5): Sing's Coach By heart round begun, each of its
        // three passes sung through, and all three.
        'bh_start', 'bh_pass:1', 'bh_pass:2', 'bh_pass:3', 'bh_done',
        // Plus extras.
        'sharpen_up', 'then_now', 'keep_song', 'fact_source',
        // Hum a tune.
        'hum_start', 'hum_click', 'hum_tap', 'hum_found', 'hum_saved',
        // The studio (export_done stays the total of the three exports).
        'take_use', 'take_undo', 'track_add', 'track_rename', 'exp_song', 'exp_practice', 'exp_stems', 'exp_sheet',
        // Onboarding: the asks that made an account, by reason, and the day-2 card.
        'share_note', 'card_named', 'su_progress', 'su_reminders', 'su_share', 'su_boards', 'card_day2',
        // The account nudges (docs/account-nudges-plan.md): an account made, by what asked for it,
        // and each ask's "Not now" (its shown and yes are asks below).
        // A school class code redeemed (docs/school-offer-plan.md), kept with where the device came
        // from, so an outreach organization's link can be seen to bring codes in.
        'school_redeemed',
        'su_week', 'su_flight', 'su_songs', 'su_unit', 'su_risk', 'su_groups', 'su_friends', 'su_voice', 'su_plus', 'su_template', 'su_sheet', 'su_score', 'su_settings', 'su_daily', 'su_school',
        'ask_acct_week_not', 'ask_acct_songs_not', 'ask_acct_unit_not', 'ask_acct_risk_not', 'ask_acct_settings_not', 'ask_acct_course_not',
        // Sing the first phrase, then ask (Hillel, 2026-11-15): the phrase ask's Not now, and a guest who sang a
        // library song's first phrase to its end (its shown and yes are acct_phrase in the asks).
        'ask_acct_phrase_not', 'phrase_sung',
        // Home after week one (docs/home-returning-plan.md; experiment ret1, ended 2026-11-29 and shipped to all): each Today line
        // shown and tapped.
        'home_today_gap_shown', 'home_today_gap_tap', 'home_today_done_shown', 'home_today_done_song_tap', 'home_today_done_course_tap',
        'home_today_stuck_shown', 'home_today_stuck_tap', 'home_today_daily_shown', 'home_today_daily_tap',
        // Today's one pick (UX review item 14, ret1's arm b, now everyone's): the next part of a song, and today's workout.
        'home_today_phrases_shown', 'home_today_phrases_tap', 'home_today_next_shown', 'home_today_next_tap', 'home_today_workout_shown', 'home_today_workout_tap',
        // Week one's returning days get the one pick (retention batch item 3): the lesson stopped in, the last song's next
        // phrase, and the day's workout (w1, apart from the workout past week one).
        'home_today_resume_shown', 'home_today_resume_tap', 'home_today_song_shown', 'home_today_song_tap',
        'home_today_w1_workout_shown', 'home_today_w1_workout_tap',
        // The Home redesign (shots-review/home-redesign-2026-12-02, Hillel's approval): Explore shown and each tile tapped,
        // Your voice tapped, each one card shown, the singing test started from where, the Today line's test case, and
        // the director's Your choir card.
        'home_explore_shown', 'home_voice_tap', 'home_choir_card_tap', 'home_today_test_shown', 'home_today_test_tap',
        ...array_map(static fn (string $t): string => 'home_explore_tap:'.$t, ['test', 'ai_choir', 'play_along', 'warmups', 'be_voice', 'lead_choir', 'tools', 'gift', 'requests', 'history']),
        ...array_map(static fn (string $c): string => 'home_card_shown:'.$c, ['rehearsal', 'choir_panel', 'news', 'install', 'remind', 'first_week', 'plus', 'joined', 'your_choir', 'name']),
        'st_start:home_today', 'st_start:explore', 'st_start:voice',
        // Melody first: what the app suggested, and whether the singer changed it.
        'sug_melody', 'sug_part', 'sug_switch',
        // Lesson 1's ways round a first try (frontend, 2026-11-12; experiments mic2 and wall2), once a lesson run: mic2's
        // b arm's Hear it first played, "Can't sing right now?" opened, Listen through it chosen and heard to its end,
        // its way back later (the share sheet, a calendar entry), and Android's in-app card's Open in Chrome (read
        // against l1_inapp).
        'l1_hear', 'l1_later_shown', 'l1_listen', 'l1_listen_heard', 'l1_later_link', 'l1_later_cal', 'inapp_handoff',
        // The improvement loop (docs/retention-plan.md, section 8): a device back on exactly day 1, 7, 14 or 30
        // after it first arrived, and once on any of days 1 to 6 (back_w1).
        'back_d1', 'back_d7', 'back_d14', 'back_d30', 'back_w1',
        // Coming back (Hillel, 2026-11-30): a device that sings (a take, or a scored note) on a day after its first, once a
        // UTC day, by the device's own first day as back_d1 is. No ID: the singers who came back, counted.
        'sang_back',
        // What day one held (docs/retention-batch-2026-11-30.md item 1): back_d1/w1/d7/d14:<step>.<how> beside the plain
        // returns, and f_step:<step>, day one reaching at least that step (App\Support\Stats\ReturnTails). And the week
        // song's (item 4): back_d7/d14:song.<how> for a device that picked one, and week_song_pick:d<k>, the pick by its day 1 to 6.
        ...ReturnTails::kinds(),
        // One song for the week (docs/retention-batch-2026-11-30.md item 4): the ask shown, a pick, Not now, its lesson-end
        // line and Sing it.
        'week_song_shown', 'week_song_pick', 'week_song_not', 'week_song_end', 'week_song_sing',
        // The first week (docs/first-week-plan.md): your chord again, the skill line's change, day one beside today and its
        // calendar entry, and the first harmony line offered, opened and sung.
        ...FirstWeekGrowth::KINDS,
        // The thread back: a lesson's "come back" link and calendar reminder tapped, and the nudge's Not now.
        'back_link_tap', 'back_cal_tap', 'ask_nudge_not', 'cal_tomorrow_shown', 'cal_tomorrow_tap',
        // Coming back (docs/coming-back-plan.md, Hillel's yes of 2026-12-01). Now 1 (ai-design): the calendar line at lesson
        // 1's end and on the guest wall, shown and an entry made, and the time chosen (Morning or Evening) beside either.
        'cal_tomorrow_shown:l1', 'cal_tomorrow_tap:l1', 'cal_tomorrow_shown:wall', 'cal_tomorrow_tap:wall', 'cal_at:morning', 'cal_at:evening',
        // Now 2 and 3 (ai-frontend): a returning guest's Home leading with the chord again, and lesson 1's chord played once more.
        'chord_again_shown:home', 'chord_once_more',
        // Now 5 (ai-frontend): the installed app's first open with no record, sent instead of f_arrive: an install, not a new
        // person, so no arrival read adds it. Decision 5: phone or desktop (a coarse pointer and a short side under 600 px,
        // else desktop), two values only and never a model, browser or version, beside the arrivals and the returns.
        'f_arrive_installed',
        ...array_merge(...array_map(static fn (string $kind): array => ["{$kind}:phone", "{$kind}:desktop"], ['f_arrive', 'f_arrive_start', 'f_arrive_installed', 'back_d1', 'back_w1', 'back_d7', 'back_d14'])),
        // Play along (docs/play-along-plan.md, section 5): I play turned on by instrument and off, a song played along (once a
        // device, song and day, after 30 seconds with chords shown), Easy chords, the capo and the key moved, a played take,
        // a page-turner pedal, and back on day 7 after turning it on.
        'pa_on:guitar', 'pa_on:ukulele', 'pa_on:baritone', 'pa_off', 'pa_song', 'pa_easy', 'pa_capo', 'pa_key', 'pa_take', 'pa_pedal', 'pa_d7',
        // Now 5 (ai-choir-page): the public site's own returns, by the device's local days: its first site day, and back on
        // exactly day 1 or 7 after it (read against site_first on the day it follows).
        'site_first', 'site_back_d1', 'site_back_d7',
        // The landing's "Hear a chord from Amazing Grace" (ai-design, through ai-voice, 2026-12-01): pressed, and played to its
        // end.
        'landing_chord', 'landing_chord_done',
        // The way back's use (ai-voice, 2026-12-01, for Now 1): on a return's first open of the local day, how it was opened,
        // from the page's ref and only as its kind: a calendar entry (ref=back-calendar), the welcome email (ref=welcome),
        // any other ref (link), or none (direct). Never the ref itself.
        'back_via:calendar', 'back_via:welcome', 'back_via:link', 'back_via:direct',
        // A part page's "Welcome back: pick up <song>, <part>, where you left off" (ai-choir-page, for ai-voice, 2026-12-01; the
        // part_welcome_back switch): shown, once, after a person's first touch (js/public/count.js). Its taps arrive as ref=part-back.
        'part_back_shown',
        // The class licence's buy sheet in the teacher's school page (docs/class-license-plan.md): shown, and each way chosen.
        'class_license_shown', 'class_license_tap:card', 'class_license_tap:invoice',
        // The song sheet's What you'll hear: My voice chosen, for a singer with a saved voice (the sheet's UX review, 2026-11-29).
        'sheet_my_voice',
        // Home's quiet director line, Lead a choir? Start a choir group, tapped (the whole-app UX review, item 11).
        'home_choir_way',
        // Be the voice (docs/open-guide-voices-plan.md; the engagement review): the call to action shown, a part sung
        // from it, Later, the share sheet opened from it, a take resumed.
        'bv_sung', 'bv_shown', 'bv_later', 'bv_resume', 'bv_sheet_tap',
        // The mic, where lesson 1's first step loses singers (frontend, 2026-11-12): the why-sheet and its Not now, the
        // browser about to ask and the mic opening, a no, each other cause mic-help.js finds, and lesson 1 begun inside
        // another app's own browser (read against fl_s:1-comfortable).
        'mic_primer', 'mic_primer_not', 'mic_prompt', 'mic_granted', 'mic_denied',
        'mic_failed_inapp', 'mic_failed_insecure', 'mic_failed_unsupported', 'mic_failed_notfound', 'mic_failed_inuse', 'mic_failed_other',
        'l1_inapp',
        // New and in season on Home: the card shown, and tapped.
        'home_new_shown', 'home_new_tap',
        // The paths the drop-off report reads (docs/retention-plan.md, section 8, "Measure"), each a device's first:
        // a song in Sing, from a lesson into a song and back, the creator, choir groups, a part page into the app,
        // and a share opened and sung.
        'sing_open', 'sing_listen', 'sing_along', 'sing_own', 'sing_scored', 'sing_kept', 'song_part2', 'song_part3',
        'lesson_song_open', 'lesson_song_back',
        'cr_open', 'cr_notes', 'cr_part2', 'cr_saved', 'cr_shared',
        'grp_start', 'grp_made', 'grp_link', 'grp_joined', 'grp_assigned', 'grp_sang',
        // Be the voice, the recording ladder (docs/open-guide-voices-plan.md): the call to action seen and tapped, a take
        // recorded, an account made after one, kept privately, shared publicly, offered as a guide (the server's own are
        // in server_kinds).
        'be_voice_shown', 'be_voice_tap', 'rec_take', 'acct_after_take', 'take_saved_private', 'take_shared_public', 'guide_offered',
        // Teaming up is Plus (frontend2, 2026-11-12/13): Start a group's Plus sheet shown, a paused choir's join page shown, a
        // new group's "Send this link to your choir" shown and sent, a friend from lesson 1's note card asked for and finding
        // their own note, and the app opened from the range test's result.
        'grp_plus_seen', 'grp_paused_seen', 'grp_link_shown', 'grp_link_sent', 'note_friend_seen', 'note_friend_found', 'tool_range_in',
        'part_sing', 'share_opened', 'invite_sung',
        // AI voices (docs/ai-voices-build-plan.md): a playback in which an AI part sang (the app and the site, once a start),
        // and the site's "Hear yourself as a choir" teaser tapped (behind own_choir_teaser).
        'ai_heard', 'choir_teaser',
        // Evening Kite (web/js/views/kite.js; docs/kite-game-plan.md), now Fly the Song: a flight started, one flown to
        // the end, and the song page opened from its end. Staff's plays only until the fly_song switch is on, never users'.
        'kite_start', 'kite_end', 'kite_song',
        // The game from its door (Hillel, 2026-12-23: "so we know how much the game is used/shared/etc"): its page opened, the mic
        // allowed there (once an opening), a flight watched again by a tap, one flown to the end with a friend's flight or over their own last one, and a
        // shared flight's page played (js/public/flight-page.js, once a load; so:song counts every shared song's page opened).
        'flight_open', 'flight_mic', 'flight_again', 'flight_with', 'flight_own', 'flight_watched',
        // A second flight started in the same opening, once an opening (Admin > Flights: do they fly again).
        'flight_second',
        // The song of the day on its start: seen, and flown to the end (once a day on a device each; which song it was is never sent).
        'flight_today_shown', 'flight_today_flown',
        // The ways into Fly the Song (the fly_song switch): Home's card shown and tapped, and the song sheet's.
        'home_fly_shown', 'home_fly_tap', 'sheet_fly_tap',
        // Its announcement on Home (web/js/components/fly-news.js): shown, opened by Fly Twinkle, closed.
        'fly_news_shown', 'fly_news_tap', 'fly_news_close',
        // Its card on the public pages (App\Support\Site\FlyPitch), shown and tapped by the page's family, and its film watched.
        'fly_pitch_shown:part', 'fly_pitch_shown:song', 'fly_pitch_shown:home', 'fly_pitch_shown:tool', 'fly_pitch_shown:course',
        'fly_pitch_shown:guide', 'fly_pitch_shown:songs', 'fly_pitch_shown:reference', 'fly_pitch_shown:warmup', 'fly_pitch_shown:for',
        'fly_pitch_tap:part', 'fly_pitch_tap:song', 'fly_pitch_tap:home', 'fly_pitch_tap:tool', 'fly_pitch_tap:course',
        'fly_pitch_tap:guide', 'fly_pitch_tap:songs', 'fly_pitch_tap:reference', 'fly_pitch_tap:warmup', 'fly_pitch_tap:for',
        'fly_pitch_film',
        // Its painting once a song's part has played through, shown and tapped.
        'part_fly_end_shown', 'part_fly_end_tap',
        // Its rings shared (the end's card), and a flight that flew a harmony fork's ring (only by ?paths).
        'kite_share', 'kite_harmony', 'flight_video',
        // A guest invited to keep a flight, and tapping it; Share open with a video to make, or none this browser can; a link made.
        'flight_keep_shown', 'flight_keep_tap', 'flight_film_offered', 'flight_film_unable', 'flight_link',
        // The AI choir behind a flight watched again: heard, asked for, the flight lent as its recording, begun on the choir's page.
        'flight_choir_offered', 'flight_choir_asked', 'flight_choir_on', 'flight_hers_on', 'flight_round_on',
        // Hear yourself as a choir (track B): a song in your own voice heard, gone on into Sing, shared, and a real part
        // recorded that replaced an AI one in it.
        'own_choir_heard', 'own_choir_sing', 'own_choir_shared', 'own_choir_replaced', 'own_choir_download',
        // The choir's steps as the app sees them (Hillel, 2026-11-23: "make sure this is all tracked so we can analyze
        // over time to improve"): the tune chosen, the first note, headphones, the level check, the take, a failure
        // read, the ready song, the view chosen, the settings and the Plus sheet from each choir moment.
        // Between the choir's start screen and the take (ai-voice, 2026-12-03, from the AI harmony funnel read): the terms,
        // sign-in and headphones steps reached and the take ready, each once a device a day (the app's). Since 2026-12-08 the
        // stop to confirm an email and a take begun (on a device ready that day), and, once a device, one that saw the
        // sign-in card back signed in.
        'oc_step:terms', 'oc_step:signin', 'oc_step:headphones', 'oc_step:ready', 'oc_step:email', 'oc_step:take', 'oc_step:review', 'oc_step:signed_in',
        'choir_intro_seen', 'choir_song_voice_capture', 'choir_song_silent_night', 'choir_song_amazing_grace', 'choir_song_joy_to_the_world',
        'choir_first_note_done', 'choir_first_note_skipped', 'choir_headphones_yes', 'choir_headphones_no',
        'choir_level_low', 'choir_level_loud', 'choir_level_ok', 'choir_take_started', 'choir_take_warned_quiet', 'choir_take_warned_clipped', 'choir_take_sent',
        'choir_failure_seen_quiet', 'choir_failure_seen_noisy', 'choir_failure_seen_notes', 'choir_failure_seen_short', 'choir_failure_seen_edge',
        'choir_failure_seen_length', 'choir_failure_seen_loud', 'choir_failure_seen_other', 'choir_try_again', 'choir_ready_seen', 'choir_listen_played',
        // The failure screen's choices, a failure seen again for the same reason, and a take warned before it's sent (2026-11-23).
        'choir_failure_action_sing', 'choir_failure_action_retry', 'choir_failure_action_earlier', 'choir_failure_action_back',
        'choir_failure_repeat_quiet', 'choir_failure_repeat_noisy', 'choir_failure_repeat_notes', 'choir_failure_repeat_short',
        'choir_failure_repeat_edge', 'choir_failure_repeat_length', 'choir_failure_repeat_loud', 'choir_failure_repeat_other',
        'choir_take_warned_edge', 'choir_take_warned_short', 'choir_take_warned_noisy', 'choir_take_warned_tune',
        'choir_view_recording', 'choir_view_with_choir', 'choir_view_full', 'choir_settings_opened_plus', 'choir_settings_opened_locked',
        'choir_plus_sheet_choir_download', 'choir_plus_sheet_choir_settings', 'choir_plus_sheet_choir_friends',
        // Weekly use of what section 2 found under-used, once a device a week (read against app_week).
        'use_library', 'use_song_course', 'use_course', 'use_workout', 'use_boss', 'use_studio', 'use_group', 'use_tools', 'remind_on',
        // The app's health where Sentry can't see it (the coordinator, 2026-11-14): the "didn't start" screen shown
        // (js/boot-watch.js), a start that came on its second asking (boot_again, 2026-12-27) and its Reset tapped, a cached file the service worker found broken and fetched again
        // (sw.js), and a song's render that wouldn't play so the voices played instead (js/public/mixer.js).
        'boot_failed', 'boot_again', 'boot_reset', 'boot_mixed', 'sw_cache_broken', 'render_fallback',
        // Choir seats (docs/choir-seats-plan.md, the choir_seats switch): the director's seats offer shown and tapped, and
        // an unseated member shown "Ask your director to add your seat". A pack bought is the server's (seats_bought_*).
        'seats_offer_shown', 'seats_offer_tap', 'seat_ask_shown',
        // Flat choir plans (docs/plus-sales-plan.md section 1): the plan sheet shown and tapped, by where it opened.
        'plan_offer_shown:set', 'plan_offer_shown:group_new', 'plan_offer_shown:trial_rehearsal', 'plan_offer_shown:trial_end',
        'plan_offer_tap:set', 'plan_offer_tap:group_new', 'plan_offer_tap:trial_rehearsal', 'plan_offer_tap:trial_end',
    ],

    // Kinds with a detail, "<prefix>:<id>", counted only when the id is a real one (a course in
    // web/course/plus/courses.json, a lesson in web/course/course.json): a Plus course's lessons
    // started and finished, and the free course's, lesson by lesson.
    'detailed' => [
        'pl_s' => 'plus_courses',
        'pl_d' => 'plus_courses',
        'fl_s' => 'free_lessons',
        'fl_d' => 'free_lessons',
        // A free-course lesson's step reached, "fs_r:<lessonId>.<step>" (step from 0, as the lesson
        // lists them, a variant's too): where a lesson's singers stop (2026-11-11, the courses lead).
        'fs_r' => 'free_steps',
        // Every other course (the Plus and song courses), lesson by lesson and step by step, as the free course is
        // (docs/retention-plan.md, section 8): cl_s:<lessonId> started, cl_d:<lessonId> finished,
        // cs_r:<lessonId>.<step> reached. Lesson ids are unique across every course, so no course id is needed.
        'cl_s' => 'course_lessons',
        'cl_d' => 'course_lessons',
        'cs_r' => 'course_steps',
        // Breadth (docs/retention-plan.md, section 8): a feature's first use on a device, ft:<feature>; and
        // how many features a device has tried, br:<n> (0 to 11), once a device a day beside app_day.
        'ft' => 'features',
        'br' => 'breadth',
        // A share, sh:<surface>.<method>: what was shared and how (config counts.share_surfaces and share_methods;
        // a free tool's surface is tool-<slug>).
        'sh' => 'shares',
        // A free tool opened (its first use on the page: the mic started, a note played), its result reached, and its
        // way into the app tapped: tool_open:<slug>, tool_result:<slug>, tool_try:<slug>, each tool's funnel.
        'tool_open' => 'tools',
        'tool_result' => 'tools',
        'tool_try' => 'tools',
        // The "try next" line (breadth's nudge): shown and tapped, by feature.
        'try_shown' => 'features',
        'try_tap' => 'features',
        // A unit's end offering a song to sing (docs/retention-plan.md, section 8, row 8): the offer shown, its button
        // tapped, a take kept from that visit, each by its place (song_offers below), once a device a place.
        'us_shown' => 'song_offers',
        'us_tap' => 'song_offers',
        'us_kept' => 'song_offers',
        // Be the voice: Share tapped, by who (a guest or a member), and where a singer stopped (bv_stop:<step>).
        'bv_share_tap' => 'bv_share',
        'bv_stop' => 'bv_stops',
        // The library's filters in the app (Browse all): library_filter:<all|search|part:<part>|a /songs group>, a tap each.
        'library_filter' => 'library_filters',
        // Fly the Song, song by song: fly_s:<song> a flight started and fly_d:<song> one flown to the end, beside kite_start and
        // kite_end. Only our own library's songs by name (config templates.folders), never one somebody brought.
        'fly_s' => 'songs',
        'fly_d' => 'songs',
        // How the game was opened, and the first flight started in that opening (Admin > Flights), by one of six doors (lists.flight_doors).
        'flight_from' => 'flight_doors',
        'flight_flew' => 'flight_doors',
    ],

    // Fixed id lists for detailed kinds (counts.detailed's sources not read from the courses or the tools).
    'lists' => [
        'bv_share' => ['guest', 'member'],
        // One of our pages' cards, the game's own page, a shared flight, any other tagged link (a post's), back to a flight of theirs,
        // or no tag at all. Grouped on the device from the address's own ?ref= (web/js/flight-songs.js, flightDoor): the tag itself is never sent.
        'flight_doors' => ['card', 'page', 'shared', 'link', 'kept', 'none'],
        // `beta`: a beta singer, who records their parts through the beta instead (share-voice.js).
        'bv_stops' => ['age', 'email', 'check', 'upload', 'beta'],
        'library_filters' => ['all', 'search', 'part:soprano', 'part:alto', 'part:tenor', 'part:bass', 'more', ...array_keys(SongCollections::GROUPS)],
    ],

    // Where a song is offered at a unit's end (us_*): after units 1 to 4, and the wall. Units 5 to 8 join when theirs
    // are set (the retention agent, docs/retention-plan.md).
    'song_offers' => ['u1', 'u2', 'u3', 'u4', 'wall'],

    // The features breadth counts (ft:<feature>), each a device's first use.
    // Admin > Live's per-minute heartbeat counts (App\Support\Live\LiveBeats): a cache store, never the database.
    'live_store' => 'file',

    'features' => ['lesson', 'warmup', 'singalong', 'record', 'stack', 'whole', 'course', 'create', 'share', 'together', 'tool'],

    // What can be shared, and how (sh:<surface>.<method>); each surface's own source tag is share-<surface>
    // (a tool's, share-<slug>, as it already was).
    'share_surfaces' => $shareSurfaces,
    'share_methods' => ['sheet', 'copy', 'video', 'image', 'embed'],

    // Kinds only the server counts, never taken from counts.create: the mudeo email's link opened in
    // a browser, and someone who came from it making a first song or finishing a lesson (Hillel,
    // 2026-10-29: "Anonymous totals").
    'server_kinds' => [
        // A Google or Apple sign-up's one "Your next lesson" email, sent (docs/coming-back-plan.md, decision 1).
        'welcome_sent:google', 'welcome_sent:apple',
        // The class licence (docs/class-license-plan.md): bought by card, asked for by invoice, and an invoice paid.
        'class_license_card', 'class_license_invoice_requested', 'class_license_invoice_paid',
        // The singing test: the device's score wasn't the server's (docs/singing-test-v1.md; the server's is kept).
        'st_mismatch',
        // Fly the Song: an account made on the way back to the game (FlySong::signedUp), beside its sign_up.
        'flight_sign_up',
        // Learning tracks: a first song's practice tracks taken free with an account (tracks.claim).
        'tracks_claimed',
        // Mix downloads (mixes.claim): the free plan's last free song taken, and each refusal past it.
        'mix_free_used', 'mix_limit_reached',
        // A flight of Fly the Song as a video: an account's free one made (flightVideos.claim).
        'flight_video_free_used',
        // Parts on your own songs (docs/plus-value-plan.md, feature 1; takes.create): a new part refused past the free two,
        // and each new part started on an own song, by its owner's plan.
        'part_limit_reached', 'own_part_new:free', 'own_part_new:plus',
        // The Plus badge on shared songs turned off, and early access turned on (docs/plus-value-plan.md, feature 11).
        'plus_badge_off', 'early_access_on',
        // Its answers, by where they were given (App\Support\Mail\NewsEmails): each account's first, or a change of it.
        'news_yes:card', 'news_no:card', 'news_yes:settings', 'news_no:settings',
        // The grid video (docs/plus-value-plan.md, feature 4; RenderShareVideo): each one made, by its owner's plan, and those
        // made in HD or ending without our card.
        'grid_video_made:free', 'grid_video_made:plus', 'video_hd', 'video_mark_off',
        // A director's set link: made, opened (sets.show or the site's /set page), and its handout shown (/set/<code>/print,
        // counted apart since 2026-11-29, director path fix 12). No song, no choir.
        'set_made', 'set_opened', 'set_print',
        // A choir group started from a set with its songs (director path fix 3).
        'set_to_group',
        // Practise away: the free song taken by it (tracks.claim's for: away).
        'away_free_used',
        // Feedback: a message kept, by its topic (docs/feedback-plan.md).
        ...FeedbackCounts::serverKinds(),
        // The Plus and seats checkouts: started, refused by why, and failed at Stripe (App\Support\Billing\CheckoutCounts).
        ...CheckoutCounts::serverKinds(),
        // The first song's emails: "Email me when my next part is ready" tapped, and each email gone, by the parts sung.
        'ys_email_on', 'ys_mail:1', 'ys_mail:2', 'ys_mail:3',
        // A singing test held for a look before the boards show it (a jump, flat notes, the same items as another).
        'st_held',
        // Be the voice's ladder (docs/open-guide-voices-plan.md): a volunteer's take sent, a guide published, a take not chosen.
        'take_sent', 'guide_published', 'guide_not_chosen', 'mudeo_visit', 'mudeo_used', 'plus_started',
        // A real take that retired an AI guide (App\Support\AiVoices\AiGuides).
        'ai_replaced',
        // Hear yourself as a choir: a song asked for (its clip in), and one ready.
        'own_choir_requested', 'own_choir_ready', 'own_choir_again', 'own_choir_own',
        // A choir with friends (docs/choir-together-plan.md): invites made and opened, friends joined and their parts
        // ready, a song's voices once a friend's are in (2, 3, or 4 and more), and a joiner's own first song later.
        'own_choir_invite_made', 'own_choir_invite_opened', 'own_choir_joined', 'own_choir_friend_ready',
        'own_choir_voices_2', 'own_choir_voices_3', 'own_choir_voices_4', 'own_choir_friend_own',
        // An app start (auth.config) with a country and without one (XX, T1): geo_rights' unknown-country share.
        'cfg_country', 'cfg_no_country',
        // A choir's seat pack bought, by size (the seats before flat plans; kept for their history).
        'seats_bought_10', 'seats_bought_20', 'seats_bought_50',
        // Flat choir plans: a director's trial started, a plan's first payment by plan, and a plan asked for by invoice;
        // since 2026-12-01, a plan chosen by card and an invoiced plan's first invoice paid, apart (the digest's choir
        // plans table). Never the group or who bought it.
        'choir_trial_started', 'choir_paid:choir_25', 'choir_paid:choir_60', 'choir_paid:larger', 'choir_paid:founding', 'choir_invoice_requested',
        'choir_card_chosen', 'choir_invoice_paid',
        // The choir's outcomes over time (App\Support\OwnChoir\ChoirCounts; Hillel, 2026-11-23).
        ...ChoirCounts::kinds(),
        // The AI features choice by age band (docs/ai-optional-plan.md): at sign-up, the one-time card, a switch.
        ...AiChoice::serverKinds(),
        // The choir wait (2026-11-24): its one email, turned off, and how long after ready a choir was heard.
        ...ChoirWait::serverKinds()],

    // A shared link's page opened, counted by the server as so:<surface> (docs/retention-plan.md, sharing): a shared
    // song's page, an invite to sing a part, Hillel's invite link, a choir group's join link, a challenge. By surface
    // only, never the token, the song or anyone.
    'shared_pages' => ['song', 'invite', 'app', 'group', 'challenge'],

    // Growth's sources (docs/admin-growth-plan.md): the campaign tags of our own ?ref= links, kept
    // as written. Any other tag is grouped (h-* "harmony", c-* "coach", else "other"), so no
    // harmony's or coach's id, and no one-off tag, is ever kept. A new campaign adds its tag here.
    // The subreddits we post in (marketing adds one before its first post): their tags count as written
    // (reddit-choir, or with a campaign's suffix, reddit-choir-dec); any other reddit-* is counted as reddit-other,
    // so nobody can mint sources (the CPU review, 2026-11-21).
    'reddit' => ['acappella', 'barbershop', 'choir', 'choralmusic', 'churchmusic', 'judaism', 'karaoke', 'laravel', 'opensource', 'playmygame', 'selfhosted', 'sheetmusic', 'sideproject', 'singing', 'vocalists', 'vuejs', 'worshipleaders'],
    // New embedding sites a day kept by name before the rest are counted as embed-other.
    'new_embed_hosts_a_day' => 5,

    'sources' => ['plus-welcome', 'choir-share', 'choir-song', 'choir-home', 'choir-about', 'choir-footer', 'your-choir', 'ai-harmony-singing', 'choir-jewish', 'for-learners', 'for-singers', 'hn', 'mudeo', 'songs', 'song-page', 'part-page', 'part-page-set', 'carols', 'lesson-page', 'course-page', 'courses-hub', 'features-course', 'lesson-try', 'warmups', 'intervals', 'chords', 'voice-types', 'voice-list', 'tools', 'tools-embed', 'share-range', 'share-pitch-matching', 'share-interval-ear-training', 'share-chord-ear-training', 'share-lesson', 'for-choir-directors', 'for-choirs-footer', 'for-choirs-songs', 'for-choirs-collection', 'for-choirs-carols', 'for-choirs-pricing', 'for-choirs-landing', 'for-choirs-course', 'for-choirs-help', 'for-choirs-set', 'features-choirs', 'social', 'reddit', 'producthunt', 'newsletter', 'press',
        // The improvement loop: the verify email's next lesson, the day's part (/today), and the thread back.
        'welcome', 'today', 'back-link', 'back-calendar', 'part-email',
        // Play along's ways in (docs/play-along-plan.md): the ukulele and guitar tuners' Play along, the chord pages, the
        // guitar and ukulele players' page; song-play is a song page's "Play it on ukulele or guitar".
        'uke-tuner', 'guitar-tuner', 'chords-page', 'for-players', 'song-play',
        // A part page's Welcome back line into the app, where the singer left off (ai-choir-page, 2026-12-01).
        'part-back',
        // The site's /singing-test page's "Take the test" into the app (ai-choir-page, for ai-voice, 2026-12-03).
        'singing-test-page',
        // The game's own page, /fly-the-song on the site (App\Support\Pages\FlyPage), and its card on /tools.
        'games-page',
        // Is this part for me?'s way into the app, from a part page's Sing it (docs/next-features-2026-11-29.md, feature 2).
        'part-fit',
        // A song page's card (App\Support\Templates\FlySong), into the game.
        'song-fly',
        // A song part page's Fly the alto: the card under its player, and the painting once the part has played through.
        'part-fly', 'part-fly-end',
        // Fly the Song's card on every other family of public pages (App\Support\Site\FlyPitch).
        'fly-home', 'fly-tool', 'fly-course', 'fly-guide', 'fly-songs', 'fly-reference', 'fly-warmup', 'fly-for',
        // Hear yourself with the other parts: the part page's way into the app after a Sing it run (next batch 2026-11-30, item 1).
        'part-sung',
        // A director's handout: its set link and its part pages' QR codes; and the set's page, its links to each part
        // (director path fix 12).
        'handout', 'set',
        // Send it to someone: the card's link to the harmony.
        'gift',
        // A share video's end card: its short link, /v/<id> (docs/plus-value-plan.md, feature 4).
        'share-video',
        // The day 7 share's link (docs/next-features-2026-11-29.md item 6).
        'week',
        // The choir trial's two emails to the director (docs/director-path-v2.md fix 9).
        'trial-email',
        // Each share surface's tag (share-lesson was already one; never folded, as every share- tag).
        ...array_values(array_diff(array_map(static fn (string $surface): string => 'share-'.$surface, $shareSurfaces), ['share-lesson'])),
    ],
    // The onboarding funnel (App\Actions\Counts\Funnel, docs/onboarding-review.md section 4): each a
    // device's first, counted once per device by the app (f_site_start by the landing), in the
    // funnel's order. Arrivals are f_arrive plus f_arrive_start (one or the other, never both).
    'funnel' => [
        'f_site_start', 'f_arrive', 'f_arrive_start', 'f_mic', 'f_note', 'f_note_skip', 'f_lesson1', 'f_chord', 'f_lesson2', 'f_lesson3', 'f_unit1',
        'f_goal', 'f_install', 'f_name', 'f_account', 'f_share', 'f_remind', 'f_take', 'f_harmony', 'f_day2', 'f_week1', 'f_goal_met',
        // Experiments' longer reads (docs/experiments-plan.md, slice 4): back on day 7, and Plus
        // started on this device (the server's plus_started can't know a device's arm).
        'f_day7', 'f_plus',
        // Back on any of days 14 to 20 (keep1's guardrail).
        'f_day14',
        // A first lesson finished with a star in any course, the free one included: where a free
        // tool's or a page's first lesson in another course leads (the growth pull's sources).
        'f_course_lesson',
        // A dated reason to come back made on the arrival day: a rehearsal day picked or reminders on (part1's leading
        // measure, docs/part1-test-plan.md).
        'f_plan',
        // Engagement firsts (Hillel, 2026-12-21: "how far do they get, what features do they use"; part1's measures): a part
        // of the song a song or part page brought them for kept, two parts of it, a part of another song; their AI choir
        // made (seen ready); a practice tool in Sing (By heart, a loop, slower, the tempo ladder).
        'f_song', 'f_song_parts', 'f_song_other', 'f_choir', 'f_practice',
    ],

    // The asks, each counted as ask_<name>_shown (first time only) and ask_<name>_yes.
    // acct_course_<place>: the course's account ask by where it was met (the home's lesson card, a
    // lesson, the course map, a course's page), beside acct_course's total; its Not now is the total's alone.
    'asks' => ['install', 'account', 'name', 'share', 'goal', 'remind', 'acct_week', 'acct_songs', 'acct_unit', 'acct_risk', 'acct_settings', 'acct_course',
        // A library song's ask after its first phrase, sung as a guest.
        'acct_phrase',
        'acct_course_home', 'acct_course_lesson', 'acct_course_map', 'acct_course_page',
        // The thread back's nudge (docs/retention-plan.md; its Not now is ask_nudge_not in kinds), then the calendar entry
        // that replaced it at the wrap (2026-11-29).
        'nudge', 'calendar'],

    // The A/B experiments are in the registry (the experiments table, Admin > Experiments;
    // docs/experiments-plan.md), not here. A test is read by, and guarded with, funnel steps.

    // Well-known crawlers, matched in the user agent (any case; App\Support\Stats\Crawler): their counts are
    // dropped, every kind alike, and the agent is never kept. Names only, never a bare "bot" (a phone
    // brand's agent can hold it).
    'crawlers' => [
        'googlebot', 'google-inspectiontool', 'googleother', 'adsbot-google', 'mediapartners-google', 'storebot-google', 'apis-google',
        'bingbot', 'bingpreview', 'adidxbot', 'msnbot', 'duckduckbot', 'yandexbot', 'baiduspider', 'applebot', 'seznambot', 'petalbot',
        'ahrefsbot', 'semrushbot', 'mj12bot', 'dotbot', 'rogerbot', 'screaming frog', 'bytespider', 'gptbot', 'oai-searchbot', 'chatgpt-user',
        'claudebot', 'claude-user', 'claude-searchbot', 'perplexitybot', 'ccbot', 'amazonbot', 'meta-externalagent', 'facebookexternalhit',
        'twitterbot', 'linkedinbot', 'slackbot', 'discordbot', 'telegrambot', 'whatsapp', 'pinterestbot', 'chrome-lighthouse',
        // A scripted browser that says so (Puppeteer's and Playwright's default agents; the coordinator, 2026-11-14).
        'headlesschrome', 'phantomjs',
    ],

    // The weekly drop-off report (App\Actions\Growth\Dropoffs; docs/retention-plan.md, "Detect"): a step fewer than
    // `floor` devices reached in the week is "too few to tell", never a drop; a drop is a pass-through more than
    // `margin` below its neighbours' median or its own four weeks before. Set with the coordinator at the first review.
    'dropoffs' => ['floor' => 30, 'margin' => 0.15],

    // Changes in what's counted that make the days before read differently (docs/growth-compare-plan.md,
    // section 6): Growth says so beside a comparison whose baseline lies before one. Never adjusted.
    // The first song launch (docs/launch-2026-12-12.md): the growth pull's `launch` section reads before and after it.
    'launch_day' => '2026-12-12',

    'breaks' => [
        '2026-11-08' => ['kinds' => '*', 'note' => 'crawlers'],
        '2026-11-12' => [
            // The app first sent ft:<feature> and br:<n> on 12 November, about 04:05 UTC (build dde69063a; retention and
            // frontend). The fill-in from what a device already held is never sent as ft, and br waits for it.
            ['kinds' => ['ft:*', 'br:*'], 'note' => 'ft and br begin; 13 November is the first whole day'],
            // Until push167 (ed6f180c4, about 04:45 UTC; the fix 6a60dac25), a guest's view of the course wall also
            // counted as lesson 2's start (retention and the coordinator).
            ['kinds' => ['lesson_start', 'fl_s:1-match', 'fs_r:1-match.0'], 'note' => 'wall views no longer count as starts; 13 November is the first whole day'],
        ],
        // About 74 app arrivals tagged ref=lesson-page that did nothing else: a crawler running the lesson pages' script
        // and following their /learn links, whose agent no list named (Hillel saw the jump in Admin; the coordinator).
        '2026-11-14' => [
            ['kinds' => ['f_arrive', 'f_arrive_start', 'app_open', 'br:0'], 'note' => 'a crawler opened the app from the lesson pages; arrivals, app opens and breadth 0 read high'],
            // From deploy 743b36b4, healthy about 17:05 UTC (frontend2's 56ea8aee1): what a page sent on load waits for a
            // person's first press, key, touch or wheel, and a webdriver browser sends nothing. boot_failed counts at once
            // when its screen is visible, so it isn't one of these.
            ['kinds' => ['app_open', 'open_game', 'open_serious', 'app_day', 'app_week', 'app_month', 'f_arrive', 'f_arrive_start', 'f_day2', 'f_week1', 'f_day7', 'f_day14', 'f_account', 'f_name', 'f_install', 'sv_*', 'site_visit'],
                'note' => 'counted only once a person touches the page (a press, key, touch or wheel), never from a webdriver browser; these read lower from here (deploy 743b36b4, about 17:05 UTC); 15 November is the first whole day'],
        ],
        // Deploy 55168d21, live about 15:45 UTC (ai-voice).
        '2026-12-01' => [
            // ai-frontend's fa9639cd1: a return counts once per local day, not only when the UTC day changes, so the
            // Americas' evening arrivals back the next day and Asia's late ones count (about 1 in 5 day-1 returns had not).
            ['kinds' => ['back_d1', 'back_d7', 'back_d14', 'back_d30', 'back_w1', 'back_d1:*', 'back_d7:*', 'back_d14:*', 'back_w1:*'],
                'note' => 'a return counts on each local day, not only when the UTC day changes; returns read higher from here (deploy 55168d21, about 15:45 UTC); 2 December is the first whole day'],
            // ai-design's Now 1 (fb173ebd5): lesson 1's end and the full course wall offer tomorrow in the calendar,
            // counted as cal_tomorrow_shown/tap by place and cal_at by the time; only the compact wall still counts
            // back_cal_tap.
            ['kinds' => ['back_cal_tap', 'cal_tomorrow_shown:*', 'cal_tomorrow_tap:*', 'cal_at:*'],
                'note' => 'the full wall\'s calendar counts cal_tomorrow_tap:wall and cal_at, so back_cal_tap reads lower (the compact wall only); cal_tomorrow_* and cal_at begin (deploy 55168d21, about 15:45 UTC); 2 December is the first whole day'],
            // Deploy a66c692e, live about 18:18 UTC (ai-voice). ai-frontend's dee701ad4: the home-screen app's first open
            // with no record counts f_arrive_installed (an iPhone install starts its own storage, not a new person), and
            // arrivals and returns carry :phone or :desktop. With 1cdff309a: a browser whose first open is signed in, with
            // an account day before today, counts no f_arrive and no f_* steps (a person coming back, not arriving).
            ['kinds' => ['f_*'],
                'note' => 'installed apps\' first opens count f_arrive_installed, and a signed-in browser of an earlier account counts no arrival, so f_arrive, f_arrive_start and the f_* steps read a little lower; f_arrive_installed and the :phone/:desktop tails begin (deploy a66c692e, about 18:18 UTC); 2 December is the first whole day'],
            // ai-frontend's 1cdff309a with ai-backend's account.back.create: signed in, the app posts the return and the
            // server counts it once per account per day from the account's first day, on whichever browser; guests count
            // on the device as before.
            ['kinds' => ['back_d1', 'back_d7', 'back_d14', 'back_d30', 'back_w1', 'back_d1:*', 'back_d7:*', 'back_d14:*', 'back_w1:*'],
                'note' => 'signed in, a return is the account\'s, once a day from its first day on any browser: an account back on a second browser counts as a return, not twice; back_d7/d14:song.* begin (deploy a66c692e, about 18:18 UTC); 2 December is the first whole day'],
            // The week song (ai-frontend's 4e0ae56c1): its card's counts and week_song_pick:d<k> begin.
            ['kinds' => ['week_song_*'],
                'note' => 'the week song\'s counts begin (deploy a66c692e, about 18:18 UTC); 2 December is the first whole day'],
        ],
        '2026-12-03' => [
            // Deploy 3bf55353, live about 12:41 UTC (ai-voice), with 719ec04c3: the AI harmony page's visits are their own
            // site section, sv_ai, where they counted as sv_other.
            ['kinds' => ['sv_other', 'sv_ai'],
                'note' => 'the AI harmony page counts as its own section, sv_ai, so sv_other reads lower and sv_ai begins (deploy 3bf55353, about 12:41 UTC); 4 December is the first whole day'],
            // With it, ai-design's 7722567fa: the AI choir's steps before the take.
            ['kinds' => ['oc_step:*'],
                'note' => 'the AI choir\'s steps before the take (terms, sign-in, headphones, ready) begin (deploy 3bf55353, about 12:41 UTC); 4 December is the first whole day'],
        ],
        // Lesson 1's chord plays by itself again from the held note, as before 23 November (7be0d5f0a), and the live chord is
        // offered after it (ai-frontend; Hillel, 7 December).
        '2026-12-07' => [
            ['kinds' => ['f_chord', 'chord_live_start', 'chord_live_heard'],
                'note' => 'lesson 1\'s chord plays by itself and f_chord counts at its end, so f_chord reads higher; chord_live_* count only the live chord offered after it; 8 December is the first whole day'],
            // Deploy 550060a8, live at 16:23 UTC (ai-voice), with bfd39aa87: the price's own counts (Hillel's sales review).
            ['kinds' => ['sv_other', 'sv_pricing', 'sv_directors'],
                'note' => 'the pricing page and the choir directors\' page count as their own sections, so sv_other reads lower and sv_pricing and sv_directors begin (deploy 550060a8, 16:23 UTC); 8 December is the first whole day'],
            ['kinds' => ['checkout_started:*', 'checkout_failed:*'],
                'note' => 'a Checkout that fails at Stripe is counted (checkout_failed begins), where it counted as nothing; and someone who leaves Stripe without paying can try again at once, so checkout_started may read higher (deploy 550060a8, 16:23 UTC); 8 December is the first whole day'],
            // Deploy a42eb96f, live at 18:00 UTC (ai-voice): the app's half.
            ['kinds' => ['plus_page_shown:*', 'checkout_open:*'],
                'note' => 'the Plus page\'s openings, by where from, and Stripe\'s window not opening in the installed app begin (deploy a42eb96f, 18:00 UTC); 8 December is the first whole day'],
        ],
        // Deploy bae7b8f5, live by 12:33 UTC (ai-voice), with ai-frontend's bae7b8f52: three more of the AI choir's steps.
        '2026-12-08' => [
            ['kinds' => ['oc_step:email', 'oc_step:take', 'oc_step:signed_in'],
                'note' => 'three more of the AI choir\'s steps begin: the stop to confirm an email, a take begun on a device ready that day, and, once a device, one that saw the sign-in card back signed in (deploy bae7b8f5, by 12:33 UTC); 9 December is the first whole day'],
            // Deploy 6ffd5e2d, live by 21:05 UTC (ai-voice): the AI choir's new recording screens and its review (ai-frontend).
            ['kinds' => ['choir_take_sent', 'oc_step:review'],
                'note' => 'a take is sent to the AI choir only by a tap, after its review, so choir_take_sent reads lower for each take started; oc_step:review, the review seen, begins (deploy 6ffd5e2d, by 21:05 UTC); 9 December is the first whole day'],
            ['kinds' => ['choir_auto_started', 'choir_hold_listened', 'choir_start_now', 'choir_hold_sang_again'],
                'note' => 'a choir no longer starts by itself after a wait: choir_auto_started, choir_hold_listened and choir_start_now stop, and choir_hold_sang_again counts stopping a choir before it begins (deploy 6ffd5e2d, by 21:05 UTC); 9 December is the first whole day'],
        ],
        // The experiments' engagement measures (part1's, ai-frontend): counted from this deploy, so earlier arrivals have none.
        '2026-12-21' => [
            ['kinds' => ['w1_day', 'w1_take', 'w1_min', 'f_song', 'f_song_parts', 'f_song_other', 'f_choir', 'f_practice'],
                'note' => 'week one\'s days, takes and minutes in kept takes, and the song, AI choir and practice firsts begin; devices that arrived before have none; 22 December is the first whole day'],
            ['kinds' => ['kite_start', 'kite_end', 'kite_song'], 'note' => 'Evening Kite\'s counts begin, staff\'s plays of the prototype only'],
            ['kinds' => ['kite_share', 'kite_harmony'], 'note' => 'the flight game\'s shares and harmony flights begin, staff\'s plays of the prototype only'],
            // The parts limit (docs/plus-value-plan.md, feature 1; Hillel, "now"): a free account's own song takes 2 parts, a third
            // needs Plus; library songs, lessons and choir songs never. Its read is before and after; part1's arms both get it.
            ['kinds' => ['f_take', 'f_week1', 'w1_take', 'w1_min', 'f_harmony', 'take_recorded', 'song_created', 'part_limit_reached', 'own_part_new:*', 'plus_sheet_shown:part_limit', 'plus_sheet_tap:part_limit', 'plus_page_shown:part_limit', 'checkout_started:*'],
                'note' => 'the parts limit goes on: a free account\'s third part on a song of its own needs Plus (library songs, lessons and choir songs never), and part_limit_reached, own_part_new and the part_limit sheet begin; 22 December is the first whole day'],
        ],
        // Fly the Song's whole way (Hillel, 2026-12-23), as the game opens to everyone.
        '2026-12-23' => [
            ['kinds' => ['kite_start', 'kite_end', 'kite_song', 'kite_share', 'kite_harmony', 'flight_video'],
                'note' => 'Fly the Song opens to everyone, so its counts are people\'s plays from here; before, staff\'s plays of the prototype only'],
            ['kinds' => ['flight_open', 'flight_mic', 'flight_again', 'flight_with', 'flight_watched', 'flight_sign_up', 'fly_s:*', 'fly_d:*'],
                'note' => 'the game opened, its mic allowed, a flight watched again, one flown with a friend\'s, a shared one watched, an account made from the game, and flights by song begin; 24 December is the first whole day'],
            ['kinds' => ['flight_own', 'plus_sheet_shown:flight_voice', 'plus_sheet_tap:flight_voice'],
                'note' => 'singing with yourself comes to Fly the Song: a flight flown to the end over the singer\'s own last one, and the Plus sheet for a third voice, begin; 24 December is the first whole day'],
        ],
        '2026-12-24' => [
            ['kinds' => ['flight_keep_shown', 'flight_keep_tap', 'flight_film_offered', 'flight_film_unable', 'flight_link', 'flight_hers_on', 'flight_round_on', 'flight_video_free_used', 'plus_sheet_shown:flight_friends', 'plus_sheet_tap:flight_friends', 'plus_resumed:video_flight', 'plus_resumed:flight_friends'],
                'note' => 'Fly the Song\'s new start and end screens: keeping a guest\'s flight, a link made, the film offered, an account\'s first flight video free, friends singing with a flight on Plus and the way back from paying begin; 25 December is the first whole day'],
            // Deploy 41444757e, live about 17:52 UTC, with Admin > Flights.
            ['kinds' => ['flight_from:*', 'flight_flew:*', 'flight_second'],
                'note' => 'how Fly the Song was opened, the first flight started by that way in, and a second flight in the same opening begin (deploy 41444757e, about 17:52 UTC); 25 December is the first whole day'],
        ],
        // A start whose files don't all come is asked for once more, and may reload once, before the screen (js/boot-watch.js).
        '2026-12-27' => [
            ['kinds' => ['boot_failed', 'boot_again'],
                'note' => 'a failed start is asked for again by itself, and reloads once if it must, before "couldn\'t load" shows, so boot_failed reads lower; boot_again, a start that came on the second asking, begins; one that a reload mended isn\'t counted; 28 December is the first whole day'],
        ],
        // Everything built and held, switched on (Hillel, 2026-12-29).
        '2026-12-29' => [
            ['kinds' => ['f_chord'],
                'note' => 'lesson 1\'s chord is the grand one, eight seconds where it was two, and f_chord counts at its end, so it may read a little lower; the same in both arms of part1; 30 December is the first whole day'],
            ['kinds' => ['fb_home_shown:firstWeek'],
                'note' => 'Home\'s one question may be asked in the first week, of someone with an account, and begins; 30 December is the first whole day'],
            ['kinds' => ['pp_offer_shown', 'pp_start', 'pp_not_now'],
                'note' => 'One path is on: past week one Home offers the six week plan on up to three days, and begins; 30 December is the first whole day'],
        ],
    ],

    // At most this many of one kind, and this many kinds, in one request.
    'max_n' => 20,
    'max_events' => 20,

];
