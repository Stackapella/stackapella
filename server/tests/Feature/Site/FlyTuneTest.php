<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Actions\Templates\SyncOfficialTemplates;
use App\Models\Template;
use App\Support\Pages\FlyTune;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** A song's notes as Fly the Song's page draws them: a ring to a syllable, the line through every note, and no drawing of a song it can't. */
final class FlyTuneTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_tune_has_a_ring_to_a_syllable_and_a_line_through_every_note(): void
    {
        $tune = $this->tune('amazing-grace');
        $run = $tune->run();
        // Amazing Grace has 28 syllables, and seven quick notes sung on the one before: as many rings as in the game.
        $this->assertCount(28, $run['rings']);
        [$wide, $tall] = FlyTune::RUN;

        foreach ($run['rings'] as $i => [$x, $y]) {
            $this->assertTrue($x > ($run['rings'][$i - 1][0] ?? 0) && $x < $wide && $y > 10 && $y < $tall - 10, "ring {$i} is out of the picture");
        }

        // The higher the note, the higher its ring: "maz" is over "A", and "once" is the highest of all.
        $this->assertLessThan($run['rings'][0][1], $run['rings'][1][1]);
        $this->assertSame(min(array_column($run['rings'], 1)), $run['rings'][15][1]);
        // The line only ever goes to the right, from edge to edge.
        preg_match_all('/[MHC ]([\d.]+)(?: [\d.]+)?/', (string) preg_replace('/C([\d.]+) [\d.]+ ([\d.]+) [\d.]+ /', 'H$1H$2H', $run['line']), $across);
        $places = array_map('floatval', $across[1]);
        $sorted = $places;
        sort($sorted);
        $this->assertSame($sorted, $places);
        $this->assertSame([0.0, (float) $wide], [$places[0], $places[count($places) - 1]]);
    }

    public function test_the_last_line_has_each_part_at_its_own_height(): void
    {
        $rows = $this->tune('amazing-grace')->rows(['soprano', 'alto', 'tenor', 'bass']);
        $this->assertSame(['soprano', 'alto', 'tenor', 'bass'], array_keys($rows));
        $starts = array_column($rows, 'at');
        $sorted = $starts;
        sort($sorted);
        $this->assertSame($sorted, $starts, 'the names stand in the order of the voices');

        foreach ($rows as $part => $row) {
            $this->assertNotEmpty($row['rings'], $part);

            foreach ($row['bars'] as [$x, , $long]) {
                $this->assertTrue($x > 0 && $long > 4 && $x + $long <= FlyTune::ROWS[0], $part);
            }
        }
    }

    public function test_a_song_with_no_tune_marked_or_no_lines_is_not_drawn(): void
    {
        $this->tune('amazing-grace');
        $song = Template::query()->where('slug', 'amazing-grace')->whereNull('owner_id')->with('currentVersion')->firstOrFail();
        $data = $song->currentVersion->data;
        $song->currentVersion->data = [...$data, 'parts' => array_map(static fn (array $part): array => [...$part, 'melody' => false], $data['parts'])];
        $this->assertNull(FlyTune::of($song));
        $song->currentVersion->data = [...$data, 'sections' => []];
        $this->assertNull(FlyTune::of($song));
    }

    private function tune(string $slug): FlyTune
    {
        app(SyncOfficialTemplates::class)->handle();
        $tune = FlyTune::of(Template::query()->where('slug', $slug)->whereNull('owner_id')->with('currentVersion')->firstOrFail());
        $this->assertInstanceOf(FlyTune::class, $tune);

        return $tune;
    }
}
