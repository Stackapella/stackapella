// Anonymous usage counts (decision 2026-10-28, "anonymous usage counts"; contract: counts.create):
// a few moments are counted, guests included, and sent as a batch of daily totals to our own
// server: each kind and how many, and whether someone was signed in. Nothing else: no ID and no
// device details. The onboarding funnel (js/funnel.js; Hillel's "Yes") adds its firsts and asks,
// kept on the device only to count each once, a variant ("onb1-b") that half of all devices share,
// and the ?ref= tag the device arrived with (a source many share, never an identifier). A batch goes when the browser is idle, and when the page is hidden or closed
// (sendBeacon); offline or refused, it's simply dropped. Off when the server
// says so (auth.config.usageCounts: a self-hosted install, unless its owner turned it on).

import { whenHuman } from './automated.js';
import { api, ApiError, OPERATIONS } from './api.js';
import { mockWanted } from './api-mode.js';
import { account, ref } from './stores/account.js';
import { variant as funnelVariant } from './funnel.js';
import { enrolledVariants } from './experiments.js';

// Sign-ups are counted by the server itself (every way in, web and apps), so the app never sends one.
export const KINDS = new Set(['app_open', 'app_day', 'app_week', 'app_month', 'lesson_start', 'lesson_done', 'unit_done', 'song_created', 'take_recorded', 'share_created', 'harmonise_used', 'export_done', 'result_shared']);
// The funnel's steps and asks (docs/onboarding-review.md, section 4), each counted once per device by js/funnel.js.
const FUNNEL = ['f_day7', 'f_plus', 'f_arrive', 'f_arrive_start', 'f_arrive_installed', 'f_mic', 'f_note', 'f_note_skip', 'f_lesson1', 'f_chord', 'f_lesson2', 'f_lesson3', 'f_unit1', 'f_goal', 'f_install', 'f_name', 'f_account', 'f_share', 'f_remind', 'f_take', 'f_harmony', 'f_day2', 'f_week1', 'f_goal_met', 'f_day14', 'f_course_lesson', 'f_plan', 'f_song', 'f_song_parts', 'f_song_other', 'f_choir', 'f_practice'];
const NUDGES = ['acct_week', 'acct_songs', 'acct_unit', 'acct_risk', 'acct_settings', 'acct_course', 'acct_phrase']; // the account nudges' asks
const ASKED = ['install', 'account', 'name', 'share', 'goal', 'remind', 'nudge', ...NUDGES].flatMap((ask) => [`ask_${ask}_shown`, `ask_${ask}_yes`]);
for (const kind of [...FUNNEL, ...ASKED]) KINDS.add(kind);
// The experiments' week-one engagement (docs/part1-test-plan.md): days the app was opened (js/funnel.js), takes kept and whole
// minutes of kept takes (stores/session.js), in the arrival day and the six after it (js/funnel.js inWeekOne).
for (const kind of ['w1_day', 'w1_take', 'w1_min']) KINDS.add(kind);
// Be the voice (js/be-the-voice.js; the engagement review's section 5): the pool, the invitation, its answers, the
// guest's run back and where a send stopped. Mirrors server/config/counts.php; take_sent and guide_published are the server's.
for (const kind of ['bv_sung', 'bv_shown', 'bv_later', 'bv_share_tap:guest', 'bv_share_tap:member', 'bv_resume', 'bv_stop:age', 'bv_stop:email', 'bv_stop:check', 'bv_stop:upload', 'bv_stop:beta', 'bv_sheet_tap']) KINDS.add(kind);
// Fly the Song (views/kite.js, a staff-only prototype; kite_ its legacy names): a flight started, one flown to the end, its
// song or part page opened, its rings shared, and a flight that flew a harmony ring. Its AI choir
// (components/flight-choir.js): offered at a flight's end, asked for, and heard behind it.
for (const kind of ['kite_start', 'kite_end', 'kite_song', 'kite_share', 'kite_harmony', 'flight_video', 'flight_choir_offered', 'flight_choir_asked', 'flight_choir_on', 'flight_hers_on', 'flight_round_on', 'flight_keep_shown', 'flight_keep_tap', 'flight_film_offered', 'flight_film_unable', 'flight_link']) KINDS.add(kind);
// The game's page opened, the mic allowed there (once an opening), a flight watched again by a tap, and one flown to the end with
// a friend's or with their own (js/flight-layers.js). (A shared flight's page counts itself, js/public/flight-page.js.)
for (const kind of ['flight_open', 'flight_mic', 'flight_again', 'flight_with', 'flight_own']) KINDS.add(kind);
// How the game was opened and the first flight started in that opening, by its door (js/flight-songs.js flightDoor), and a second one there.
for (const door of ['card', 'page', 'shared', 'link', 'kept', 'none']) for (const kind of ['flight_from', 'flight_flew']) KINDS.add(`${kind}:${door}`);
for (const kind of ['flight_second', 'flight_today_shown', 'flight_today_flown']) KINDS.add(kind);
// AI voices (docs/ai-voices-build-plan.md, phase 1): a playback start in which at least one AI part sings (js/ai-voices.js).
KINDS.add('ai_heard');
// Practise the set (docs/practice-playlist-plan.md): a set started, and Repeat my part used.
for (const kind of ['set_play', 'set_repeat']) KINDS.add(kind);
// Choir plans (docs/plus-sales-plan.md, "The counts"): a plan sheet shown and its plan tapped, by where it showed.
for (const surface of ['set', 'group_new', 'trial_rehearsal', 'trial_end']) for (const kind of ['plan_offer_shown', 'plan_offer_tap']) KINDS.add(`${kind}:${surface}`);
// Class licences (docs/class-license-plan.md, components/class-licence.js): the panel shown, and card or invoice tapped.
for (const kind of ['class_license_shown', 'class_license_tap:card', 'class_license_tap:invoice']) KINDS.add(kind);
// The Plus sheet (components/plus-moment.js): shown, and Get Plus tapped. The server counts the checkouts started and refused.
for (const kind of ['plus_sheet_shown', 'plus_sheet_tap']) KINDS.add(kind);
// Checkout in the installed app (stores/plan.js openStripe): its window didn't open, and Continue to payment tapped.
for (const kind of ['checkout_open:blocked', 'checkout_open:link']) KINDS.add(kind);
// Practise away (views/practise-away.js): the set started (Plus, or the free song). The server counts away_free_used.
KINDS.add('away_play');
// Plus finishing what was tapped (docs/next-batch-2026-11-30.md item 2): back from Checkout, the export made, by surface.
for (const surface of ['track', 'pack', 'mix_download', 'stems', 'choir_download', 'video_flight', 'flight_friends']) KINDS.add(`plus_resumed:${surface}`);
// The next part of your song (js/next-part.js): its line shown (a day), tapped and sung; and a song reaching n parts sung.
for (const kind of ['np_shown', 'np_open', 'np_done', ...[2, 3, 4, 5, 6, 7, 8].map((n) => `parts_n:${n}`)]) KINDS.add(kind);
// Hold the notes (components/guided-notes.js, behind guided_capture): the way chosen, the routine's steps, and the send.
for (const kind of ['cap_choice:song', 'cap_choice:notes', 'cap_guided_started', 'cap_range_needed', 'cap_part1_done', 'cap_redo:1', 'cap_back:1', 'cap_song_other', 'cap_sent']) KINDS.add(kind);
// Send it to someone (components/gift-card.js): a card made, by the song's kind, and how it left the device. Never the name.
for (const kind of ['gift_made:birthday', 'gift_made:carol', 'gift_made:hanukkah', 'gift_sent:share', 'gift_sent:copy', 'gift_sent:download']) KINDS.add(kind);
// Progress you can see (Brief F): Your voice viewed, and a beginner's All your measures opened.
for (const kind of ['prog_view', 'prog_all_open']) KINDS.add(kind);
// Kinds the server allows (server/config/counts.php) that the app sends but this list was missing until 2026-11-24, so
// they were dropped on the device: Hear yourself as a choir's steps, Ready by rehearsal, take-away tracks, lesson 1's live
// chord, the boot reset, a challenge accepted and the boards viewed. tool/counts_check.py now fails a count no list knows.
for (const kind of [
    'choir_failure_action_back', 'choir_failure_action_earlier', 'choir_failure_action_retry',
    'choir_failure_action_sing', 'choir_failure_repeat_edge', 'choir_failure_repeat_length',
    'choir_failure_repeat_loud', 'choir_failure_repeat_noisy', 'choir_failure_repeat_notes',
    'choir_failure_repeat_other', 'choir_failure_repeat_quiet', 'choir_failure_repeat_short',
    'choir_failure_seen_edge', 'choir_failure_seen_length', 'choir_failure_seen_loud', 'choir_failure_seen_noisy',
    'choir_failure_seen_notes', 'choir_failure_seen_other', 'choir_failure_seen_quiet', 'choir_failure_seen_short',
    'choir_first_note_done', 'choir_first_note_skipped', 'choir_headphones_no', 'choir_headphones_yes',
    'choir_intro_seen', 'choir_level_loud', 'choir_level_low', 'choir_level_ok', 'choir_listen_played',
    'choir_plus_sheet_choir_download', 'choir_plus_sheet_choir_friends', 'choir_plus_sheet_choir_settings',
    'choir_ready_seen', 'choir_settings_opened_locked', 'choir_settings_opened_plus', 'choir_song_amazing_grace',
    'choir_song_joy_to_the_world', 'choir_song_silent_night', 'choir_song_voice_capture', 'choir_take_sent', 'choir_resing_better:shown', 'choir_resing_better:tap',
    'choir_take_started', 'choir_take_warned_clipped', 'choir_take_warned_edge', 'choir_take_warned_noisy', 'choir_take_warned_quiet',
    'choir_take_warned_short', 'choir_take_warned_tune', 'choir_teaser', 'choir_try_again', 'choir_view_full', 'choir_view_recording',
    'choir_auto_started', 'choir_hold_listened', 'choir_hold_sang_again', 'choir_start_now', 'choir_stopped_after_claim', 'choir_email_opened',
    'choir_banner_closed', 'choir_banner_tap_queued', 'choir_banner_tap_tomorrow', 'choir_banner_tap_making', 'choir_banner_tap_slow', 'choir_banner_tap_ready', 'choir_banner_tap_failed',
    'st_start', 'st_done', 'st_practice', 'st_event:match', 'st_event:back', 'st_event:hold',
    // Your first song (docs/first-song-plan.md): day 1's part kept, the held note sung all the way through, parts 2 to 4, the next part offered and taken, shared.
    'ys_line', 'ys_sung', 'ys_part:2', 'ys_part:3', 'ys_part:4', 'ys_share', 'ys_next_shown:end', 'ys_next_shown:home', 'ys_next_shown:wall', 'ys_next_tap:end', 'ys_next_tap:home', 'ys_next_tap:wall',
    'choir_view_with_choir', 'chord_live_heard', 'chord_live_start', 'chord_once_more', 'rr_cal_add', 'rr_day_done', 'rr_page_pick', 'rr_home_pick',
    'rr_plan_made', 'rr_ready_check', 'tracks_made:louder', 'tracks_made:without', 'tracks_take',
    // Every part's learning tracks in one tap (docs/next-features-2026-11-29.md item 1): the ZIP made, and its Plus line seen.
    'pack_made', 'pack_plus_shown', 'boot_reset', 'boot_again', 'boot_mixed',
    'challenge_accepted', 'leaderboard_viewed',
]) KINDS.add(kind);
// The first week (docs/first-week-plan.md; backend's admin.growth.firstWeek): your chord again, the skill line's change,
// day one beside day seven and its calendar entry, the first harmony line offered, opened and sung.
for (const kind of ['chord_again_shown', 'chord_again_shown:home', 'chord_again_done', 'chord_again_up', 'skill_up_shown', 'week_then_now_shown', 'week_then_now_played', 'week_cal_add', 'h1_shown:chord', 'h1_shown:home', 'h1_open', 'h1_done']) KINDS.add(kind);
// Day 7, how far you've come (docs/next-features-2026-11-29.md item 6): the offer on the first week's card, and the card sent.
for (const kind of ['wk_share_shown', 'wk_share_sent']) KINDS.add(kind);
// Tomorrow's two phrases (docs/next-features-2026-11-29.md item 4): Home's line shown (a day) and opened.
for (const kind of ['tp_shown', 'tp_open']) KINDS.add(kind);
// Hear yourself as a choir (track B; js/own-choir.js): its parts heard, Learn your part, and a real take replacing one.
for (const kind of ['own_choir_heard', 'own_choir_sing', 'own_choir_replaced', 'own_choir_download', 'own_choir_shared']) KINDS.add(kind);
for (const kind of ['gallery_add', 'gallery_cancel']) KINDS.add(kind);
for (const kind of ['song_piece_shown', 'song_piece_done', 'song_piece_skipped']) KINDS.add(kind); // song pieces in lessons (docs/song-snippets-plan.md) // the choir gallery's consent sheet (docs/choir-gallery-plan.md)
// "I already sing" (docs/feature-ideas.md item 3, js/already-sing.js).
for (const kind of ['ias_shown', 'ias_start', 'ias_pass', 'ias_fail', 'ias_part']) KINDS.add(kind);
// The take review's Keep it, for a part that came with the song (docs/ux-coherence-2026-11-29.md item 10): shown and tapped.
for (const why of ['plan', 'group', 'page']) for (const kind of ['came_shown', 'came_keep']) KINDS.add(`${kind}:${why}`);
// A part page's Sing it, then the app: a take recorded from that arrival (docs/next-batch-2026-11-30.md item 1).
KINDS.add('ps_take');
// The Home redesign (2026-12-02): Explore shown and each tile's tap, Your voice's tap, the one card shown, the singing test
// started from Home, Today's test pick, and the director's Your choir card (ai-backend's kinds, the same names).
for (const kind of ['home_explore_shown', 'home_voice_tap', 'home_choir_card_tap', 'home_today_test_shown', 'home_today_test_tap']) KINDS.add(kind);
for (const tile of ['test', 'ai_choir', 'play_along', 'warmups', 'be_voice', 'lead_choir', 'tools', 'gift', 'requests', 'history']) KINDS.add(`home_explore_tap:${tile}`);
// The ways into Fly the Song (the fly_song switch): Home's card shown and tapped, and the song sheet's. (The public pages' card counts itself, js/public/fly-pitch.js.)
for (const kind of ['home_fly_shown', 'home_fly_tap', 'sheet_fly_tap']) KINDS.add(kind);
// Its announcement on Home (components/fly-news.js): shown, opened by Fly Twinkle, and closed. The
// question about news by email is home_card_shown:news, and its answers are the server's (news_yes:, news_no:).
for (const kind of ['fly_news_shown', 'fly_news_tap', 'fly_news_close']) KINDS.add(kind);
for (const kind of ['home_card_shown:rehearsal', 'home_card_shown:choir_panel', 'home_card_shown:news', 'home_card_shown:install', 'home_card_shown:remind', 'home_card_shown:first_week', 'home_card_shown:plus', 'home_card_shown:joined', 'home_card_shown:your_choir', 'home_card_shown:name']) KINDS.add(kind);
for (const kind of ['st_start:home_today', 'st_start:explore', 'st_start:voice']) KINDS.add(kind);
// The way a return came (back_via, js/usage.js backVia): the calendar entry, day one's welcome email, another link, or none.
for (const way of ['calendar', 'welcome', 'link', 'direct']) KINDS.add(`back_via:${way}`);
// Learn it by heart (docs/by-heart-plan.md): the step begun, each pass sung through, and all three.
for (const kind of ['bh_start', 'bh_pass:1', 'bh_pass:2', 'bh_pass:3', 'bh_done']) KINDS.add(kind);
// One song for the week (retention item 4): the ask shown, a pick, its Not now, its line at a lesson's end and Sing it.
for (const kind of ['week_song_shown', 'week_song_pick', 'week_song_not', 'week_song_end', 'week_song_sing']) KINDS.add(kind);
// Its returns and their denominator (ai-backend's ReturnTails::songKinds): back on day 7 or 14 with a song picked, by how
// the app was opened, and each pick by the day since arrival it was made on (so Admin lines picks up with arrival days).
for (const back of ['back_d7', 'back_d14']) for (const how of ['app', 'browser']) KINDS.add(`${back}:song.${how}`);
for (let k = 1; k <= 6; k++) KINDS.add(`week_song_pick:d${k}`);
// Play along (docs/play-along-plan.md, section 5): I play on by instrument and off, a song played along, the Easy chords,
// capo and key changed, a played take, a pedal or arrow key, and back on day 7 after turning it on.
for (const kind of ['pa_on:guitar', 'pa_on:ukulele', 'pa_on:baritone', 'pa_off', 'pa_song', 'pa_easy', 'pa_capo', 'pa_key', 'pa_take', 'pa_pedal', 'pa_d7']) KINDS.add(kind);
// The song offer and its detour (docs/song-snippets-plan.md sections 2 and 3, js/song-offer.js).
// The AI choir's steps up to a take (js/choir-steps.js).
for (const kind of ['oc_step:signin', 'oc_step:signed_in', 'oc_step:terms', 'oc_step:email', 'oc_step:headphones', 'oc_step:ready', 'oc_step:take', 'oc_step:review']) KINDS.add(kind);
for (const kind of ['song_offer_shown', 'song_offer_open', 'song_offer_ask_shown', 'song_offer_ask_open', 'song_offer_ask_not', 'song_detour_back', 'song_detour_done']) KINDS.add(kind);
// What's been built since (Hillel: "update the admin usage page with all of the new stuff, ie
// courses, etc"): the skins, the Plus courses' extras, Hum a tune, the studio, the onboarding's
// asks and Melody first. Still a number per kind per day; nothing about who.
for (const kind of [
    'rewards_on', 'rewards_off',
    'sharpen_up', 'then_now', 'keep_song', 'fact_source',
    'hum_start', 'hum_click', 'hum_tap', 'hum_found', 'hum_saved',
    'take_use', 'take_undo', 'track_add', 'track_rename', 'exp_song', 'exp_practice', 'exp_stems', 'exp_sheet', 'sheet_import',
    'share_note', 'card_named', 'su_progress', 'su_reminders', 'su_share', 'su_boards', 'card_day2',
    // A friend arriving from lesson 1's note card (docs/improvement-log.md, row 4): asked for theirs, and theirs found.
    'note_friend_seen', 'note_friend_found',
    // The account nudges: an account made, by what asked for it, and each nudge's Not now.
    'su_week', 'su_flight', 'su_songs', 'su_unit', 'su_risk', 'su_school', 'su_groups', 'su_friends', 'su_voice', 'su_plus', 'su_template', 'su_sheet', 'su_settings', 'su_daily',
    ...NUDGES.map((ask) => `ask_${ask}_not`),
    'sug_melody', 'sug_part', 'sug_switch',
    'daily_viewed', 'daily_sung',
    // A guest's taste of a library song (Hillel, 2026-11-15): its first phrase sung along, before the account's invitation.
    'phrase_sung',
    'ask_nudge_not', // the wrap's Nudge me tomorrow, put off (docs/retention-plan.md, idea 2)
    'cal_tomorrow_shown', 'cal_tomorrow_tap', // the wrap's Add tomorrow to my calendar (Hillel, 2026-11-29: it replaced the nudge)
    'sheet_my_voice', // the song sheet's My voice chosen (the sheet's UX review, 2026-11-29)
    'home_choir_way', // Home's Lead a choir? Start a choir group, tapped (the whole-app UX review, item 11)
    // Coming back (docs/retention-plan.md, section 8): days 1, 7, 14 and 30 since this device arrived, and once in days 1 to 6.
    'back_d1', 'back_d7', 'back_d14', 'back_d30', 'back_w1', 'sang_back',
    // Their tails (retention item 1): day one's furthest step and how the return was opened; and day one's steps, reached at least.
    ...['back_d1', 'back_w1', 'back_d7', 'back_d14'].flatMap((back) => ['none', 'note', 'lesson1', 'lesson3', 'take', 'harmony'].flatMap((step) => [`${back}:${step}.app`, `${back}:${step}.browser`])),
    ...['note', 'lesson1', 'lesson3', 'take', 'harmony'].map((step) => `f_step:${step}`),
    // Phone or desktop (the coming back plan's decision 5): beside each arrival and the returns of days 1, 7 and 14 and week one.
    ...['f_arrive', 'f_arrive_start', 'f_arrive_installed', 'back_d1', 'back_w1', 'back_d7', 'back_d14'].flatMap((kind) => [`${kind}:phone`, `${kind}:desktop`]),
    // A choir group's path, each a device's first (js/funnel.js first): the start sheet shown, a group made, its link first
    // sent, an invite accepted, a director's first part given, a member's first take on a group's song.
    'grp_start', 'grp_made', 'grp_link', 'grp_joined', 'grp_assigned', 'grp_sang',
    // A range carried in from the free range test (js/tool-range.js), and the tools opened from Settings (once a week).
    'tool_range_in', 'use_tools',
    // Teaming up is Plus (docs/pricing-plan.md, top): Start a group's Plus moment shown, a paused choir's join page shown.
    'grp_plus_seen', 'grp_paused_seen',
    // A new group's link put in front of its director (docs/improvement-log.md, row 2): shown, and copied or shared from there.
    'grp_link_shown', 'grp_link_sent',
    // The thread back (docs/retention-plan.md, idea 2): the wall's Send myself the link and Add tomorrow to my calendar.
    'back_link_tap', 'back_cal_tap',
    // A way back for everyone (docs/coming-back-plan.md, Now 1): lesson 1's end and the wall, by place, and the time chosen.
    'cal_tomorrow_shown:l1', 'cal_tomorrow_tap:l1', 'cal_tomorrow_shown:wall', 'cal_tomorrow_tap:wall', 'cal_at:morning', 'cal_at:evening',
    'school_redeemed',
    // Home's Today line (docs/home-returning-plan.md): each case shown, and its taps.
    'home_today_gap_shown', 'home_today_gap_tap', 'home_today_stuck_shown', 'home_today_stuck_tap',
    'home_today_done_shown', 'home_today_done_song_tap', 'home_today_done_course_tap', 'home_today_daily_shown', 'home_today_daily_tap',
    // Today has one pick (the UX review's item 14): the next part of a song, and today's workout.
    'home_today_phrases_shown', 'home_today_phrases_tap', 'home_today_next_shown', 'home_today_next_tap', 'home_today_workout_shown', 'home_today_workout_tap',
    // Week one's returning days get the one pick (the retention batch's item 3): the lesson stopped in, the last song's next
    // phrase, and the day's workout (w1, apart from the workout past week one).
    'home_today_resume_shown', 'home_today_resume_tap', 'home_today_song_shown', 'home_today_song_tap', 'home_today_w1_workout_shown', 'home_today_w1_workout_tap',
    // Home's picks carrying a New or Carol season song (docs/retention-plan.md, idea 5): shown, and tapped.
    'home_new_shown', 'home_new_tap',
    // The mic (lesson 1.1's drop-off, 2026-11-12; js/mic-help.js, each once a page load): the why-sheet before the browser
    // asks, and its Not now; the browser asking, and yes; a refusal; and every other failure by its cause.
    'mic_primer', 'mic_primer_not', 'mic_prompt', 'mic_granted', 'mic_denied',
    'mic_failed_inapp', 'mic_failed_insecure', 'mic_failed_unsupported', 'mic_failed_notfound', 'mic_failed_inuse', 'mic_failed_other',
    // The free course's first lesson begun in an app's own browser (js/mic-help.js deviceOf), against fl_s:<its id>.
    'l1_inapp',
    // Open in Chrome tapped on the in-app card (Android): read against l1_inapp.
    'inapp_handoff',
    // Experiment mic2's arm b (docs/improvement-log.md row 11), once a lesson run: Hear it first played; Can't sing right
    // now? opened, Listen through it chosen (and heard to its end), and its way back later (the share sheet, a calendar).
    'l1_hear', 'l1_later_shown', 'l1_listen', 'l1_listen_heard', 'l1_later_link', 'l1_later_cal',
    // Train your ear (experiment ear1, arm b; components/ear-rounds.js): the panel, each round answered, all three, and Sing it tonight's calendar entry.
    'ear_shown', 'ear_round:1', 'ear_round:2', 'ear_round:3', 'ear_done', 'ear_cal',
]) KINDS.add(kind);
// Kinds with a detail, `<prefix>:<id>`: a Plus course's lessons by course, the free course by lesson.
// The server keeps only ids the courses have.
// fs_r: a free lesson's step reached, `fs_r:<lessonId>.<step>` (step from 0), once per step each time it's run.
// cl_s, cl_d and cs_r: the same for a lesson in any other course, by the lesson's own id (ids are unique across courses;
// pl_s and pl_d stay, by course, so earlier weeks still read).
// fly_s and fly_d: Fly the Song's flights started and flown to the end, by our library's song (one somebody brought is dropped by the server).
const DETAILED = new Set(['pl_s', 'pl_d', 'fl_s', 'fl_d', 'fs_r', 'cl_s', 'cl_d', 'cs_r', 'fly_s', 'fly_d']);
const MOST_EACH = 20; // the server takes 1 to 20 of a kind, and 20 kinds, in one batch
const IDLE_WAIT_MS = 30000; // a batch goes within this, when the browser is idle (never for audio)

const detailed = (kind) => DETAILED.has(kind.split(':')[0]) && /^[a-z]+_[a-z]:[a-z0-9-]{1,58}(\.\d{1,2})?$/.test(kind);

/** Counts a kind for one course or lesson: countFor('pl_d', 'vibrato'), countFor('fl_s', '1-match'). */
export function countFor(prefix, id) {
    if (id) count(`${prefix}:${id}`);
}

const queue = new Map(); // kind → how many since the last batch
const enrols = []; // experiments' arms just drawn ("short1-b"), each counted once on its own (exp_enrol)
let waiting = false;

// The song library's filters (Home's Browse all): library_filter:<group>, :all or :search, one a tap. The
// groups mirror server/config/counts.php (SongCollections::GROUPS and "more").
export const LIBRARY_FILTERS = new Set(['all', 'search', 'christmas', 'jewish-songs', 'rounds', 'spirituals', 'hymns', 'sea-shanties', 'folk-songs', 'classical', 'barbershop-songs', 'more']);
const libraryFilter = (kind) => kind.startsWith('library_filter:') && LIBRARY_FILTERS.has(kind.slice('library_filter:'.length));

// AI optional (docs/ai-optional-plan.md, "Measuring"), as server/config/counts.php allows them: the returns by state and
// band (js/ai-counts.js), and the card's events by band (views/sing.js).
const BAND = '(?:u18|18-24|25-34|35-44|45-54|55-64|65\\+|unknown|guest)';
const AIC = new RegExp(`^aic:(?:back_(?:d1|w1|d7|w4)|wk1_lessons):(?:on|off|unset):${BAND}(?::(?:0|1-2|3-5|6\\+))?$`);
const AI_HIDE = new RegExp(`^ai_hide:(?:home_choir|song_choir):${BAND}$`); // Hide AI features, by where (ai-choice.js hideAi)
const AI_USE = new RegExp(`^ai_use:(?:choir_start|choir_heard|guide_heard):${BAND}$`);
const aic = (kind) => AI_HIDE.test(kind) || AI_USE.test(kind) || (AIC.test(kind) && kind.startsWith('aic:wk1_lessons:') === (kind.split(':').length === 5));

// A human voice in the lessons (docs/human-voice-plan.md): its Play shown, played, heard out and skipped, by what it's for.
for (const group of ['hello', 'song', 'back', 'unit', 'demo']) for (const kind of ['hv_shown', 'hv_play', 'hv_auto', 'hv_end', 'hv_skip']) KINDS.add(`${kind}:${group}`); // hv_auto: it played by itself
// The voice UX review (2026-12-14, item 3): a listening round's and a self-check's recorded clips; for every clip a skip in
// its first 3 seconds (hv_early, with hv_skip) and one late or failed (hv_fail); the step's mic or Start after a demo heard
// out (hv_try:demo); and spoken lines turned on or off (Settings, or Turn off voices on a line).
for (const kind of ['hv_play:round', 'hv_end:round', 'hv_skip:round', 'hv_play:check', 'hv_end:check', 'hv_skip:check']) KINDS.add(kind);
for (const group of ['hello', 'song', 'back', 'unit', 'demo', 'round', 'check']) for (const kind of ['hv_early', 'hv_fail']) KINDS.add(`${kind}:${group}`);
for (const kind of ['hv_try:demo', 'spoken_on:settings', 'spoken_off:settings', 'spoken_off:row', 'spoken_on:row']) KINDS.add(kind);
// Spoken lines by themselves by default (Hillel, 2026-12-14): a line played again (Replay), by what it's for.
for (const group of ['hello', 'song', 'back', 'unit', 'demo']) KINDS.add(`hv_replay:${group}`);
// One path (js/one-path.js; ai-backend's counts and read, 2026-12-10): the offer and its answer, a plan day done by the
// plan's week, week 6's then and now, the next six weeks, Also started tapped; and the read's day-14 returns by the answer.
for (const kind of ['pp_offer_shown', 'pp_start', 'pp_not_now', 'pp_week6', 'pp_again', 'pp_also_tap']) KINDS.add(kind);
for (let week = 1; week <= 6; week++) KINDS.add(`pp_day_w${week}`);
for (const answer of ['start', 'not_now']) for (const kind of ['pp_back_d14', 'pp_day14']) KINDS.add(`${kind}:${answer}`);

// Feedback (docs/feedback-plan.md, "What we'd measure"), as server/config/counts.php allows them: Contact us opened, by
// where from (support.create's moments, or `direct`), the choir ask shown and answered, and Home's one question shown. (fb_sent and fb_home_sent are
// the server's.)
// The Plus sheet by where it opened (docs/plus-sales-plan.md, "The counts"), beside its totals: the surfaces the server
// allows (config/counts.php, as quoted strings).
export const PLUS_SURFACES = ['track', 'choir_download', 'stems', 'mix_download', 'choir_first', 'part_page', 'course_end', 'plan_trial', 'plan_end', 'seats_tool', 'choir_friends', 'choir_settings', 'group_start', 'invite_friend', 'private_shared', 'pack', 'away', 'part_limit', 'early_access', 'video_hd', 'video_mark', 'video_flight', 'flight_friends', 'flight_voice'];
const PLUS_SHEET = new RegExp(`^plus_sheet_(?:shown|tap):(?:${PLUS_SURFACES.join('|')})$`);
// The Plus page opened by someone not on Plus (views/plus.js), by where from: billing.checkout's moments, the site's links,
// `direct` (no ?from=) and `other` (one the page doesn't know). The server allows the same list (ai-backend's names).
export const PLUS_FROMS = ['storage_limit', 'mp3', 'stems', 'guide', 'private_template', 'settings', 'group_start', 'invite_friend', 'private_shared', 'choir_download', 'choir_song', 'choir_settings', 'choir_friends', 'mix_download', 'video_mark', 'video_hd', 'video_flight', 'flight_friends', 'flight_voice', 'pack', 'away', 'track', 'choir_first', 'course_end', 'part_page', 'plan_trial', 'plan_end', 'part_limit', 'early_access', 'landing', 'pricing', 'pricing-table', 'direct', 'other'];
const PLUS_PAGE = new RegExp(`^plus_page_shown:(?:${PLUS_FROMS.join('|')})$`);
const FB = /^(?:fb_open:(?:settings|help|error|choir_ask|mic|own_choir|boot|site_404|direct)|fb_ask:(?:shown|right|off)|fb_home_shown:(?:away|firstWeek|regular))$/;

/** Counts one `kind` (an unknown one is ignored). */
export function count(kind) {
    if (KINDS.has(kind) || detailed(kind) || libraryFilter(kind) || aic(kind) || FB.test(kind) || PLUS_SHEET.test(kind) || PLUS_PAGE.test(kind)) enqueue(kind);
}

// A share, counted as sh:<surface>.<method>: what was shared and how. The lists mirror server/config/counts.php
// (share_surfaces and share_methods); anything else is dropped, as count() drops an unknown kind.
export const SHARE_SURFACES = new Set(['song', 'lesson', 'note', 'daily', 'invite', 'challenge', 'group', 'class', 'arrangement', 'warmup', 'app', 'embed', 'page-song', 'page-part', 'page-course', 'page-lesson', 'page-carols', 'voice']);
export const SHARE_METHODS = new Set(['sheet', 'copy', 'video', 'image', 'embed']);

/** Counts a share of `surface` by `method`: countShare('daily', 'sheet') is sh:daily.sheet. */
export function countShare(surface, method) {
    if (!SHARE_SURFACES.has(surface) || !SHARE_METHODS.has(method)) return;
    enqueue(`sh:${surface}.${method}`);
    tried('share');
}

// ---- Breadth: the features this device has tried (docs/retention-plan.md, section 8; config/counts.php `features`).
// Kept here only, each with the day first used, never sent as a set: ft:<feature> once on its first use, br:<n> beside
// each day's app_day. Signed in, the account keeps the same set (account.update `tried`, merged), so a feature first used
// on another device isn't counted again here.
export const TRIED = ['lesson', 'warmup', 'singalong', 'record', 'stack', 'whole', 'course', 'create', 'share', 'together', 'tool'];
const TRIED_KEY = 'stackapella.tried'; // { at: { feature: 'YYYY-MM-DD' }, backfilled: bool }
const localDay = (at = Date.now()) => new Date(at - new Date(at).getTimezoneOffset() * 60000).toISOString().slice(0, 10);

/** What this device has tried: { at: { feature: day }, backfilled }. */
export function triedSet() {
    try {
        const kept = JSON.parse(localStorage.getItem(TRIED_KEY) || 'null');
        return { at: kept?.at && typeof kept.at === 'object' ? kept.at : {}, backfilled: !!kept?.backfilled };
    } catch (error) {
        console.info('The tried set was unreadable', error?.message ?? error);
        return { at: {}, backfilled: false };
    }
}

function keepTried(set) {
    try {
        localStorage.setItem(TRIED_KEY, JSON.stringify(set));
        return true;
    } catch (error) {
        console.info('The tried set was not kept', error?.message ?? error);
        return false;
    }
}

/** A feature used: on its first use here (and not on the account already), ft:<feature>, and the account told. */
export function tried(feature, { at = Date.now() } = {}) {
    if (!TRIED.includes(feature)) return;
    const set = triedSet();
    if (set.at[feature]) return;
    set.at[feature] = localDay(at);
    if (!keepTried(set)) return; // without the record it would count on every use
    enqueue(`ft:${feature}`);
    if (account.me && !mockWanted()) api.account.update({ tried: { [feature]: set.at[feature] } }, { quietly: true }).catch((error) => console.info('The tried feature was not kept on the account', error?.code ?? error));
}

/**
 * What the device already holds (stars, songs, takes, groups), filled in once WITHOUT counting (a device that had them
 * before breadth was counted), and the account's own set (signed in), also never counted again here.
 */
export function addTried(features, { at = Date.now() } = {}) {
    const set = triedSet();
    for (const [feature, day] of Object.entries(features)) {
        if (TRIED.includes(feature) && !set.at[feature]) set.at[feature] = typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : localDay(at);
    }
    set.backfilled = true;
    keepTried(set);
}

/** br:<n>, how many features this device has tried: once a day, and only once the set has been filled in. */
export function countBreadth(at = Date.now()) {
    const set = triedSet();
    if (!set.backfilled) return;
    const day = localDay(at);
    try {
        if (localStorage.getItem('stackapella.breadthDay') === day) return;
        localStorage.setItem('stackapella.breadthDay', day);
    } catch (error) {
        console.info('The breadth day was not kept', error?.message ?? error);
        return;
    }
    enqueue(`br:${Object.keys(set.at).filter((f) => TRIED.includes(f)).length}`);
}

/** A shared link's ?ref= tag for `surface` (the server's source for it): share-daily. */
export const shareRef = (surface) => `share-${surface}`;

/** Adds one to `kind` in the next batch, which goes when the browser is idle. */
function enqueue(kind) {
    queue.set(kind, (queue.get(kind) ?? 0) + 1);
    if (waiting) return;
    waiting = true;
    const run = () => {
        waiting = false;
        send();
    };
    if ('requestIdleCallback' in globalThis) requestIdleCallback(run, { timeout: IDLE_WAIT_MS });
    else setTimeout(run, IDLE_WAIT_MS);
}

/**
 * An experiment's arm drawn on this device (js/experiments.js): exp_enrol, sent once and on its own
 * with only that arm, as the arm's denominator (a device joins at the screen that differs).
 */
export function countEnrol(variant) {
    if (!/^[a-z0-9-]{3,48}$/.test(variant)) return;
    enrols.push(variant);
    count('exp_enrol');
}

/** The batch so far, taken off the queue. */
function batch() {
    const events = [...queue].slice(0, MOST_EACH).map(([kind, n]) => ({ kind, n: Math.min(MOST_EACH, n) }));
    queue.clear();
    return events;
}

/** Sends what's queued, unless counting is off or there's nothing; `leaving` when the page is going. */
export function send({ leaving = false } = {}) {
    if (!queue.size) return;
    // Until the server has said (its config not read yet), nothing goes: counting is opt-in for an install.
    if (account.config?.usageCounts !== true) {
        if (leaving || account.config) {
            queue.clear();
            enrols.length = 0;
        }
        return;
    }
    // Each arm just drawn goes alone, with only its own arm; the rest of the batch carries every arm.
    queue.delete('exp_enrol');
    for (const drawn of enrols.splice(0)) post({ events: [{ kind: 'exp_enrol', n: 1 }], signedIn: !!account.me, variants: [drawn] });
    if (!queue.size) return;
    const variant = funnelVariant(); // this device's experiment arm, or the landing's for this visit
    const source = ref(); // the stored ?ref= tag many people share, grouped by the server: Growth's sources
    const variants = enrolledVariants(); // the experiments' arms this device has seen ("short1-b"), at most four
    post({ events: batch(), signedIn: !!account.me, ...(variant ? { variant } : {}), ...(variants.length ? { variants } : {}), ...(source ? { source } : {}) });
}

/** One batch to the server (a beacon when the page is going), or to the flows when the mock is on. */
function post(payload) {
    const body = JSON.stringify(payload);
    if (mockWanted()) {
        (globalThis.countsSent ??= []).push(JSON.parse(body)); // the flows read what would have gone
        return;
    }
    // Only for a person, and only once they've interacted with the page (held till then; never for a robot): js/automated.js.
    whenHuman(() => {
        const path = OPERATIONS['counts.create'][1];
        try {
            if (navigator.sendBeacon?.(path, new Blob([body], { type: 'application/json' }))) return;
            fetch(path, { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, credentials: 'omit', keepalive: true }).catch((error) => console.info('Usage counts not sent', error?.message ?? error));
        } catch (error) {
            console.info('Usage counts not sent', error?.message ?? error);
        }
    });
}

addEventListener('pagehide', () => send({ leaving: true }));
addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && send({ leaving: true }));

// ---- Reach: this device counted once a day, a week and a month (the app_day, app_week and app_month
// kinds; Admin's "People using the app"). Only the last period counted for each is kept here, a date
// string, never an ID; the batch's signedIn splits guests from accounts.

const REACH = 'stackapella.reach'; // { app_day: '2026-10-31', app_week: '2026-W44', app_month: '2026-10' }

/** The UTC day, ISO week (Monday start) and month `at` falls in. */
export function periodKeys(at = Date.now()) {
    const date = new Date(at);
    const day = date.toISOString().slice(0, 10);
    const thursday = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 3 - ((date.getUTCDay() + 6) % 7)));
    const yearStart = Date.UTC(thursday.getUTCFullYear(), 0, 1);
    const week = 1 + Math.floor((thursday.getTime() - yearStart) / 86400000 / 7);
    return { app_day: day, app_week: `${thursday.getUTCFullYear()}-W${String(week).padStart(2, '0')}`, app_month: day.slice(0, 7) };
}

/** Counts this device once in each new day, week and month (at app open). */
export function countReach(at = Date.now(), offset) {
    // Once a person has interacted with this page (js/automated.js): a day only an untouched page saw isn't marked.
    whenHuman(() => reach(at, offset));
}

function reach(at, offset) {
    // In the device's local days, with its own daily mark: not gated on the UTC day below. And the way it came back.
    if (countReturn(at, offset)) count(`back_via:${backVia(VISIT_SEARCH)}`);
    let kept = {};
    try {
        kept = JSON.parse(localStorage.getItem(REACH) || '{}') ?? {};
    } catch (error) {
        console.info('The reach record was unreadable', error?.message ?? error);
    }
    const keys = periodKeys(at);
    const changed = Object.keys(keys).filter((kind) => kept[kind] !== keys[kind]);
    if (!changed.length) return;
    try {
        localStorage.setItem(REACH, JSON.stringify(keys));
    } catch (error) {
        console.info('The reach record was not kept', error?.message ?? error);
        return; // without a record, counting would repeat on every open
    }
    for (const kind of changed) count(kind);
    if (changed.includes('app_day')) {
        if (String(ref() ?? '').startsWith('tool-')) tried('tool', { at }); // arrived from a free tool
        countBreadth(at); // breadth, once a day (after the set is first filled in: js/tried-backfill.js)
    }
}

const RETURNED = 'stackapella.returned'; // '1' once back_w1 has gone: nothing else
// This visit's own address as it opened (read as this module loads, before any navigation): its ref says the way back.
const VISIT_SEARCH = typeof location === 'undefined' ? '' : location.search;

/**
 * The way a return came (back_via, the coordinator's measure of whether the calendar way back works): from the calendar
 * entry (?ref=back-calendar), day one's welcome email (?ref=welcome), any other link (another ref), or none (direct:
 * the installed app, a bookmark, typed).
 */
export function backVia(search) {
    const ref = new URLSearchParams(search ?? '').get('ref');
    if (!ref) return 'direct';
    if (ref === 'back-calendar') return 'calendar';
    if (ref === 'welcome') return 'welcome';
    return 'link';
}
const BACK_DAY = 'stackapella.backDay'; // the last local day countReturn ran ('YYYY-MM-DD'): nothing else
const SANG_BACK = 'stackapella.sangBack'; // the last local day sang_back went ('YYYY-MM-DD'): nothing else

/**
 * Coming back: back_d1, back_d7, back_d14 or back_d30 on exactly that day since this device arrived (the funnel's own
 * day, kept on the device), and back_w1 once on the first open in days 1 to 6. Once per local day, as the funnel's
 * f_day2 counts: until 2026-12-01 it ran only when the UTC day changed, so a return before the arrival's UTC day ended
 * (the Americas' evening arrivals back the next day, Asia's late ones back the next morning) was never counted. Daily
 * totals only, with no ID; read against the new devices of the matching earlier day. `offset`: minutes behind UTC, as
 * getTimezoneOffset gives (for the tests).
 *
 * Signed in, the return is the account's (ai-backend's account.back.create, 2026-12-01): counted from the account's first
 * day, once a day whichever browser it comes back on, so a singer back on another browser isn't a new device that never
 * returns. The server counts it; this device counts nothing itself, unless the account can't be told (signed out
 * meanwhile, or offline), when it counts as a guest's. True when this open is the day's return (its first open of a
 * local day 1 to 30 after the first day), so the caller can say how it came.
 */
export function countReturn(at = Date.now(), offset = new Date(at).getTimezoneOffset()) {
    let funnel = null;
    try {
        funnel = JSON.parse(localStorage.getItem('stackapella.funnel') || 'null');
    } catch (error) {
        console.info('The arrival day was unreadable', error?.message ?? error);
    }
    const arrived = funnel?.arrived ?? null;
    const me = account.me && !mockWanted() ? account.me : null;
    const first = me?.firstDay && (!arrived || me.firstDay < arrived) ? me.firstDay : arrived;
    if (!first) return false;
    const local = new Date(at - offset * 60000).toISOString().slice(0, 10);
    const since = (day) => Math.round((Date.parse(local) - Date.parse(day)) / 86400000);
    const days = since(first);
    if (days < 1 || days > 30) return false;
    try {
        if (localStorage.getItem(BACK_DAY) === local) return false;
        localStorage.setItem(BACK_DAY, local);
    } catch (error) {
        console.info('The return day was not kept', error?.message ?? error);
        return false; // without the mark it would count on every open
    }
    if (!me) {
        countBack(days);
        return true;
    }
    // Day one's step is this device's: sent only when its arrival is the account's first day.
    const step = arrived === first && !funnel?.accountDay ? returnTail()?.split('.')[0] ?? null : null;
    api.account.back({ day: local, step, how: openedAs(), song: weekSongPicked(), form: formFactor() }).catch((error) => {
        if (error instanceof ApiError && error.status !== 401 && error.code !== 'offline') {
            console.info('The return was not counted', error.code ?? error);
            return;
        }
        if (arrived && since(arrived) >= 1) countBack(since(arrived)); // no account to tell: this device's own return
    });
    return true;
}

/** A guest's return, `days` after this device arrived: back_dN with day one's tail, the week song's, and back_w1 once. */
function countBack(days) {
    const tail = returnTail();
    if ([1, 7, 14, 30].includes(days)) count(`back_d${days}`);
    if ([1, 7, 14].includes(days)) count(`back_d${days}:${formFactor()}`);
    if (tail && [1, 7, 14].includes(days)) count(`back_d${days}:${tail}`);
    if ([7, 14].includes(days) && weekSongPicked()) count(`back_d${days}:song.${openedAs()}`);
    if (days >= 1 && days <= 6) {
        try {
            if (localStorage.getItem(RETURNED) === '1') return;
            localStorage.setItem(RETURNED, '1');
        } catch (error) {
            console.info('The week-one return was not kept', error?.message ?? error);
            return; // without the flag it would count on every day of the week
        }
        count('back_w1');
        count(`back_w1:${formFactor()}`);
        if (tail) count(`back_w1:${tail}`);
    }
}

/**
 * Coming back as a singer (Hillel's "Coming back", ai-backend's sang_back): once a local day, when this device sings (a
 * take kept, or a lesson's note scored) on a day after its own first day, the same stored first day back_dN use. A daily
 * total only, with no ID: the returning singers beside the returning devices.
 */
export function sangBack(at = Date.now()) {
    let arrived = null;
    try {
        arrived = JSON.parse(localStorage.getItem('stackapella.funnel') || 'null')?.arrived ?? null;
    } catch (error) {
        console.info('The arrival day was unreadable', error?.message ?? error);
    }
    if (!arrived) return;
    const local = new Date(at - new Date(at).getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    if (Math.round((Date.parse(local) - Date.parse(arrived)) / 86400000) < 1) return;
    try {
        if (localStorage.getItem(SANG_BACK) === local) return;
        localStorage.setItem(SANG_BACK, local);
    } catch (error) {
        console.info('The day sung was not kept', error?.message ?? error);
        return; // without the day it would count on every take
    }
    count('sang_back');
}

/**
 * Phone or desktop, nothing finer (Hillel, the coming back plan's decision 5: "phone or desktop only", two values, never a
 * model, browser or version): a touch screen whose short side is under 600 CSS px is a phone; anything else (tablets
 * included) is desktop. Sent beside arrivals and returns, so the iPhone's storage loss can be seen.
 */
export function formFactor() {
    const coarse = globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;
    const short = Math.min(globalThis.screen?.width ?? 0, globalThis.screen?.height ?? 0);
    return coarse && short > 0 && short < 600 ? 'phone' : 'desktop';
}

/** How this open came: the home-screen app or a browser tab (the second half of a return's tail). */
export const openedAs = () => (globalThis.matchMedia?.('(display-mode: standalone)').matches || globalThis.navigator?.standalone === true ? 'app' : 'browser');

/** Whether this device has picked a song for the week (js/week-song.js keeps it; read here so counts load without it). */
function weekSongPicked() {
    try {
        const kept = JSON.parse(localStorage.getItem('stackapella.weekSong') || 'null');
        return !!(kept?.song && kept.part);
    } catch (error) {
        console.info('The week song was unreadable', error?.message ?? error);
        return false;
    }
}

/**
 * A return's tail (docs/retention-batch-2026-11-30.md item 1): day one's furthest step, as the funnel kept it, and how this
 * return was opened, the installed app or a browser ("lesson3.app"), or null on a device that arrived before day one was
 * kept. Two categories: never an ID, a time or anything that links one day to another.
 */
export function returnTail() {
    let dayOne = null;
    try {
        dayOne = JSON.parse(localStorage.getItem('stackapella.funnel') || 'null')?.dayOne ?? null;
    } catch (error) {
        console.info('Day one was unreadable', error?.message ?? error);
    }
    if (!['none', 'note', 'lesson1', 'lesson3', 'take', 'harmony'].includes(dayOne)) return null;
    return `${dayOne}.${openedAs()}`;
}
