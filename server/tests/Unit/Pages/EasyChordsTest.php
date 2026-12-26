<?php

declare(strict_types=1);

namespace Tests\Unit\Pages;

use App\Support\Pages\EasyChords;
use PHPUnit\Framework\TestCase;

/**
 * The chord pages' Easy chords, capo and chord names (App\Support\Pages\EasyChords) give the app's answers for the same
 * songs (web/tests/vectors/easy-chords.json, written from web/js/play-chords.js, play-along.js and chord-shapes.js; the
 * app checks itself against the same file in web/tests/easy-chords.test.js). A rule changed on one side only fails here.
 */
final class EasyChordsTest extends TestCase
{
    /** @return array<string, mixed> */
    private static function vectors(): array
    {
        $data = json_decode((string) file_get_contents(dirname(__DIR__, 4).'/web/tests/vectors/easy-chords.json'), true);
        self::assertIsArray($data);

        return $data;
    }

    public function test_easy_chords_are_the_apps_for_every_song_in_the_vectors(): void
    {
        $songs = (array) self::vectors()['songs'];
        $this->assertGreaterThan(15, count($songs));

        foreach ($songs as $case) {
            $easy = EasyChords::simplify((array) $case['song']);
            $want = array_map(static fn (array $c): array => ['beat' => (float) $c['beat'], 'root' => (int) $c['root'], 'quality' => (string) $c['quality'], 'bass' => null], (array) $case['easy']);
            $this->assertSame($want, $easy, $case['slug']);
        }
    }

    public function test_the_capo_and_the_names_are_the_apps(): void
    {
        foreach ((array) self::vectors()['songs'] as $case) {
            $easy = EasyChords::simplify((array) $case['song']);
            foreach (EasyChords::INSTRUMENTS as $instrument) {
                $this->assertSame($case['capo'][$instrument], EasyChords::suggestCapo($easy, $instrument)['capo'], $case['slug'].' '.$instrument);
            }
            ['tonic' => $tonic, 'minor' => $minor] = EasyChords::parseKey($case['song']['key']);
            $this->assertSame($case['names'], array_map(static fn (array $c): string => EasyChords::name($c, $tonic, $minor), $easy), $case['slug']);
            $written = array_slice(EasyChords::chordList($case['song']['chords']), 0, 12);
            $this->assertSame($case['asWritten'], array_map(static fn (array $c): string => EasyChords::name($c, $tonic, $minor), $written), $case['slug'].' as written');
            $capo = (int) $case['capo']['guitar'];
            $this->assertSame($case['shapes'], array_map(static fn (array $c): string => EasyChords::name([...$c, 'root' => $c['root'] - $capo], $tonic - $capo, $minor), $easy), $case['slug'].' shapes');
        }
    }

    public function test_a_bar_is_counted_in_the_beats_the_app_counts(): void
    {
        foreach (['4/4' => 4, '3/4' => 3, '2/4' => 2, '6/8' => 2, '9/8' => 3, '12/8' => 4] as $time => $beats) {
            $this->assertSame($beats, EasyChords::beatsPerBar($time), $time);
        }
    }

    public function test_a_musicians_play_chords_come_before_made_ones(): void
    {
        $song = ['key' => 'G', 'timeSignature' => '3/4', 'chords' => [['beat' => 0, 'root' => 7, 'quality' => 'maj7', 'bass' => 11]], 'playChords' => [['beat' => 3, 'root' => 0, 'quality' => 'maj', 'bass' => null], ['beat' => 0, 'root' => 7, 'quality' => 'maj', 'bass' => null]]];
        $this->assertSame([['beat' => 0.0, 'root' => 7, 'quality' => 'maj', 'bass' => null], ['beat' => 3.0, 'root' => 0, 'quality' => 'maj', 'bass' => null]], EasyChords::forPlayer($song));
        $this->assertSame('G', EasyChords::name(EasyChords::simplify($song)[0], 7, false));
        $this->assertSame([], EasyChords::forPlayer(['key' => 'C']));
    }
}
