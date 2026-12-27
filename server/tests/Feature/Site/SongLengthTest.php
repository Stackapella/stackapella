<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Actions\Templates\SyncOfficialTemplates;
use App\Http\Resources\Templates\LibraryItemResource;
use App\Models\Template;
use App\Support\Pages\Landing;
use App\Support\Pages\SongLength;
use App\Support\Pages\SongScore;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * A song's length is one length (SongLength), in the browser too (web/js/bars.js, held to the same list by
 * web/tests/song-length.test.js): Guide Me was 1:54 on its page and 1:55 on its parts' and in the game.
 */
final class SongLengthTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_words_are_the_shared_lists(): void
    {
        $list = json_decode((string) file_get_contents(base_path('../web/tests/fixtures/song-lengths.json')), true)['lengths'];
        $this->assertGreaterThan(3, count($list));

        foreach ($list as $song) {
            $this->assertSame($song['says'], SongLength::clock(SongLength::seconds((float) $song['beats'], (float) $song['tempo'])), $song['song']);
        }
    }

    public function test_a_song_ends_with_its_last_note_in_any_part_and_is_none_without_notes_or_a_tempo(): void
    {
        $part = static fn (float $beat): array => ['guide' => ['notes' => [['beat' => 0, 'length' => 1], ['beat' => $beat, 'length' => 2]]]];

        $this->assertSame(14.0, SongLength::beats(['parts' => [$part(4), $part(12), $part(8)]]));
        $this->assertSame(0.0, SongLength::beats([]));
        $this->assertSame(0.0, SongLength::seconds(12, 0));
    }

    public function test_every_library_song_says_one_length_on_its_page_its_player_and_in_the_catalogue(): void
    {
        app(SyncOfficialTemplates::class)->handle();
        $songs = 0;

        foreach (Template::query()->official()->with('currentVersion')->get() as $template) {
            $data = (array) $template->currentVersion?->data;
            $line = Landing::line($template);
            if ($line === null) {
                continue;
            }
            $says = SongLength::clock(SongLength::seconds(SongLength::beats($data), (float) $data['tempo']));
            $this->assertSame($says, SongScore::of($template, [], SongLength::seconds($line['songBeats'], $line['tempo']))['length'], $template->slug.': its facts');
            $this->assertSame($says, $line['length'], $template->slug.': its player');
            $this->assertSame($says, SongLength::clock(LibraryItemResource::of($template, null)['durationSeconds']), $template->slug.': the catalogue');
            $songs++;
        }

        $this->assertGreaterThan(5, $songs);
    }
}
