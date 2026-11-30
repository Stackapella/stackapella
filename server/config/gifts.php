<?php

declare(strict_types=1);

/*
| Send it to someone (the gifts switch): the songs it may offer, each with the kind of card it greets by. The app gets
| only the ones open now (live, reviewed, public domain) and not withheld where the visitor is
| (App\Support\Gifts\GiftSongs), in this order.
*/
return [
    'candidates' => [
        'happy-birthday' => 'birthday',
        'silent-night' => 'carol',
        'o-come-all-ye-faithful' => 'carol',
        'joy-to-the-world' => 'carol',
        'hark-the-herald' => 'carol',
        'the-first-noel' => 'carol',
        'away-in-a-manger' => 'carol',
        'deck-the-halls' => 'carol',
        'god-rest-ye' => 'carol',
        'good-king-wenceslas' => 'carol',
        'o-little-town-of-bethlehem' => 'carol',
        'angels-we-have-heard-on-high' => 'carol',
        'jingle-bells' => 'carol',
        'maoz-tzur' => 'hanukkah',
        'oy-chanukah' => 'hanukkah',
    ],
];
