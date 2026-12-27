<?php

declare(strict_types=1);

namespace Tests\Unit\Pages;

use App\Support\Pages\SongLanes;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

/**
 * A song card's first page of lanes, written with the page (App\Support\Pages\SongLanes). The song is the script's test's
 * too (web/tests/lanes.test.js): both write these same numbers, so nothing moves when the script takes the card over.
 */
final class SongLanesTest extends TestCase
{
    /** @return array<string, mixed> */
    private static function song(): array
    {
        return ['timeSignature' => '3/4', 'pickupBeats' => 1, 'parts' => [
            ['key' => 'soprano', 'guide' => ['notes' => [['beat' => 0, 'length' => 1, 'pitch' => 62, 'lyric' => 'A-'], ['beat' => 1, 'length' => 2, 'pitch' => 67, 'lyric' => 'maz-'], ['beat' => 3, 'length' => 0.5, 'pitch' => 71, 'lyric' => 'ing'], ['beat' => 3.5, 'length' => 0.5, 'pitch' => 67], ['beat' => 4, 'length' => 5, 'pitch' => 71, 'lyric' => 'grace,'], ['beat' => 9, 'length' => 1, 'pitch' => 64, 'lyric' => 'the']]]],
            ['key' => 'bass', 'guide' => ['notes' => [['beat' => 1, 'length' => 3, 'pitch' => 43, 'lyric' => 'oo'], ['beat' => 4, 'length' => 6, 'pitch' => 43]]]],
        ]];
    }

    #[Test]
    public function the_first_page_is_two_whole_bars_with_the_upbeat(): void
    {
        $first = SongLanes::first(self::song());

        $this->assertNotNull($first);
        $this->assertSame(2, $first['last']);
        $this->assertEquals([
            ['beat' => 0, 'length' => 1, 'x' => 0, 'w' => 14.29, 'y' => 1, 'word' => 'A'],
            ['beat' => 1, 'length' => 2, 'x' => 14.29, 'w' => 28.57, 'y' => 0.44, 'word' => 'maz'],
            ['beat' => 3, 'length' => 0.5, 'x' => 42.86, 'w' => 7.14, 'y' => 0, 'word' => 'ing'],
            ['beat' => 3.5, 'length' => 0.5, 'x' => 50, 'w' => 7.14, 'y' => 0.44, 'word' => ''],
            ['beat' => 4, 'length' => 3, 'x' => 57.14, 'w' => 42.86, 'y' => 0, 'word' => 'grace,'],
        ], $first['parts']['soprano']);
        $this->assertCount(2, $first['parts']['bass'], 'a note held over the page ends with it');
    }

    #[Test]
    public function a_bar_of_nine_eight_is_three_beats(): void
    {
        $nine = SongLanes::first([...self::song(), 'timeSignature' => '9/8']);

        $this->assertNotNull($nine);
        $this->assertEquals(SongLanes::first(self::song()), $nine, 'as a bar of 3/4 is: its beats are the bar');
        $this->assertNotEquals(SongLanes::first([...self::song(), 'timeSignature' => '12/8']), $nine);
    }

    #[Test]
    public function a_song_full_of_notes_shows_one_bar_and_a_changing_one_waits_for_the_script(): void
    {
        $busy = ['timeSignature' => '4/4', 'parts' => [['key' => 'a', 'guide' => ['notes' => array_map(static fn (int $i): array => ['beat' => $i / 2, 'length' => 0.5, 'pitch' => 60], range(0, 31))]]]];

        $this->assertSame(1, SongLanes::first($busy)['last'] ?? null);
        $this->assertNull(SongLanes::first([...self::song(), 'meters' => [['beat' => 4, 'timeSignature' => '4/4']]]));
        $this->assertNull(SongLanes::first(['parts' => []]));
    }

    #[Test]
    public function a_card_shows_one_bar_where_a_word_of_two_would_have_no_room(): void
    {
        // The script's test has the same song and the same answer (web/tests/lanes.test.js).
        $notes = [...array_map(static fn (int $i): array => ['beat' => $i / 2, 'length' => 0.5, 'pitch' => 60, 'lyric' => 'word'], range(0, 7)), ['beat' => 4, 'length' => 4, 'pitch' => 60, 'lyric' => 'ah']];
        $short = ['timeSignature' => '4/4', 'parts' => [['key' => 'a', 'guide' => ['notes' => $notes]]]];

        $this->assertSame(2, SongLanes::first($short)['last'] ?? null);
        $this->assertSame(1, SongLanes::first($short, words: true)['last'] ?? null);
        $this->assertEquals(SongLanes::first(self::song()), SongLanes::first(self::song(), words: true), 'two where every word has its room');
    }

    #[Test]
    public function on_a_phone_a_word_longer_than_its_note_stands_beside_it_or_is_left_off_and_is_never_cut(): void
    {
        // The script's test has the same blocks and the same answers (web/tests/lanes.test.js).
        $blocks = array_map(static fn (array $b): array => ['beat' => 0.0, 'length' => 1.0, 'x' => $b[0], 'w' => $b[1], 'y' => $b[2], 'word' => $b[3]], [
            [0.0, 14.29, 1.0, 'A'], [14.29, 28.57, 0.44, 'maz'], [42.86, 7.14, 0.25, 'ing'], [50.0, 7.14, 0.44, ''], [57.14, 7.14, 0.5, 'pipes'], [64.28, 7.14, 0.5, 'pipes'], [71.42, 7.14, 0.0, 'pipes'], [78.56, 7.14, 1.0, 'A'],
        ]);

        $this->assertSame(['', '', 'ln-r2', '', 'ln-over ln-r4', 'ln-r4', 'ln-off ln-r4', ''], SongLanes::beside($blocks));
    }
}
