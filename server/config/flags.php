<?php

declare(strict_types=1);

/*
|--------------------------------------------------------------------------
| Flags: the switches for an attack, and features that ship dark
|--------------------------------------------------------------------------
|
| Stored in the `flags` table (App\Support\Flags), so changing one never needs a deploy. Every
| change is audit-logged with a reason; in admin it needs sudo and the admin role.
|
| - switch:  a protection Hillel turns on during an attack (docs/trust-and-safety-plan.md,
|            "Switches for an attack"). `values` lists the allowed values; the first is "off".
| - feature: something built but not yet open. Off for everyone until switched on, and can be
|            turned on for single people first (flag_users).
|
| `default` (rare) is the value before anyone sets one: part_limit ships on (Hillel, 2026-12-21: "now"), and
| saving it off in Admin turns it off.
|
| `early` => true, with the values ['off', 'plus', 'on'], lets a feature open to early access first (docs/plus-value-plan.md,
| feature 11): at `plus` it's on for Plus members who turned on Try new features early in Settings, and off for everyone
| else. For a feature read per person (Flags::onFor, never on(), which is false at `plus`), signed in, with its name in
| the app (web/js/components/early-access.js) and the Early access mark on its screen. A head start, never a gate: a
| learning feature opens to everyone when it's ready, and one in a running A/B test is never in early access. No
| feature says it yet.
|
| `pauses` names what the switch stops: routes use the `paused:<name>` middleware, which answers
| 503 with the code `paused`.
|
*/

return [

    'shield_mode' => ['kind' => 'switch', 'values' => ['off', 'on']],
    'pause_signups' => ['kind' => 'switch', 'values' => ['off', 'password', 'all']],
    'pause_sharing' => ['kind' => 'switch', 'values' => ['off', 'on'], 'pauses' => 'sharing'],
    'pause_videos' => ['kind' => 'switch', 'values' => ['off', 'on'], 'pauses' => 'videos'],
    'pause_uploads' => ['kind' => 'switch', 'values' => ['off', 'on'], 'pauses' => 'uploads'],
    // A burst of failed payments is card testing: Checkout pauses (docs/trust-and-safety-plan.md).
    'pause_checkout' => ['kind' => 'switch', 'values' => ['off', 'on'], 'pauses' => 'checkout'],
    'pause_comments' => ['kind' => 'switch', 'values' => ['off', 'on'], 'pauses' => 'comments'],
    'pause_follows' => ['kind' => 'switch', 'values' => ['off', 'on'], 'pauses' => 'follows'],
    'pause_requests' => ['kind' => 'switch', 'values' => ['off', 'on'], 'pauses' => 'requests'],
    'pause_messages' => ['kind' => 'switch', 'values' => ['off', 'on'], 'pauses' => 'messages'],
    'read_only' => ['kind' => 'switch', 'values' => ['off', 'on']],
    // Hillel's switch for outreach (2026-11-05: "can you auto send 5 a day"; docs/outreach-plan.md):
    // on, one drafted first email goes every 30 minutes on weekday mornings until the daily cap
    // (App\Actions\Outreach\AutoSendOutreach). Follow-ups stay his own Send.
    'outreach_autosend' => ['kind' => 'switch', 'values' => ['off', 'on']],
    // Hillel's go-ahead on the repertoire email's words (docs/targeted-marketing-plan.md, rule 5): until it's on, a
    // concert's first email goes only by his own hand, never automatically.
    'outreach_repertoire' => ['kind' => 'switch', 'values' => ['off', 'on']],
    // Hillel's switch for IndexNow (2026-11-09: "Yes, build it"): on, every hour our public pages
    // that are new to the sitemap or whose words changed go to api.indexnow.org, at most
    // services.indexnow.daily_cap a day (App\Actions\Site\SubmitToIndexNow). Never self-hosted.
    'indexnow' => ['kind' => 'switch', 'values' => ['off', 'on']],

    'gallery' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // The other network features (N2 to N7; docs/roadmap.md, "After launch"), each opened here.
    'leagues' => ['kind' => 'feature', 'values' => ['off', 'on']],
    'template_library' => ['kind' => 'feature', 'values' => ['off', 'on']],
    'coach_directory' => ['kind' => 'feature', 'values' => ['off', 'on']],
    'open_parts' => ['kind' => 'feature', 'values' => ['off', 'on']],
    'virtual_choir' => ['kind' => 'feature', 'values' => ['off', 'on']],
    'song_requests' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // Ideas (docs/your-tune-plan.md, step 3): the Ideas shelf, which may open before the gallery.
    'ideas' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // The Plus courses (docs/plus-courses-plan.md): staff see them while it's off, everyone once on.
    'plus_courses' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // A lesson page's "Try one round" (docs/lesson-page-try-it-plan.md): a listen-and-choose round on the page, no mic.
    'lesson_try' => ['kind' => 'feature', 'values' => ['off', 'on']],
    'coaching' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // Coaches apply and are approved (docs/launch-plan.md: open at launch), while the directory
    // (coach_directory, N4) keeps them out of every public list until it opens.
    'coach_signup' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // Hum a tune's page and the landing's line about it (docs/launch-plan.md: on at launch).
    'your_tune' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // Sheet music import (docs/sheet-music-plan.md): off until the server's guardrails are live; `directors` opens
    // it to choir directors only (docs/score-import-plan.md: learning tracks from their own score). Either needs
    // the DMCA agent named (App\Support\Templates\SheetImport).
    'sheet_import' => ['kind' => 'feature', 'values' => ['off', 'on', 'directors']],
    // Lend your voice (docs/lend-your-voice-plan.md): volunteers claim the songs' and lessons'
    // missing real voices. Off until Hillel has reviewed the agreement and the terms.
    'lend_voice' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // The school offer (docs/school-offer-plan.md): teachers' class codes for a free year of Plus.
    // Off until Hillel has read its terms and privacy lines.
    'schools' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // The class licence, self-serve (docs/class-license-plan.md; Hillel's 2026-11-28 decision 3): an approved teacher buys
    // a class licence by card or invoice, each adding 60 students to their seat allowance for a year. Off: "contact us",
    // sold by hand. Needs schools on and STRIPE_PRICE_SCHOOL_CLASS.
    'class_license' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // The comparison pages (docs/compare-pages-plan.md): /compare and /compare/<slug> answer either
    // way, but stay out of search and the sitemap, with no footer link, until it's on.
    'compare_pages' => ['kind' => 'feature', 'values' => ['off', 'on']],
    'event_schedule' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // The open-source launch (docs/open-source-plan.md, 5.1): /open-source, /selfhost, the
    // self-hosting terms and every mention of it on the site. Off until the repos are public:
    // saying so before then would be untrue.
    'open_source' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // A language for everyone (docs/languages-plan.md; App\Support\Languages\Languages): the app
    // offers it in Settings and follows the browser into it, and the site serves its pages, only
    // while it's on. Off until its slice has had its native-speaker review.
    'lang_es' => ['kind' => 'feature', 'values' => ['off', 'on']],
    'lang_de' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // Songs by country (docs/geo-rights-plan.md, App\Support\Rights\RightsHere): a song, or its words, whose
    // copyright still runs in the visitor's country is withheld there. Off until every open song has its makers and
    // the lawyer has read the rules; Hillel switches it on.
    'geo_rights' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // Teaming up is Plus (docs/pricing-plan.md, Hillel 2026-11-12): whoever starts a shared song or a choir group needs
    // Plus, everyone invited joins free, and a song or group pauses when that Plus ends. Off until the app's screens and
    // the site's /pricing say so; Hillel switches it on, all at once. Off, singing together is free as before.
    'plus_teams' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // Private arrangements need Plus for everyone once shared (Hillel, 2026-11-17; docs/pricing-plan.md, top): a person's
    // own song with a live link or another singer on it needs every person's own Plus, the creator's too; alone it stays
    // free, choir groups stay covered by their leader, and the songs we give stay exempt. Without Plus the song stays
    // listed and every take is kept, read-only until Plus. Off until the coordinator checks it live; independent of
    // plus_teams.
    'plus_private' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // Learning tracks to take away are Plus (Hillel, 2026-11-28: "we still haven't had any sales"): a library song's
    // practice-track MP3 needs Plus (a seat counts) while it's on; playing stays free. The app's gate (auth.config tracksPlus).
    'tracks_plus' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // Choir plans (Hillel, 2026-11-28; docs/plus-sales-plan.md), under the seats' old switch name: Choir 25 and Choir 60,
    // yearly, by card or by invoice, a first-rehearsal trial, a group's songs and tracks in the plan. Off, the old rule
    // (plus_teams: the leader's Plus covers the group). On in prod since 2026-12-01 03:03 UTC.
    'choir_seats' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // Growth's fresh start (Hillel, 2026-11-15; App\Support\Stats\GrowthStart): on, every growth view in Admin and the
    // growth export count only from the start of the day (Jerusalem time) it was turned on; nothing is deleted. Saving
    // it on again keeps that day; off shows all history again.
    'growth_fresh_start' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // AI voices (docs/ai-voices-build-plan.md). ai_voices: AI guides fill parts with no real voice in the app and on the
    // site (only a voice whose consent is recorded; App\Support\AiVoices\AiGuides); off, they exist only in Admin.
    // own_choir_teaser: the song pages' "Hear yourself as a choir, coming soon" button. own_choir: the record, wait and
    // listen flow, for invited accounts first. All off until Hillel's gates (the singers' consent, the lawyer) are passed.
    'ai_voices' => ['kind' => 'feature', 'values' => ['off', 'on']],
    'own_choir_teaser' => ['kind' => 'feature', 'values' => ['off', 'on']],
    'own_choir' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // choir_email: the "your choir is ready" email (docs/decisions.md 2026-11-24). Off until the app's take review says
    // "We'll email you" with its Don't email me, so no one gets one they weren't told of.
    'choir_email' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // Guided voice capture (Hillel, 2026-11-28: "rework the voice capture"): a clip of six held notes, "ah" into "oo",
    // beside singing Amazing Grace's opening (ownChoir.requests.create's guided).
    'guided_capture' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // Contact us, made easier (docs/feedback-plan.md): a guest may send without an email, "Don't reply to me", and the
    // app's new ways in. Off, a guest's email is required as before.
    'feedback2' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // The singing test (docs/singing-test-v1.md): singing_test, the test on Your voice and its results kept here, staff
    // first (per account) then everyone; singing_test_boards, its leaderboards, off until enough singers have
    // counted tests that a board isn't empty.
    'singing_test' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // The choir gallery (docs/choir-gallery-plan.md): singers add an AI choir song, staff hear it first, anyone listens.
    // Off until the community rules are up and a first few items are approved.
    'choir_gallery' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // Practise the set (build plan Brief H): a group's songs played in order, your part louder. Off until Hillel's
    // iPhone pass; staff see it before.
    'practice_set' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // The next part of your song (ai-design's brief, Hillel's OK): after a part is sung, the song's next part offered.
    // Off until it lands after the first week (11-28); staff see it before.
    'next_part' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // play_along: Play along on guitar or ukulele (docs/play-along-plan.md, Hillel's yes of 2026-12-01). Off until the
    // first release is green and the lawyer's look at chord display synced to playback is done; staff see it before.
    'play_along' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // chord_pages: Play along's chord pages, /songs/<song>/chords (docs/play-along-plan.md, section 6; Hillel's "Yes, both").
    // Off until the lawyer's quick look at chord display synced to playback, and Hillel says (App\Support\Pages\ChordPages).
    'chord_pages' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // part_welcome_back: a part page opened again on a later day says "Welcome back: carry on with <song>, <part>." once,
    // into the app at that part (ai-voice, 2026-12-01, for Hillel's morning). Off until he says.
    'part_welcome_back' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // part_emails: "Your next part is ready" goes to whoever tapped for it (docs/first-song-plan.md; three at most, ever).
    // Off until the first song's launch: taps are kept, nothing is sent.
    'part_emails' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // request_emails: "Your song is ready" can go to whoever asked for a song, when Hillel ticks it (one a request). Off until
    // he approves its words.
    'request_emails' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // Song pieces in lessons, phase 1 (docs/song-snippets-plan.md): a real song's piece at a unit's end. Off, the app
    // reads each course without its songPiece steps.
    'song_pieces' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // Song pieces, phase 2 (docs/song-snippets-plan.md): a lesson's end offers the whole song once its piece is sung,
    // and the song course opens at that line. Only while song_pieces is on too.
    'song_offer' => ['kind' => 'feature', 'values' => ['off', 'on']],
    'singing_test_boards' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // Hear yourself as a choir on a singer's own songs from the creator (hummed, or with words they typed; Hillel,
    // 2026-11-20: "they could hum it and have their voice replace their humming", "definiety allow typed words").
    'own_choir_songs' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // A choir with friends (docs/choir-together-plan.md): invite a friend whose voice suits the parts that don't suit
    // yours. Per account while it's tested.
    'own_choir_together' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // AI as a choice (docs/ai-optional-plan.md, Hillel 2026-11-23): the app honours each account's AI features setting
    // and a guest's device key; off, AI shows for everyone as before.
    'ai_optional' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // A director's set link and handout (sets.create, sets.show): open songs behind a short link, nothing about the
    // choir kept. Off, both are a 404.
    'set_links' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // Send it to someone: Happy Birthday, a carol or a Hanukkah song sung for someone, the name only ever on a card
    // made on the device (config/gifts.php, auth.config giftSongs).
    'gifts' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // flight_shares: a flight of Fly the Song shared as it was sung, its pitch line with the mix, flown again on the link's page
    // (docs/fly-replay-plan.md, App\Support\Sharing\Flight). The privacy notice says so (Hillel's yes, 2026-12-22); off until
    // Hillel turns it on, staff per account first.
    'flight_shares' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // fly_song: Fly the Song (docs/kite-game-plan.md), open: on, anyone plays, with one card on Home and Fly this song on the song
    // pages; for one account first, just them (never the song pages, one copy for everyone). Off, staff only and linked nowhere.
    'fly_song' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // fly_waits: in Fly the Song on a speaker, the song waits where a line begins until a new singer comes in (docs/fly-easy-plan.md,
    // section 6; web/js/flight-waits.js). On from the start (`default`); it exists so it can be turned off for everybody at once.
    'fly_waits' => ['kind' => 'feature', 'values' => ['off', 'on'], 'default' => 'on'],
    // fly_key: in Fly the Song on a speaker, the song comes to a new singer who has lost its key, in a rest (docs/kite-game-plan.md, "The key
    // follows a singer who has lost it"; web/js/flight-key.js). Hillel, 2026-12-28: on for everybody, set once this is live; off again, only new flights are without it.
    'fly_key' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // news_emails: news by email offered (App\Support\Mail\NewsEmails): "Want to hear when there's something new?" once, by a card
    // on Home, and the switch in Settings. The privacy policy says so while this is on, and as long as anyone's yes is kept (its words are marked with
    // this name in resources/legal/en/privacy.md; Hillel approved them, 2026-12-24). Off, it's offered to nobody and no news goes, whoever said yes before.
    'news_emails' => ['kind' => 'feature', 'values' => ['off', 'on']],
    // Parts on your own songs: 2 free, unlimited with Plus (docs/plus-value-plan.md, feature 1; Hillel, 2026-12-21: "free
    // gets 2 tracks, plus is unlimited", and on when to switch it on: "now"). On from the start (`default`); it exists only
    // so it can be turned off if the read says so (App\Support\Usage\PartLimit). Retired once the read is in.
    'part_limit' => ['kind' => 'feature', 'values' => ['off', 'on'], 'default' => 'on'],

];
