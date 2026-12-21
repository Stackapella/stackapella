<?php

declare(strict_types=1);

/*
 * Choir plans (docs/plus-sales-plan.md section 1; Hillel, 2026-11-28, replacing per-singer seats of 2026-11-18): what
 * each place that promised a choir's members join free says while the choir_seats switch is on, laid over the page's words (and over teams.php's) by App\Support\Site\Teams,
 * keyed by the full key it changes. A choir group is free for the whole choir until 14 days after its first rehearsal (30
 * days with none set, one trial per director), then one yearly plan covers everyone (Choir 25, Choir 60, larger on request), paid by the
 * director by card, invoice or purchase order; singers never pay; friends invited to a song still join free; learning
 * alone stays free. Only the changed words are here. :choir25_price and :choir60_price are filled where the visitor's
 * currency is known (/pricing).
 */
return [
    // The landing's choir section, under the Plus badge.
    'landing.choir.plus' => 'A choir group runs on one yearly plan for the whole choir, paid by its director. Learning alone stays free.',
    // The plan cards (landing and /pricing).
    'pages.landing.plans_free_list' => [3 => 'Join any song you\'re invited to'],
    'pages.landing.plans_choirs_link' => 'one yearly plan for the whole choir, and learning tracks for your choir',
    // The landing's questions.
    // /pricing.
    'pages.pricing.rows' => [
        'groups' => ['Choir groups (18 and over)', 'Through your choir\'s plan', 'Through your choir\'s plan'],
    ],
    'pages.pricing.faq' => [2 => [1 => 'A choir group is free for the whole choir until 14 days after its first rehearsal, for at least 30 days and at most 60, one trial per director. Then one yearly plan covers everyone: Choir 25 is :choir25_price and Choir 60 is :choir60_price, larger on request, by card, invoice or purchase order. Your singers never pay, and the plan covers their learning tracks of the choir\'s songs. You also get Plus for your own singing from the day your choir\'s year starts: more storage, every mix to download, and learning tracks of every song. Without a plan, your singers can\'t practice or record the choir\'s own songs until one starts, but they still see the group and their parts, library songs still play, and nothing is deleted. Learning alone stays free. See the page for choir directors.']],
    // Help.
    'pages.help.pages.plus-and-billing.sections' => [0 => [1 => [2 => 'Record every part of a library song and two parts on each song of your own, polish the mix, download the mixes of your first 3 songs, and share links and videos. You can join any song you\'re invited to; inviting friends to sing on your songs takes Plus, and everyone you invite joins free. Singing in a choir group is covered by the choir\'s plan, which its director pays.']], 1 => [1 => [4 => 'Invite friends to sing on your songs; they join free. A choir group runs on its own choir plan.']]],
    'pages.help.pages.groups.sections' => [0 => [1 => [0 => 'A choir director starts a group, sends the singers its link, shares songs, and says who sings which part. The whole choir is free until 14 days after its first rehearsal, for at least 30 days and at most 60; then the director picks one yearly plan for everyone. Without a plan, the singers can\'t practice or record the choir\'s own songs until one starts, but they still see the group and their parts, library songs still play, and nothing is deleted.', 3 => 'Choir 25 covers up to 25 singers and Choir 60 up to 60; for a larger choir, ask us. One director can run up to 5 groups.']]],
    // The choirs feature page.
    'site.features.pages.choirs' => [
        'description' => 'Directors share songs, give each singer a part, and see who has started and recorded it. Members learn at home with guide voices, on one yearly plan for the whole choir. 18 and over.',
        'sections' => [2 => ['heading' => 'Free to try, then one plan', 'body' => 'A choir group is free for the whole choir until 14 days after its first rehearsal, for at least 30 days and at most 60. Then one yearly plan covers everyone, up to 25 or up to 60 singers, paid by the director by card, invoice or purchase order. Singers never pay, and learning alone stays free.']],
    ],
    // The landing's together section.
    'site.teams.items' => [2 => [1 => 'Start one free for your whole choir until two weeks after your first rehearsal, for at least 30 days and at most 60: share songs, give each singer a part, and see who has started and who has recorded it. Then one yearly plan covers everyone. You never see their recordings or contact details. For singers 18 and over.']],
    // The carols page.
    'site.carols.choirs_body' => 'Start a choir group, free for everyone until two weeks after your first rehearsal, for at least 30 days and at most 60: one link brings them in, you give each their part, and you see who has started and recorded it before rehearsal.',
    // For choir directors.
    'site.for.pages.choir-directors' => ['description' => 'Choir directors: your singers learn their parts at home with a guide voice, and you see who\'s ready by rehearsal. Free for your whole choir for 30 to 60 days.', 'faq' => [0 => [1 => 'Your first song\'s learning tracks are free. A group is free for the whole choir until 14 days after your first rehearsal, for at least 30 days and at most 60; then one yearly plan covers everyone: Choir 25, Choir 60, or larger on request. Pay by card, or by invoice or purchase order. You also get Plus for your own singing from the day your choir\'s year starts: more storage, every mix to download, and learning tracks of every song. Without a plan, your singers can\'t practice or record the choir\'s own songs until one starts, but they still see the group and their parts, library songs still play, and nothing is deleted.'], 5 => [1 => 'Not as a choir group: those are for singers 18 and over. For students from 13, their teacher can contact us for a class license (about :class_price a class a year, by purchase order): see the page for music teachers.']]],
    // The compare pages' "Is Stackapella free?" (each page's third question), the same answer on every page.
    'site.compare.pages.howli' => ['faq' => [2 => [1 => 'Yes: every course and every song in the library, with a free account, and unlimited workouts, your history, and joining any song you\'re invited to. Plus, for :price_month a month or :price_year a year, lets you invite friends to sing, and adds learning tracks of every song to take with you, more storage, MP3 and stems, and unlimited private arrangements. A choir group runs on one yearly plan for the whole choir.']]],
    'site.compare.pages.harmony-helper' => ['faq' => [2 => [1 => 'Yes: every course and every song in the library, with a free account, and unlimited workouts, your history, and joining any song you\'re invited to. Plus, for :price_month a month or :price_year a year, lets you invite friends to sing, and adds learning tracks of every song to take with you, more storage, MP3 and stems, and unlimited private arrangements. A choir group runs on one yearly plan for the whole choir.']]],
    'site.compare.pages.sing-harmonies' => ['faq' => [2 => [1 => 'Yes: every course and every song in the library, with a free account, and unlimited workouts, your history, and joining any song you\'re invited to. Plus, for :price_month a month or :price_year a year, lets you invite friends to sing, and adds learning tracks of every song to take with you, more storage, MP3 and stems, and unlimited private arrangements. A choir group runs on one yearly plan for the whole choir.']]],
    'site.compare.pages.acapella' => ['faq' => [2 => [1 => 'Yes: every course and every song in the library, with a free account, and unlimited workouts, your history, and joining any song you\'re invited to. Plus, for :price_month a month or :price_year a year, lets you invite friends to sing, and adds learning tracks of every song to take with you, more storage, MP3 and stems, and unlimited private arrangements. A choir group runs on one yearly plan for the whole choir.']]],
    'site.compare.pages.yousician' => ['faq' => [2 => [1 => 'Yes: every course and every song in the library, with a free account, and unlimited workouts, your history, and joining any song you\'re invited to. Plus, for :price_month a month or :price_year a year, lets you invite friends to sing, and adds learning tracks of every song to take with you, more storage, MP3 and stems, and unlimited private arrangements. A choir group runs on one yearly plan for the whole choir.']]],
    'site.compare.pages.smule' => ['faq' => [2 => [1 => 'Yes: every course and every song in the library, with a free account, and unlimited workouts, your history, and joining any song you\'re invited to. Plus, for :price_month a month or :price_year a year, lets you invite friends to sing, and adds learning tracks of every song to take with you, more storage, MP3 and stems, and unlimited private arrangements. A choir group runs on one yearly plan for the whole choir.']]],
    'site.compare.pages.choirmate' => ['faq' => [2 => [1 => 'Yes: every course and every song in the library, with a free account, and unlimited workouts, your history, and joining any song you\'re invited to. Plus, for :price_month a month or :price_year a year, lets you invite friends to sing, and adds learning tracks of every song to take with you, more storage, MP3 and stems, and unlimited private arrangements. A choir group runs on one yearly plan for the whole choir.']]],
    'site.compare.pages.cyberbass-and-choralia' => ['faq' => [2 => [1 => 'Yes: every course and every song in the library, with a free account, and unlimited workouts, your history, and joining any song you\'re invited to. Plus, for :price_month a month or :price_year a year, lets you invite friends to sing, and adds learning tracks of every song to take with you, more storage, MP3 and stems, and unlimited private arrangements. A choir group runs on one yearly plan for the whole choir.']]],
    // The compare pages' own price cell (ours): the choir plans beside Plus.
    'site.compare.common' => ['cells' => ['price' => 'Free to learn. :plus_is. Choir plans: :choir25_price a year for up to 25 singers, :choir60_price for up to 60.']],
    // For choir directors (the new page).
    'site.for_directors.note' => 'One yearly plan covers your whole choir: Choir 25, Choir 60, or larger on request. Pay by card, or by invoice or purchase order. You get Plus too, while the plan runs.',
    'site.for_directors.steps' => [0 => [1 => 'Starting a choir group is free, and so is the whole choir until 14 days after your first rehearsal, for at least 30 days and at most 60. Choir groups are for singers 18 and over.']],
    'site.for_directors.faq' => [0 => [1 => 'One yearly plan covers the whole choir: Choir 25 for up to 25 singers, Choir 60 for up to 60, or larger on request, by card or by invoice or purchase order. It\'s free until 14 days after your first rehearsal, for at least 30 days and at most 60, one trial per director. Your singers never pay, and the plan covers their learning tracks of the choir\'s songs. You also get Plus for your own singing from the day your choir\'s year starts: more storage, every mix to download, and learning tracks of every song. Without a plan, your singers can\'t practice or record the choir\'s own songs until one starts, but they still see the group and their parts, library songs still play, and nothing is deleted.']],
    // /pricing's choir callout.
    'pages.pricing.choir_callout' => 'Leading a choir? One yearly plan covers everyone, your singers never pay, and you get Plus too while the plan runs. We make the tracks of your first song, free.',
    // Who it's for's question about a whole choir (ai-marketing, 2026-11-26).
    'site.for.index.faq' => ['whole_choir' => [1 => 'Yes. Start a choir group and invite your singers by link. It\'s free for the whole choir until 14 days after your first rehearsal, for at least 30 days and at most 60; then one yearly plan covers everyone. Give each singer a part and see who has started and who has recorded it. Choir groups are for singers 18 and over.']],
    // Who it's for's directors band, its cost line (ai-marketing, 2026-11-26), as whole_choir says it.
    'site.for.index.cards' => ['choir-directors' => ['cost' => 'Free for your whole choir until two weeks after your first rehearsal, 30 to 60 days, then one yearly plan. Your first song\'s tracks are free.']],
    // /pricing's private arrangements answer (with plus_private on).
    'pages.pricing.faq_private' => [1 => 'Yes, with Plus. Once a private arrangement has a link or other singers on it, everyone in it needs their own Plus, you too. On your own, one private arrangement stays free. A choir group\'s songs are covered by the choir\'s plan, and finished mixes and videos stay free to hear.'],
    // Who it's for's also-list and the organizations page: choir plans and class licences, by invoice (ai-voice,
    // 2026-11-28: the school licence waits on Stripe with the choir plans, so it shares this switch).
    'site.for.index.also' => ['items' => [9 => [1 => 'Choirs, societies and school bodies: one plan for every choir and class, by invoice.']]],
    'site.for.pages.organizations' => [
        'summary' => 'Choirs, societies and school bodies: one plan for every choir and class, by invoice.',
        'description' => 'Stackapella for organizations: a choir plan for each of your choirs and a class license for each school class, your own songs as part-by-part learning tracks, paid by invoice or purchase order.',
        'try' => ['Contact us', ':plans_contact'],
        'try_note' => 'Tell us about your choirs and classes, and a person answers.',
        'headline' => 'One plan for every one of your choirs',
        'lead' => 'For choirs, singing societies and school music bodies. Your members each learn their part by ear, with a guide voice, on one plan for the whole organization, paid by invoice or purchase order.',
        'sections' => [
            0 => ['heading' => 'One plan for the whole organization', 'body' => 'Tell us how many choirs and classes you have. Each choir runs on a choir plan (Choir 25, Choir 60, or larger on request) and each school class on a class license, and we put them on one invoice or purchase order. Each choir is free until two weeks after its first rehearsal, for at least 30 days and at most 60.'],
            1 => ['heading' => 'Choir groups for your directors', 'body' => 'Each director gets a choir group for an adult choir, and Plus while the plan is paid: share songs, give out the parts, and see who has started. Singers never pay, and directors never see anyone\'s recordings.'],
            6 => ['body' => 'Choir groups are for singers 18 and over, up to 60 each, or more on a larger plan. A school or youth choir with singers aged 13 to 17 uses a teacher\'s class codes instead, under the school rules: see the page for music teachers. Younger children can play the lessons as guests, with no account and no personal details asked. Songs still under someone else\'s copyright need the publisher\'s permission first. Stackapella is in :languages. We never track your members, sell data or send them marketing email.'],
        ],
    ],
    // The Event Schedule page's cost answer: singers join free, the choir is on the trial, then a plan.
    'site.integrations.pages.event-schedule' => ['faq' => [3 => [1 => 'Event Schedule\'s free plan runs a choir\'s season of events and one free lesson type; paid lessons and tickets need its Pro plan. On Stackapella, learning is free: the courses and the warm-up builder. Singers join a choir group free, and the choir itself is free until two weeks after its first rehearsal (at least 30 days, at most 60), then on a choir plan.']]],
    // The directors' and teachers' pages' line about a whole organization (the partner offer's free year is the plans now).
    'pages.site.orgs_body' => 'Choirs, societies and school bodies can have one plan for every choir and class, by invoice.',
    // Music teachers: the class licence, with a free code for 5 students to try it.
    'site.for.pages.music-teachers' => ['sections' => [2 => ['body' => 'There are no class groups or class sharing for students under 18: you lead, and each student uses the lessons and songs on their own. Students from 13 can sign up. Once we\'ve approved you as a teacher, a free code for 5 students lets you try it. For a whole class, contact us for a class license (about :class_price a class a year, by purchase order): up to 60 students, each with a year from when they join. You see only how many have joined, never who.', 'link' => ['Ask about a class license', ':plans_contact']]]],
];
