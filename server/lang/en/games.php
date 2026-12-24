<?php

declare(strict_types=1);

// The games' public pages (App\Support\Pages\FlyPage; docs/fly-the-song-launch-page-plan.md). Only what the game does
// today, checked against docs/kite-game-plan.md; behind the fly_song switch until it's open to everyone.
return [
    'fly' => [
        'title' => 'Free Singing Game: Fly a Paper Airplane With Your Voice',
        'description' => 'Sing to fly a paper airplane through the rings of a real song. Catch them all and you sang it in tune. Free, in your browser, with a mic.',
        'eyebrow' => 'A free singing game',
        'headline' => 'Fly the Song',
        'lead' => 'Your voice flies a paper airplane. Sing higher and it climbs, sing lower and it dips. Catch every ring and you sang the song in tune.',
        'play' => 'Fly your first song',
        'meta' => 'A free singing game. In your browser, with a mic.',
        'scene_alt' => 'A white paper airplane with red tips and a red ribbon flies into a violet ring over a lake, with a small village and gray mountains beyond, all in watercolor.',
        'how' => [
            'headline' => 'Your pitch is the pilot.',
            'steps' => [
                ['Hum your starting note', 'Low and easy. The song begins there, and the plane lifts off the grass. Then wait for the count.'],
                ['Follow the tune', 'Higher notes fly higher. How loud you sing changes nothing, so there\'s no need to push. If you drift, the picture shows you which way to go.'],
                ['Catch the violet rings', 'Each one waits at the height of its note. Go through them all and you sang it in tune and in time.'],
            ],
        ],
        'clip' => [
            'watch' => 'Watch a flight',
            'again' => 'Watch it again',
            'caption' => 'Parts of a real flight, Amazing Grace, flown by a singer\'s voice. :seconds seconds, no sound.',
            'label' => 'A flight over Amazing Grace, without sound',
            // The whole film in the clip's place, once it's on the site (App\Support\Site\FlyFilm).
            'film_caption' => 'A flight over Amazing Grace, flown by a singer\'s voice. About a minute, with sound.',
            'film_alt' => 'The film\'s first picture: the title Fly the Song on a paper card over a painted valley, a paper airplane waiting on the grass.',
            'alt' => 'The game during a flight: the paper airplane at a ring, the notes on a staff at the right edge, and the words being sung on a paper card below.',
        ],
        'day' => [
            'headline' => 'One song, one day.',
            'lead' => 'You take off in the afternoon. By the last line, the stars are out.',
            'play' => 'Play the verse',
            'stop' => 'Stop',
            'again' => 'Play it again',
            'hours' => [
                'afternoon' => ['name' => 'Afternoon', 'alt' => 'The plane at a ring over a stream in a green valley, a mountain beyond.'],
                'golden' => ['name' => 'Golden hour', 'alt' => 'The plane high over the river as the light turns gold, a stone bridge ahead.'],
                'sunset' => ['name' => 'Sunset', 'alt' => 'The plane at a ring under a stone bridge, the sunset glowing through its arch.'],
                'night' => ['name' => 'Night', 'alt' => 'The plane over dark water under the moon, a barn, a windmill and a small lit house on the banks.'],
            ],
        ],
        'end' => [
            'headline' => 'Every ring you caught goes up as a firework.',
            'body' => 'They open over the water in the order you sang them. Then the sun comes up, and the plane glides home.',
            'watch' => ['Watch your flight again', 'and hear yourself sing it.'],
            'line' => ['Fly one line again', 'when it got away from you.'],
            'share' => ['Share a flight', 'and a friend can watch the plane fly your voice.'],
            'alt' => 'Painted fireworks in gold, pink and violet over a dark river, with the plane\'s little house lit beside the water.',
        ],
        'songs' => [
            'headline' => 'Every song has its own land.',
            'lead' => 'Shanties cross the sea and carols cross the snow. No two flights are the same: the mountains, the river and the weather change every time. And now and then, something rare.',
            'fly' => 'Fly it',
            'fly_label' => 'Fly :song',
            'learn' => 'Learn the parts',
            'learn_label' => 'Learn the parts of :song',
            'open' => 'No account needed',
            'account' => 'With a free account',
            'lands' => [
                'stars' => ['name' => 'A sky full of stars', 'alt' => 'The plane in a glowing ring over a river at night, a village lit on both banks and the Milky Way above.'],
                'valley' => ['name' => 'A green valley', 'alt' => 'The plane at a ring over a valley of wildflowers, a snowy mountain beyond.'],
                'party' => ['name' => 'Balloons aglow at night', 'alt' => 'Hot air balloons lit from inside over a river at night, the plane at a glowing ring among them, a small lit house on the bank.'],
                'balloons' => ['name' => 'Balloons at sunset', 'alt' => 'Striped hot air balloons over a river at sunset, a rowing boat tied up by the bank, the plane at a ring.'],
            ],
            'more' => 'Nearly every song in our library flies.',
            'more_link' => 'All songs',
        ],
        'harmony' => [
            'headline' => 'Know the tune? Fly the harmony.',
            'body' => 'The alto, the tenor and the bass have rings of their own. Fly one, or learn it first, note by note.',
            'pick' => 'The part to fly',
            'tune' => 'Melody',
            'drawing' => 'The last line of :song: the melody and the parts under it, each note at its own height, the chosen part as rings with the plane\'s red line through them.',
            'parts' => [
                'alto' => ['name' => 'Alto', 'fly' => 'Fly the alto of :song', 'learn' => 'Learn the alto first'],
                'tenor' => ['name' => 'Tenor', 'fly' => 'Fly the tenor of :song', 'learn' => 'Learn the tenor first'],
                'bass' => ['name' => 'Bass', 'fly' => 'Fly the bass of :song', 'learn' => 'Learn the bass first'],
            ],
        ],
        'faq_label' => 'Questions',
        'faq' => [
            ['Do I need to be a good singer?', 'No. Pick a song you know well, then hum a low, easy note: the song begins there. If you drift, the picture shows you which way to go, and a line that got away can be flown again on its own.'],
            ['Do I need a mic?', 'Yes, and the one in your phone or laptop is fine. Your browser asks before the game can listen.'],
            ['Do I need headphones?', 'No. They help, because the quiet chords under the song stay out of the mic, but you can play without them.'],
            ['What if my voice is low or high?', 'Hum a low note that\'s easy for you, and the song begins there, so a bass and a soprano can fly the same song. If that would take its highest notes out of your reach, it starts a little lower.'],
            ['Is anything recorded?', 'Your flight is kept on your device, so you can watch it again and hear yourself. If you\'re signed in, it\'s saved with your other recordings. Nobody else hears it unless you share it.'],
            ['Does it work on a phone?', 'Yes, in the browser, with nothing to install.'],
            ['Is it free?', 'Yes. A few songs need no account at all, and the rest need only a free one.'],
        ],
        // The last answer, once flights are shared (flight_shares): each account's first video is free.
        'faq_free_shared' => 'Yes. A few songs need no account at all, and the rest need only a free one. Sharing a flight by its link is free, and so is your first flight video. With Plus, every flight can be a video.',
        'close' => [
            'headline' => 'New to singing? Start with one note.',
            'line' => 'Lesson 1 finds a note that\'s comfortable for you, then puts a harmony around it. Free, with nothing to install.',
            'button' => 'Start lesson 1',
        ],
        // Its card on /tools, in a group of its own.
        'card' => [
            'group' => 'Play',
            'group_line' => 'A game you play with your voice.',
            'line' => 'Sing to fly a paper airplane over a painted valley, through the rings of a real song.',
            'open' => 'See the game',
            'mic' => 'Uses your mic',
        ],
    ],
];
