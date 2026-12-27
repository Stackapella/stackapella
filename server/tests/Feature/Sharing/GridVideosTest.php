<?php

declare(strict_types=1);

namespace Tests\Feature\Sharing;

use App\Models\Harmony;
use App\Models\HarmonyConsent;
use App\Models\Part;
use App\Models\ShareVideo;
use App\Models\Take;
use App\Models\User;
use App\Services\Audio\Ffmpeg;
use App\Services\Sharing\Drawing;
use App\Services\Sharing\ShareVideoRenderer;
use App\Services\Sharing\VideoGrid;
use App\Support\AiVoices\AiMark;
use App\Support\Sharing\Contour;
use App\Support\Sharing\HarmonyFacts;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Support\Sharing;
use Tests\Support\Wav;
use Tests\TestCase;

/**
 * The grid video (docs/plus-value-plan.md, feature 4): a tile a part. Free is 720 x 1280 with a small mark and our end
 * card; HD, and leaving our card out, are Plus's.
 */
final class GridVideosTest extends TestCase
{
    use RefreshDatabase;
    use Sharing;

    /**
     * @return array<string, array{int, string, bool, bool}>
     */
    public static function grids(): array
    {
        return [
            '2 parts, free' => [2, 'standard', true, true],
            '4 parts, free' => [4, 'standard', true, true],
            '9 parts, free, an older share' => [9, 'standard', true, false],
            '2 parts, HD' => [2, 'hd', true, true],
            '4 parts, HD, no card' => [4, 'hd', false, true],
            '9 parts, HD' => [9, 'hd', true, true],
            '4 parts, standard, no card' => [4, 'standard', false, true],
        ];
    }

    #[DataProvider('grids')]
    public function test_a_grid_renders_at_its_size_with_its_mark_and_card_as_chosen(int $parts, string $quality, bool $mark, bool $contours): void
    {
        $audio = $this->temp('grid-audio');
        file_put_contents($audio, Wav::stereo(3.0));
        $out = $audio.'.mp4';
        $colors = ['#f47b31', '#2cdcaf', '#4f91f2'];
        $tracks = [];

        for ($i = 0; $i < $parts; $i++) {
            $tracks[] = ['name' => 'Part '.($i + 1), 'color' => $colors[$i % 3], 'peaks' => base64_encode(str_repeat(chr(200), 60)), ...($contours ? ['contour' => base64_encode(str_repeat(chr(Contour::byte(60.0 + $i)), 60))] : [])];
        }

        app(ShareVideoRenderer::class)->render(['audio' => $audio, 'out' => $out, 'start' => 0.0, 'end' => 3.0, 'look' => 'dark', 'title' => 'Amazing Grace', 'singers' => 'Sung by Ana', 'song' => '', 'link' => 'stackapella.com/v/abc', 'tracks' => $tracks, 'lines' => [[['text' => 'Oh', 'start' => 0.5, 'end' => 2.0, 'joins' => false]]], 'layout' => 'grid', 'quality' => $quality, 'mark' => $mark], static function (): void {});

        $probe = json_decode(Process::run(['ffprobe', '-v', 'error', '-count_frames', '-select_streams', 'v', '-show_entries', 'stream=width,height,nb_read_frames', '-of', 'json', $out])->output(), true);
        [$width, $height] = $quality === 'hd' ? [1080, 1920] : [720, 1280];
        $this->assertSame([$width, $height], [$probe['streams'][0]['width'] ?? null, $probe['streams'][0]['height'] ?? null]);
        // The section, then the 2-second card when there is one.
        $this->assertEqualsWithDelta((3 + ($mark ? 2 : 0)) * (int) config('sharing.videos.fps'), (int) ($probe['streams'][0]['nb_read_frames'] ?? 0), 1);

        $frame = $this->frame($out, 1.0);
        $scale = $width / 1080;
        // The corner over the title: the mark on a standard grid with our card, else the plain background.
        $this->assertSame($quality === 'standard' && $mark, $this->drawn($frame, (int) (700 * $scale), (int) (118 * $scale), (int) (340 * $scale), (int) (40 * $scale)));

        // Every tile is lit while its part sings: its edge in its color, where the layout puts it.
        foreach (VideoGrid::layout($parts, $width, $this->top($scale), $this->foot($scale), $scale)['tiles'] as $i => $tile) {
            $this->assertNear($colors[$i % 3], (int) imagecolorat($frame, $tile['x'] + 1, $tile['y'] + intdiv($tile['h'], 2)), "tile {$i}");
        }

        @unlink($audio);
        @unlink($out);
    }

    /** Where the renderer starts the grid under a one-line title with no song line. */
    private function top(float $scale): int
    {
        return $scale === 1.0 ? 398 : 2 * (int) round(398 * $scale / 2);
    }

    private function foot(float $scale): int
    {
        return $scale === 1.0 ? 1240 : 2 * (int) round(1240 * $scale / 2);
    }

    private function temp(string $name): string
    {
        return (string) tempnam(sys_get_temp_dir(), $name);
    }

    private function frame(string $video, float $at): \GdImage
    {
        $png = $this->temp('grid-frame').'.png';
        Process::run(['ffmpeg', '-v', 'error', '-y', '-ss', (string) $at, '-i', $video, '-frames:v', '1', $png])->throw();
        $image = imagecreatefrompng($png);
        @unlink($png);

        return $image instanceof \GdImage ? $image : throw new \LogicException('No frame.');
    }

    private function drawn(\GdImage $image, int $x, int $y, int $w, int $h): bool
    {
        for ($i = $x; $i < $x + $w; $i++) {
            for ($j = $y; $j < $y + $h; $j++) {
                if (((int) imagecolorat($image, $i, $j) >> 8 & 0xFF) > 90) {
                    return true;
                }
            }
        }

        return false;
    }

    private function assertNear(string $hex, int $color, string $what): void
    {
        $got = [$color >> 16 & 0xFF, $color >> 8 & 0xFF, $color & 0xFF];
        $want = [(int) hexdec(substr($hex, 1, 2)), (int) hexdec(substr($hex, 3, 2)), (int) hexdec(substr($hex, 5, 2))];
        $this->assertLessThan(150, abs($got[0] - $want[0]) + abs($got[1] - $want[1]) + abs($got[2] - $want[2]), $what.' is '.implode(',', $got).", not near {$hex}");
    }

    public function test_up_to_nine_tiles_fill_their_rows(): void
    {
        $this->assertSame([[1], [1, 1], [1, 1, 1], [2, 2], [2, 2, 1], [2, 2, 2], [3, 3, 1], [3, 3, 2], [3, 3, 3], [3, 3, 3]], array_map(VideoGrid::rows(...), [1, 2, 3, 4, 5, 6, 7, 8, 9, 12]));

        foreach ([[1080, 1.0], [720, 2 / 3]] as [$width, $scale]) {
            foreach (range(1, 9) as $count) {
                $layout = VideoGrid::layout($count, $width, 400, (int) (1240 * $scale), $scale);
                $this->assertCount($count, $layout['tiles']);

                foreach ($layout['tiles'] as $tile) {
                    $this->assertSame([0, 0, 0, 0], [$tile['x'] % 2, $tile['y'] % 2, $tile['w'] % 2, $tile['h'] % 2], "{$count} tiles, in even pixels");
                    $this->assertLessThanOrEqual($width - $layout['tiles'][0]['x'], $tile['x'] + $tile['w']);
                    $this->assertGreaterThanOrEqual(400, $tile['y']);
                    $this->assertLessThanOrEqual((int) (1240 * $scale), $tile['y'] + $tile['h']);
                }
            }
        }
    }

    public function test_a_part_is_lit_while_it_sings_and_through_a_breath(): void
    {
        // Silence, half a second sung, a breath of 0.2 s, more, a long rest, then one stray click.
        $outline = str_repeat(chr(0), 10).str_repeat(chr(200), 10).str_repeat(chr(2), 4).str_repeat(chr(150), 6).str_repeat(chr(0), 20).chr(200).str_repeat(chr(0), 9);
        $this->assertSame([[0.5, 1.5]], VideoGrid::singing($outline, 0.0, 3.0));
        $this->assertSame([[0.2, 0.5]], VideoGrid::singing($outline, 1.0, 1.0));
        $this->assertSame([], VideoGrid::singing('', 0.0, 3.0));
        $this->assertSame([0, 1, 1, 109, 255], array_map(Contour::byte(...), [null, 24.0, 10.0, 60.0, 127.0]));
        $this->assertSame('#808080', Drawing::mix('#000000', '#ffffff', 0.5));
    }

    public function test_free_makes_a_standard_grid_of_30_seconds_and_hd_or_no_card_is_plus(): void
    {
        config(['counts.enabled' => true]);
        Queue::fake();
        $user = $this->owner();
        $harmony = Harmony::factory()->create(['project_id' => null, 'user_id' => $user->id, 'frames' => 48000 * 90]);
        $url = '/api/harmonies/'.$harmony->public_id.'/videos';
        $grid = ['startSeconds' => 5, 'endSeconds' => 65, 'layout' => 'grid'];

        foreach (['video_hd' => ['quality' => 'hd', 'mark' => false], 'video_mark' => ['mark' => false]] as $reason => $choice) {
            $refused = $this->postJson($url, [...$grid, ...$choice]);
            $this->assertMatchesContract($refused, 'videos.create', 403);
            $refused->assertJsonPath('code', 'plus_required')->assertJsonPath('reason', $reason);
        }
        // A strip has one size and always our card.
        $this->postJson($url, ['startSeconds' => 0, 'endSeconds' => 10, 'quality' => 'hd'])->assertJsonValidationErrors('quality');
        $this->postJson($url, ['startSeconds' => 0, 'endSeconds' => 10, 'mark' => false])->assertJsonValidationErrors('mark');
        $this->postJson($url, [...$grid, 'layout' => 'mosaic'])->assertJsonValidationErrors('layout');
        $this->assertSame(0, ShareVideo::query()->count());

        $made = $this->postJson($url, $grid);
        $this->assertMatchesContract($made, 'videos.create', 202);
        $made->assertJsonPath('data.layout', 'grid')->assertJsonPath('data.quality', 'standard')->assertJsonPath('data.mark', true)->assertJsonPath('data.startSeconds', 5)->assertJsonPath('data.endSeconds', 35);
        // The same again is the same video; the strip of that section is another.
        $this->postJson($url, $grid)->assertStatus(200)->assertJsonPath('data.id', $made->json('data.id'));
        $this->postJson($url, ['startSeconds' => 5, 'endSeconds' => 35])->assertStatus(202)->assertJsonPath('data.layout', 'strip');

        $user->forceFill(['plan' => 'plus'])->save();
        $hd = $this->postJson($url, [...$grid, 'quality' => 'hd', 'mark' => false])->assertStatus(202);
        $hd->assertJsonPath('data.quality', 'hd')->assertJsonPath('data.mark', false)->assertJsonPath('data.endSeconds', 65);

        // Plus ending takes nothing back: the video made stays theirs to download.
        ShareVideo::query()->latest('id')->firstOrFail()->forceFill(['status' => ShareVideo::READY, 'file_key' => 'exports/videos/a.mp4', 'expires_at' => now()->addDay()])->save();
        $user->forceFill(['plan' => 'free'])->save();
        $this->getJson('/api/videos/'.$hd->json('data.id'))->assertJsonPath('data.status', 'ready');
        $this->postJson($url, [...$grid, 'quality' => 'hd'])->assertForbidden();
    }

    public function test_a_shares_pitch_and_parts_are_kept_for_its_grid_and_the_made_video_is_counted(): void
    {
        config(['counts.enabled' => true]);
        $this->owner();
        [$project, $part] = $this->recordedProject(3.0);
        $outline = base64_encode(str_repeat(chr(200), 60));
        $contour = base64_encode(str_repeat(chr(Contour::byte(62.0)), 60));
        $tracks = [['name' => 'Alto', 'color' => '#e4a94b', 'peaks' => $outline, 'contour' => $contour, 'partId' => $part], ['name' => 'Soprano', 'color' => '#6fa8dc', 'peaks' => $outline, 'partId' => '00000000-0000-4000-8000-000000000000']];

        // Longer than the mix, or not base64: refused, as the peaks are.
        $this->startHarmony($project, Wav::stereo(3.0), ['tracks' => [[...$tracks[0], 'contour' => base64_encode(str_repeat('a', 200))]]])->assertJsonValidationErrors('tracks.0.contour');

        $harmony = $this->shareHarmony($project, Wav::stereo(3.0), ['tracks' => $tracks]);
        $this->assertEquals(['name' => 'Alto', 'color' => '#e4a94b', 'peaks' => $outline, 'kind' => 'voice', 'contour' => $contour, 'part' => Part::query()->where('uuid', $part)->value('id'), 'key' => 'alto'], $harmony->tracks[0]);
        $this->assertEqualsCanonicalizing(['name', 'color', 'peaks', 'kind'], array_keys($harmony->tracks[1]));

        $made = $this->postJson('/api/harmonies/'.$harmony->public_id.'/videos', ['startSeconds' => 0, 'endSeconds' => 3, 'layout' => 'grid'])->assertStatus(202);
        $shown = $this->getJson('/api/videos/'.$made->json('data.id'));
        $this->assertMatchesContract($shown, 'videos.show', 200);
        $shown->assertJsonPath('data.status', 'ready');
        $this->assertSame([1, 0, 0], array_map(static fn (string $kind): int => (int) DB::table('usage_counts')->where('kind', $kind)->sum('count'), ['grid_video_made:free', 'video_hd', 'video_mark_off']));
    }

    public function test_a_deleted_shares_pitch_goes_with_its_sound(): void
    {
        $this->owner();
        [$project, $part] = $this->recordedProject(3.0);
        $line = base64_encode(str_repeat(chr(200), 60));
        $harmony = $this->shareHarmony($project, Wav::stereo(3.0), ['tracks' => [['name' => 'Alto', 'color' => '#e4a94b', 'peaks' => $line, 'contour' => $line, 'partId' => $part]]]);
        $this->assertArrayHasKey('contour', $harmony->tracks[0]);

        $this->deleteJson('/api/harmonies/'.$harmony->public_id)->assertSuccessful();

        $harmony->refresh();
        $this->assertNull($harmony->audio_key);
        $this->assertArrayNotHasKey('contour', $harmony->tracks[0]);
        $this->assertSame('Alto', $harmony->tracks[0]['name']);
    }

    public function test_tiles_carry_initials_only_for_singers_the_page_may_name(): void
    {
        $owner = $this->owner();
        $owner->forceFill(['name' => 'Ana María Ruiz'])->save();
        $sam = User::factory()->create(['name' => 'Sam Lee', 'adult_confirmed_at' => now()]);
        [$project] = $this->recordedProject();
        $mine = Take::query()->firstOrFail();
        $theirs = Take::factory()->create(['recorded_by' => $sam->id]);
        $harmony = Harmony::factory()->create(['project_id' => null, 'user_id' => $owner->id, 'singer_ids' => [$sam->id], 'take_ids' => [$mine->id, $theirs->id]]);
        $tracks = $harmony->tracks;
        $harmony->forceFill(['tracks' => [[...$tracks[0], 'part' => $mine->part_id], [...$tracks[1], 'part' => $theirs->part_id]]])->save();
        $notes = fn (): array => array_column(app(HarmonyFacts::class)->tiles($harmony->fresh() ?? $harmony)['tracks'], 'note');

        // Not agreed yet: named nowhere, so no initials.
        $this->assertSame(['AR', ''], $notes());
        HarmonyConsent::factory()->create(['harmony_id' => $harmony->id, 'user_id' => $sam->id, 'status' => HarmonyConsent::AGREED]);
        $this->assertSame(['AR', 'SL'], $notes());
        $sam->forceFill(['hide_profile' => true])->save();
        $this->assertSame(['AR', ''], $notes());

        // In letters the video's type lacks: no initials for the singer, and the part by its number.
        $sam->forceFill(['hide_profile' => false, 'name' => 'שמואל לוי'])->save();
        $harmony->forceFill(['tracks' => [$harmony->tracks[0], [...$harmony->tracks[1], 'name' => 'אלט']]])->save();
        $this->assertSame([[$tracks[0]['name'], 'Part 2'], ['AR', '']], [array_column(app(HarmonyFacts::class)->tiles($harmony->fresh() ?? $harmony)['tracks'], 'name'), $notes()]);

        // Alone, a part's name says it all.
        $harmony->forceFill(['singer_ids' => []])->save();
        $this->assertSame(['', ''], $notes());
    }

    public function test_an_ai_part_says_so_on_its_tile_whatever_the_plan(): void
    {
        config(['counts.enabled' => true]);
        $user = $this->owner();
        $user->forceFill(['plan' => 'plus'])->save();
        $harmony = Harmony::factory()->create(['project_id' => null, 'user_id' => $user->id, 'own_voice_parts' => ['Alto']]);
        $facts = app(HarmonyFacts::class);
        $this->assertSame(['', 'AI voice'], array_column($facts->tiles($harmony)['tracks'], 'note'));

        // An older share whose AI part was renamed: no tile can say it, so the video does.
        $harmony->forceFill(['own_voice_parts' => ['Tenor']])->save();
        $this->assertSame([['', ''], 'Some parts are AI voices'], [array_column($facts->tiles($harmony)['tracks'], 'note'), $facts->tiles($harmony)['aiNote']]);
        $harmony->forceFill(['own_voice_parts' => null])->save();
        $this->assertSame('', $facts->tiles($harmony)['aiNote']);

        // In HD without our card, the file's own AI marking stays.
        $harmony->forceFill(['own_voice_parts' => ['Alto']])->save();
        Storage::disk('private')->put((string) $harmony->audio_key, Wav::stereo(3.0));
        $made = $this->postJson('/api/harmonies/'.$harmony->public_id.'/videos', ['startSeconds' => 0, 'endSeconds' => 3, 'layout' => 'grid', 'quality' => 'hd', 'mark' => false, 'words' => false])->assertStatus(202);
        $video = ShareVideo::query()->latest('id')->firstOrFail();
        $this->assertSame([ShareVideo::READY, $made->json('data.id')], [$video->status, $video->sqid()]);
        $file = $this->temp('grid-tags');
        file_put_contents($file, (string) Storage::disk('private')->get((string) $video->file_key));
        $this->assertSame(AiMark::line(), app(Ffmpeg::class)->tags($file)['description'] ?? null);
        @unlink($file);
        $this->assertSame([1, 1, 1], array_map(static fn (string $kind): int => (int) DB::table('usage_counts')->where('kind', $kind)->sum('count'), ['grid_video_made:plus', 'video_hd', 'video_mark_off']));
    }
}
