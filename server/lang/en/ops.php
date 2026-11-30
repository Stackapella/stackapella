<?php

declare(strict_types=1);

// What the admins are emailed about how Stackapella is running (M10/L): readiness changes, alerts
// and the daily digest.
return [
    'readiness' => [
        'subject' => 'Stackapella: :count readiness checks changed',
        'title' => 'Readiness checks changed',
        'line' => ':label went from :from to :to: :message',
        'fix' => 'Fix: :fix',
        'new' => 'new',
    ],
    // A song's new version (CarryVoicesOver): what became of each part's earlier recorded voices.
    'voices_carried' => [
        'subject' => 'Stackapella: :song is now version :version, and its recorded voices',
        'title' => 'Recorded voices after a new version',
        'intro' => ':song is now version :version. Each part that had a recorded voice before:',
        'carried' => ':part: carried over (it sings the same notes, key and tempo).',
        'changed' => ':part: needs re-recording (its notes, key or tempo changed). Learners hear the practice voice until then.',
        'choose' => 'The voices: :url',
    ],
    // A song's part lost its recorded voice (ManageGuides::remove): Hillel chooses another.
    'voice_reported' => [
        'subject' => 'Stackapella: a recorded voice was reported',
        'title' => 'A recorded voice was reported',
        'guide' => 'The :part voice in :song.',
        'clip' => 'The course clip :slot.',
        'reason' => 'Why: :reason.',
        'reasons' => ['copyright' => 'someone else\'s recording', 'offensive' => 'offensive', 'spam' => 'spam', 'personal' => 'personal information', 'other' => 'something else'],
        'look' => 'Listen and decide (remove it, for abuse if it is): :url',
    ],
    'voice_lost' => [
        'subject' => 'Stackapella: :song lost its :part voice',
        'title' => 'A part lost its voice',
        'what' => ':part in :song: a recorded voice was taken off.',
        'now_other' => 'Learners now hear another recorded voice for it.',
        'now_synth' => 'Learners now hear the practice voice: no other recording is left for this part.',
        'why' => [
            'not_public' => 'Why: the song it came from stopped being public (made private, featuring and the gallery both off, or a singer withdrew their yes).',
            'hidden' => 'Why: the song it came from was hidden.',
            'deleted' => 'Why: the song it came from was deleted, or its account was.',
            'removed' => 'Why: it was removed in admin.',
            'forgotten' => 'Why: its beta singer asked to be forgotten.',
        ],
        'choose' => 'Choose a replacement: :url',
    ],
    'own_choir_busy' => [
        'subject' => 'Stackapella: the choir renders are full today',
        'title' => 'Hear yourself as a choir is full today',
        'line' => 'Today\'s renders reached :minutes part-minutes across everyone (own_choir.daily_part_minutes): new songs wait for tomorrow, and the singers are told. Raise it if the budget allows.',
    ],
    'choir_worker_paused' => [
        'subject' => 'Stackapella: the choir worker paused at its ceiling',
        'title' => 'The choir worker paused',
        'line' => 'It reached its :which (:spent of :limit USD) and stops claiming until the next day or month.',
    ],

    'auth_emails' => [
        'subject' => 'Stackapella: shield mode turned on',
        'title' => 'Shield mode is on',
        'line' => ':count sign-in and verification emails in the last hour (the line is :limit), so shield mode turned on by itself: the sign-up and sign-in forms now need Turnstile. Turn it off in Admin, Switches, once it has passed.',
    ],

    'alerts' => [
        'subject' => 'Stackapella: :count alerts',
        'title' => 'Over the line',
        'where' => 'See :url',
        'sign_ups' => ':value sign-ups in the last hour (the line is :limit): an attack, or a mention somewhere.',
        'reports' => ':value reports in the last hour (the line is :limit).',
        'videos' => ':value share videos waiting to be made (the line is :limit).',
        'failed_payments' => ':value failed payments in the last hour (the line is :limit): card testing?',
        'storage' => ':value GB of new recordings, shares and stems in a day (the line is :limit GB).',
        'limited' => ':value requests refused by the limits in the last hour (the line is :limit).',
        'suppressed' => ':value addresses suppressed in a day (bounces or complaints; the line is :limit).',
        'mail_waiting' => ':value emails and quick jobs waiting over 5 minutes (the line is :limit): sign-up links are late. Is the scheduler or the default worker running?',
        'failed_jobs' => ':value jobs failed in the last hour (the line is :limit): see failed_jobs.',
    ],
    'network' => [
        'changed' => 'The network panel: :title is now :status (:numbers).',
        'number' => ':name :value of :threshold',
        'status' => [
            'collecting' => 'collecting',
            'start_building' => 'ready to start building (half its numbers)',
            'ready_to_open' => 'ready to open',
            'open' => 'open',
        ],
    ],
    // A Plus sale, to the admins (Hillel, 2026-11-30): who, the sale, where they came from, what they use.
    'sale' => [
        'subject' => 'Plus sale: :name (:plan)',
        'title' => 'A new Plus sale',
        'kept' => 'From what\'s already kept: the account, its sign-up, the checkout and Admin\'s summary of their use. Gifts aren\'t kept per account.',
        'field' => 'Field',
        'value' => 'Value',
        'who' => 'Who',
        'sale' => 'The sale',
        'from' => 'Where they came from',
        'use' => 'What they use',
        'yes' => 'Yes',
        'no' => 'No',
        'days' => ':days days (since :date)',
        'choirs' => ':made made, :joined joined',
        'groups' => ':led led, :member as a singer',
        'minutes' => ':week min last week, :total in all',
        'plans' => ['year' => 'Plus yearly', 'month' => 'Plus monthly', 'plus' => 'Plus'],
        'methods' => ['google' => 'Google', 'apple' => 'Apple', 'password' => 'Email', 'event_schedule' => 'Event Schedule'],
        'rows' => [
            'name' => 'Name', 'email' => 'Email', 'country' => 'Country', 'locale' => 'Language', 'age' => 'Account age', 'method' => 'Signed up with',
            'plan' => 'Plan', 'paid' => 'Paid', 'trial' => 'Started with a trial', 'stripe' => 'Stripe',
            'moment' => 'Checkout from', 'ref' => 'Signed up from (ref)', 'heard' => 'Heard about us from',
            'songs' => 'Songs made', 'takes' => 'Takes', 'lessons' => 'Lessons done', 'courses' => 'Courses started', 'choirs' => 'AI choirs',
            'groups' => 'Choir groups', 'tracks' => 'Free learning tracks taken', 'mixes' => 'Free mixes taken', 'practice' => 'Practice', 'last' => 'Last active',
        ],
    ],
    'digest' => [
        'subject' => 'Stackapella digest for :date',
        'title' => 'Yesterday, and what\'s waiting',
        // A free tool's link (?ref=tool-tuner), as Growth names it.
        'tool_source' => 'Tools: :name',
        // The two tables at the top (Hillel, 2026-11-30): yesterday against the same day a week before, and the sources.
        'table' => [
            'yesterday' => 'Yesterday',
            'measure' => 'Measure',
            'day' => 'Yesterday',
            'week' => 'A week ago',
            'change' => 'Change',
            'new' => 'new',
            'measures' => [
                'signups' => 'Sign-ups',
                'plus' => 'Started Plus',
                'checkouts' => 'Plus checkouts started',
                'shared' => 'Harmonies shared',
                'arrivals' => 'New visitors',
                'first_note' => 'First notes sung',
                'lesson1' => 'Lesson 1 finished',
                'day2' => 'Day-2 returns',
            ],
            'sources' => 'Where new visitors came from',
            'source' => 'Source',
            'arrived' => 'Arrived',
            'signed_up' => 'Signed up',
            'week_source' => 'A week ago',
            'week_note' => 'A week ago is the same day last week, as arrived / signed up.',
            'no_ref' => 'No ref (direct or untagged)',
            'more_sources' => ':count more source|:count more sources',
            'small_outreach' => 'Outreach: :count organization under 5|Outreach: :count organizations under 5 each',
            'no_arrivals' => 'No new visitors',
            'back' => [
                'title' => 'Coming back',
                'devices' => 'Returning devices',
                'singers' => 'Returning singers',
                'day' => 'Back on day :n',
                'of' => ':n of :of',
                'points' => ':n pt|:n pts',
                'note' => 'Returning: opened the app (sang, once the app counts it), having first come on an earlier day. Back on day N: back exactly N days after their first day, of that day\'s new devices. A % shows once that day\'s new devices are :floor or more, and its change in points.',
            ],
        ],
        'waiting' => [
            'support' => ':count support messages are past their answer time.',
            'appeals' => ':count people asked for a review.',
            'reports' => ':count reports to look at.',
            'applications' => ':count coach applications to decide.',
            'packs' => ':count exercise packs to review.',
            'coaching_reports' => ':count coaching problems reported.',
            'submissions' => ':count beta takes to review.',
            'feedback' => ':count beta feedback messages unread.',
            'posts' => ':count posts waiting for your approval.',
            'boards' => ':count leaderboard scores to check (perfect or surprising, held off the worldwide board for up to 48 hours).',
        ],
        'check' => ':status :label: :message',
        'trouble' => [
            'failed_jobs' => ':count background jobs failed.',
            'reconnect' => ':count Event Schedule connections need reconnecting.',
            'books' => ':count Invoice Ninja recordings not recorded.',
        ],
        'all_clear' => 'Nothing is waiting, and everything is working.',
    ],
    // An experiment closed on a guardrail (app:experiments:guard).
    'experiment_guard' => [
        'subject' => 'Experiment :id closed: B was worse on a guardrail',
        'title' => 'Experiment :id is closed',
        'line' => ':kind: B minus A is :points points (99% range :low to :high). New devices aren\'t drawn, and those in B are back on the current app.',
    ],

];
