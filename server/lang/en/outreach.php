<?php

declare(strict_types=1);

/*
 * Outreach drafts (docs/outreach-plan.md): a start for each angle that Hillel edits before sending,
 * plain text. Short, as Hillel asked (2026-11-05: "just asking if they're willing to take a look at
 * the app"): Hillel's own words (2026-11-07), a few features that fit the group, the main page (:link) and his name.
 */
return [
    'angles' => [
        'school' => [
            'subject' => 'Would you take a look at my singing app?',
            'body' => "Hi,\n\nMy name is Hillel. I'm a singer and programmer and have been working on an app to help people (including myself) become better singers.\n\nFor students, there are free courses on pitch, ear training, sight-singing and harmony, a guide voice for each part, and feedback on how close they are to each note as they sing.\n\nThe courses are all free, if you have the time to take a look I'd very much appreciate any feedback you have.\n\n:link\n\nCheers,\nHillel",
        ],
        'choir_groups' => [
            'subject' => 'Would you take a look at my singing app?',
            'body' => "Hi,\n\nMy name is Hillel. I'm a singer and programmer and have been working on an app to help people (including myself) become better singers.\n\nFor a choir, each singer can learn their own part at home with a guide voice singing it alongside them and see how close they are to each note, and a director can share songs with the choir, give each singer a part and see who has started and recorded it.\n\nIf you send me a song your choir is rehearsing, I'll make part-by-part learning tracks for your singers, free (it needs to be public domain or your own arrangement).\n\nThe courses are all free, if you have the time to take a look I'd very much appreciate any feedback you have.\n\n:link\n\nCheers,\nHillel",
        ],
        'course' => [
            'subject' => 'Would you take a look at my singing app?',
            'body' => "Hi,\n\nMy name is Hillel. I'm a singer and programmer and have been working on an app to help people (including myself) become better singers.\n\nEach singer can learn their part with a guide voice and see how close they are to each note, then record it over the other parts to hear the whole arrangement.\n\nThe courses are all free, if you have the time to take a look I'd very much appreciate any feedback you have.\n\n:link\n\nCheers,\nHillel",
        ],
        'practice_tool' => [
            'subject' => 'Would you take a look at my singing app?',
            'body' => "Hi,\n\nMy name is Hillel. I'm a singer and programmer and have been working on an app to help people (including myself) become better singers.\n\nEach singer can learn their part with a guide voice and see how close they are to each note, then record it over the other parts to hear the whole arrangement.\n\nThe courses are all free, if you have the time to take a look I'd very much appreciate any feedback you have.\n\n:link\n\nCheers,\nHillel",
        ],
        // Hillel, 2026-12-10: short and friendly, like him, no lists, no pitch. Waits for his yes on these words before any
        // goes out automatically (flag outreach_repertoire).
        'repertoire' => [
            'subject' => 'Free part tracks for :pieces',
            'body' => "Hi,\n\nI'm Hillel, a singer who builds a free app for learning harmony parts. I saw :org is singing :pieces :when, so here are free part-by-part tracks for your singers: :link\n\nWould you take a look? No worries if it's not for you.\n\nCheers,\nHillel",
        ],
    ],

    'concert' => [
        'unknown_song' => 'That isn\'t a library song with part pages.',
        'and' => 'and',
        // When the concert is, as the draft says it: its season where it is, else "soon".
        'when' => ['spring' => 'this spring', 'summer' => 'this summer', 'autumn' => 'this autumn', 'winter' => 'this winter', 'soon' => 'soon'],
        // Why a program's piece matched one of our songs, or didn't (Concerts::match), for whoever checks it.
        'reasons' => [
            'title_and_composer' => 'Matched :song: the same title as ours (:name), and :maker wrote it.',
            'traditional' => 'Matched :song: the same title as ours (:name), and both are traditional.',
            'other_name' => 'Matched :song: another name it\'s known by (:name), and :maker wrote it.',
            'other_name_traditional' => 'Matched :song: another name it\'s known by (:name), and both are traditional.',
            'by_hand' => 'Chosen by hand: :song.',
            'no_song' => 'No song of ours has this title or another name like it.',
            'no_composer' => 'The same title as our :song, but the program gives none of its composers: add the composer as printed, or choose the song by hand.',
            'other_composer' => 'The same title as our :song, but the composer given isn\'t its composer.',
            'not_checked' => 'Would match :song, but its score isn\'t checked against the composer\'s yet.',
            'two_songs' => 'Matches more than one of our songs (:song): choose one by hand.',
        ],
    ],

    'import' => [
        'suppressed' => 'This address is on the do-not-contact list.',
        'in_progress' => 'Already being written to: left as it is.',
        'unverified' => 'Contact not checked on the page yet.',
        'bad_contact' => 'A contact is an email address or a contact form\'s web address.',
    ],

    'follow_up' => [
        'subject' => 'Re: :subject',
        'body' => "Hi again, just checking this didn't get buried. No worries if it's not for you.\n\n:link\n\nHillel",
        // An angle's own follow-up, where it has an offer to add (Hillel, 2026-11-08: the learning tracks, for choirs only).
        'angles' => [
            'choir_groups' => "Hi again, just checking this didn't get buried. One more thought: if you send me a song your choir is rehearsing, I'll make part-by-part learning tracks for your singers, free (it needs to be public domain or your own arrangement). No worries if it's not for you.\n\n:link\n\nHillel",
        ],
    ],
];
