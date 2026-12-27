<?php

declare(strict_types=1);

namespace Tests\Unit\Templates;

use App\Support\Templates\NoteSpelling;
use PHPUnit\Framework\TestCase;

/**
 * The song pages write a note as the app does: the same answers, from one file (web/tests/vectors/note-spelling.json, written from
 * web/js/spelling.js; the app checks itself against it in web/tests/spelling.test.js). A rule changed on one side only fails here.
 */
final class NoteSpellingTest extends TestCase
{
    public function test_every_note_is_written_as_the_app_writes_it(): void
    {
        $data = json_decode((string) file_get_contents(dirname(__DIR__, 4).'/web/tests/vectors/note-spelling.json'), true);
        $this->assertIsArray($data);
        $this->assertGreaterThan(100, count($data['cases']));

        foreach ($data['cases'] as $case) {
            // The pages never move a song: the app's transposing is done to the numbers here.
            $by = (int) $case['transpose'];
            $notes = array_map(static fn (array $n): array => ['beat' => $n[0], 'pitch' => $n[1] + $by], $case['notes']);
            $chords = array_map(static fn (array $c): array => ['beat' => $c[0], 'root' => $c[1] + $by, 'quality' => $c[2], 'bass' => $c[3] === null ? null : $c[3] + $by], $case['chords']);
            $this->assertSame($case['names'], implode(' ', array_map(NoteSpelling::name(...), NoteSpelling::notes($notes, $case['key'], $chords))), $case['why'].' in '.$case['key']);
        }
    }

    public function test_a_parts_range_is_named_as_its_own_notes_are_written(): void
    {
        $song = ['key' => 'Bb', 'chords' => [['beat' => 0, 'root' => 2, 'quality' => 'dom7', 'bass' => null]]];
        $part = ['range' => ['low' => 61, 'high' => 66], 'guide' => ['notes' => [['beat' => 0, 'pitch' => 62], ['beat' => 1, 'pitch' => 66], ['beat' => 2, 'pitch' => 62]]]];
        $this->assertSame(['low' => 'Db4', 'high' => 'F#4'], NoteSpelling::range($song, $part), 'F sharp by its chord; one the part never sings, by the key');
        $this->assertSame(['low' => 'Db4', 'high' => 'Gb4'], NoteSpelling::range(['key' => 'Bb'], $part), 'no chords: the key alone');
        $this->assertSame(['low' => 'C-1', 'high' => 'C-1'], NoteSpelling::range([], []), 'a file with nothing in it');
    }
}
