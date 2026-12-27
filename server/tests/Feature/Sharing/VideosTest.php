<?php

declare(strict_types=1);

namespace Tests\Feature\Sharing;

use App\Actions\Templates\SyncOfficialTemplates;
use App\Jobs\RenderShareVideo;
use App\Models\Harmony;
use App\Models\ShareVideo;
use App\Models\TemplateVersion;
use App\Services\Audio\Ffmpeg;
use App\Support\AiVoices\AiMark;
use App\Support\Flags;
use Illuminate\Contracts\Process\ProcessResult as ProcessResultContract;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Process\Exceptions\ProcessTimedOutException;
use Illuminate\Process\PendingProcess;
use Illuminate\Process\ProcessResult;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Tests\Support\Sharing;
use Tests\Support\Wav;
use Tests\TestCase;

final class VideosTest extends TestCase
{
    use RefreshDatabase;
    use Sharing;

    public function test_a_30_second_harmony_renders_to_a_vertical_mp4_of_the_section_plus_the_end_card(): void
    {
        app(SyncOfficialTemplates::class)->handle();
        $this->owner();
        [$project] = $this->recordedProject(30.0);
        $harmony = $this->shareHarmony($project, Wav::stereo(30.0));
        $this->assertNotNull($harmony->template_version_id);
        $this->assertSame('soprano', $harmony->words_part_key);

        $made = $this->postJson('/api/harmonies/'.$harmony->public_id.'/videos', ['startSeconds' => 0, 'endSeconds' => 30, 'look' => 'dark', 'words' => true]);
        $this->assertMatchesContract($made, 'videos.create', 202);

        $shown = $this->getJson('/api/videos/'.$made->json('data.id'));
        $this->assertMatchesContract($shown, 'videos.show', 200);
        $shown->assertJsonPath('data.status', 'ready')->assertJsonPath('data.progress', 1);
        $this->assertNotNull($shown->json('data.url'));

        $video = ShareVideo::query()->firstOrFail();
        $file = (string) tempnam(sys_get_temp_dir(), 'video-test');
        file_put_contents($file, (string) Storage::disk('private')->get((string) $video->file_key));

        $probe = json_decode(Process::run(['ffprobe', '-v', 'error', '-show_entries', 'stream=codec_name,width,height:format=duration', '-of', 'json', $file])->output(), true);
        @unlink($file);
        $streams = collect((array) ($probe['streams'] ?? []));
        $this->assertSame(['h264', 1080, 1920], [$streams->firstWhere('codec_name', 'h264')['codec_name'] ?? null, $streams->firstWhere('codec_name', 'h264')['width'] ?? null, $streams->firstWhere('codec_name', 'h264')['height'] ?? null]);
        $this->assertNotNull($streams->firstWhere('codec_name', 'aac'));
        // The section, then the 2-second end card.
        $this->assertEqualsWithDelta(32.0, (float) ($probe['format']['duration'] ?? 0), 0.15);
        $this->assertLessThan(15_000_000, $video->bytes);
        $this->assertTrue($video->expires_at?->between(now()->addDays(7)->subMinute(), now()->addDays(7)->addMinute()));
        // No AI voice in it: no AI marking.
        $this->assertSame([], array_intersect_key($this->tagsOf((string) $video->file_key), ['description' => true, 'ai_generated' => true]));

        // A mix holding the sharer's own AI voice: its video says so inside it, as the mix does.
        $harmony->forceFill(['own_voice_parts' => ['alto']])->save();
        $ai = $this->postJson('/api/harmonies/'.$harmony->public_id.'/videos', ['startSeconds' => 0, 'endSeconds' => 3, 'look' => 'dark', 'words' => false]);
        $this->getJson('/api/videos/'.$ai->json('data.id'))->assertJsonPath('data.status', 'ready');
        $tags = $this->tagsOf((string) ShareVideo::query()->latest('id')->firstOrFail()->file_key);
        $this->assertSame([config('ai_marking.text'), AiMark::line()], [$tags['comment'] ?? null, $tags['description'] ?? null]);
    }

    /**
     * @return array<string, string>
     */
    private function tagsOf(string $key): array
    {
        $file = (string) tempnam(sys_get_temp_dir(), 'video-tags');
        file_put_contents($file, (string) Storage::disk('private')->get($key));

        try {
            return app(Ffmpeg::class)->tags($file);
        } finally {
            @unlink($file);
        }
    }

    public function test_a_video_never_draws_letters_its_type_lacks(): void
    {
        app(SyncOfficialTemplates::class)->handle();
        $user = $this->owner();
        $version = TemplateVersion::query()->whereHas('template', fn ($query) => $query->where('slug', 'shchedryk'))->firstOrFail();
        $harmony = Harmony::factory()->create(['project_id' => null, 'user_id' => $user->id, 'template_version_id' => $version->id, 'words_part_key' => $version->data['parts'][0]['key'], 'bpm' => 120, 'beat_zero_ms' => 0]);
        Storage::disk('private')->put((string) $harmony->audio_key, Wav::stereo(4.0));

        // The picture of a video of it as it now is, its words asked for or not.
        $picture = function (string $title, string $name, bool $words) use ($harmony, $user): string {
            ShareVideo::query()->delete();
            $harmony->forceFill(['title' => $title])->save();
            $user->forceFill(['name' => $name])->save();
            $this->postJson('/api/harmonies/'.$harmony->public_id.'/videos', ['startSeconds' => 0, 'endSeconds' => 3, 'look' => 'dark', 'words' => $words])->assertStatus(202);
            $file = (string) tempnam(sys_get_temp_dir(), 'video-letters');
            file_put_contents($file, (string) Storage::disk('private')->get((string) ShareVideo::query()->firstOrFail()->file_key));

            try {
                return Process::run(['ffmpeg', '-v', 'error', '-i', $file, '-map', '0:v', '-f', 'md5', '-'])->throw()->output();
            } finally {
                @unlink($file);
            }
        };

        // The song's Ukrainian words are left off, a Hebrew title is the song's name and a Hebrew name a singer: the very
        // same pictures as with those typed.
        $plain = $picture('Shchedryk', 'A Stackapella singer', false);
        $this->assertSame($plain, $picture('שיר לסבתא', 'נועה', true));
        $this->assertNotSame($plain, $picture('For Grandma', 'Ana', true));
    }

    public function test_the_same_choices_again_answer_the_same_video_without_counting_and_the_limit_refuses_more(): void
    {
        Queue::fake();
        $this->owner();
        $harmony = Harmony::factory()->create(['project_id' => null, 'user_id' => auth()->id(), 'frames' => 48000 * 30]);
        $choices = ['startSeconds' => 0, 'endSeconds' => 20, 'look' => 'dark', 'words' => true];

        $first = $this->postJson('/api/harmonies/'.$harmony->public_id.'/videos', $choices)->assertStatus(202);
        $again = $this->postJson('/api/harmonies/'.$harmony->public_id.'/videos', $choices);
        $this->assertMatchesContract($again, 'videos.create', 200);
        $again->assertJsonPath('data.id', $first->json('data.id'));
        Queue::assertPushed(RenderShareVideo::class, 1);

        // 3 an hour: this was one, two more, then refused.
        $this->postJson('/api/harmonies/'.$harmony->public_id.'/videos', [...$choices, 'look' => 'light'])->assertStatus(202);
        $this->postJson('/api/harmonies/'.$harmony->public_id.'/videos', [...$choices, 'words' => false])->assertStatus(202);
        $limited = $this->postJson('/api/harmonies/'.$harmony->public_id.'/videos', [...$choices, 'endSeconds' => 25]);
        $this->assertMatchesContract($limited, 'videos.create', 429);
    }

    public function test_a_video_needs_an_unlisted_ready_harmony_and_a_section_of_3_to_60_seconds_inside_it(): void
    {
        Queue::fake();
        $user = $this->owner();
        $private = Harmony::factory()->private()->create(['project_id' => null, 'user_id' => $user->id]);
        $uploading = Harmony::factory()->uploading()->create(['project_id' => null, 'user_id' => $user->id]);
        $hidden = Harmony::factory()->underReview()->create(['project_id' => null, 'user_id' => $user->id]);
        $live = Harmony::factory()->create(['project_id' => null, 'user_id' => $user->id]);
        $choices = ['startSeconds' => 0, 'endSeconds' => 10];

        $this->assertMatchesContract($this->postJson('/api/harmonies/'.$private->public_id.'/videos', $choices), 'videos.create', 409);
        $this->postJson('/api/harmonies/'.$private->public_id.'/videos', $choices)->assertJsonPath('code', 'harmony_private');
        $this->postJson('/api/harmonies/'.$uploading->public_id.'/videos', $choices)->assertJsonPath('code', 'harmony_not_ready');
        $this->postJson('/api/harmonies/'.$hidden->public_id.'/videos', $choices)->assertJsonPath('code', 'harmony_unavailable');
        $this->assertMatchesContract($this->postJson('/api/harmonies/'.Harmony::factory()->create()->public_id.'/videos', $choices), 'videos.create', 404);

        // The factory's harmony is 30 seconds long.
        $short = $this->postJson('/api/harmonies/'.$live->public_id.'/videos', ['startSeconds' => 5, 'endSeconds' => 6]);
        $this->assertMatchesContract($short, 'videos.create', 422);
        $this->postJson('/api/harmonies/'.$live->public_id.'/videos', ['startSeconds' => 20, 'endSeconds' => 40])->assertJsonValidationErrors('endSeconds');
        $this->postJson('/api/harmonies/'.$live->public_id.'/videos', ['startSeconds' => 0, 'endSeconds' => 10, 'look' => 'neon'])->assertJsonValidationErrors('look');
        $this->assertSame(0, ShareVideo::query()->count());

        $this->assertMatchesContract($this->getJson('/api/videos/'.ShareVideo::factory()->create()->sqid()), 'videos.show', 404);
    }

    public function test_renders_wait_for_a_free_slot_and_while_videos_are_paused_then_time_out_after_the_hour(): void
    {
        $video = ShareVideo::factory()->create();
        $job = fn (): RenderShareVideo => (new RenderShareVideo($video->id))->withFakeQueueInteractions();

        // Both slots taken by renders elsewhere: it waits.
        $held = [Cache::lock('share-video-slot:0', 60), Cache::lock('share-video-slot:1', 60)];
        foreach ($held as $lock) {
            $lock->get();
        }
        $waiting = $job();
        app()->call([$waiting, 'handle']);
        $waiting->assertReleased(10);
        $this->assertSame(ShareVideo::QUEUED, $video->fresh()?->status);
        foreach ($held as $lock) {
            $lock->release();
        }

        app(Flags::class)->set('pause_videos', 'on', null, 'The queue is full');
        $paused = $job();
        app()->call([$paused, 'handle']);
        $paused->assertReleased(30);

        $this->travel(61)->minutes();
        app()->call([$job(), 'handle']);
        $this->assertSame(['failed', 'timed_out'], [$video->fresh()?->status, $video->fresh()?->failure]);
    }

    public function test_a_render_past_its_time_is_tried_once_more_then_fails_calmly(): void
    {
        Storage::fake('private');
        $video = ShareVideo::factory()->create();
        Storage::disk('private')->put((string) $video->harmony->audio_key, Wav::stereo(1.0));
        // ffmpeg past its time, twice: the render's encode times out (the renderer is final, so its process is faked).
        $encodes = 0;
        Process::fake(function (PendingProcess $process) use (&$encodes): ProcessResultContract {
            if (is_array($process->command) && in_array('-filter_complex', $process->command, true)) {
                $encodes++;

                throw new ProcessTimedOutException(
                    new \Symfony\Component\Process\Exception\ProcessTimedOutException(new \Symfony\Component\Process\Process(['ffmpeg']), \Symfony\Component\Process\Exception\ProcessTimedOutException::TYPE_GENERAL),
                    new ProcessResult(new \Symfony\Component\Process\Process(['ffmpeg'])),
                );
            }

            return Process::result();
        });
        $job = fn (): RenderShareVideo => (new RenderShareVideo($video->id))->withFakeQueueInteractions();

        // The first time: queued again, tried after a pause.
        $first = $job();
        app()->call([$first, 'handle']);
        $first->assertReleased(15);
        $this->assertSame([ShareVideo::QUEUED, null], [$video->fresh()?->status, $video->fresh()?->failure]);

        // The second: it fails, as a render that can't be made.
        app()->call([$job(), 'handle']);
        $this->assertSame([ShareVideo::FAILED, 'render_error'], [$video->fresh()?->status, $video->fresh()?->failure]);
        $this->assertSame(2, $encodes);
    }

    public function test_asking_again_after_a_video_expires_makes_a_new_one_and_a_hidden_harmonys_never_renders(): void
    {
        Queue::fake();
        $user = $this->owner();
        $harmony = Harmony::factory()->create(['project_id' => null, 'user_id' => $user->id]);
        $old = ShareVideo::factory()->ready()->create(['harmony_id' => $harmony->id, 'start_ms' => 0, 'end_ms' => 10000, 'expires_at' => now()->subMinute()]);

        $again = $this->postJson('/api/harmonies/'.$harmony->public_id.'/videos', ['startSeconds' => 0, 'endSeconds' => 10, 'look' => 'dark', 'words' => true])->assertStatus(202);
        $this->assertNotSame($old->sqid(), $again->json('data.id'));

        $queued = ShareVideo::query()->latest('id')->firstOrFail();
        $harmony->forceFill(['visibility' => Harmony::PRIVATE])->save();
        app()->call([new RenderShareVideo($queued->id), 'handle']);
        $this->assertSame(['failed', 'render_error'], [$queued->fresh()?->status, $queued->fresh()?->failure]);
    }

    public function test_an_expired_video_is_shown_as_expired_and_the_hourly_prune_deletes_its_file(): void
    {
        $user = $this->owner();
        $harmony = Harmony::factory()->create(['project_id' => null, 'user_id' => $user->id]);
        $video = ShareVideo::factory()->ready()->create(['harmony_id' => $harmony->id, 'expires_at' => now()->subMinute()]);
        Storage::disk('private')->put((string) $video->file_key, 'mp4');
        $stale = Harmony::factory()->uploading()->create(['project_id' => null, 'user_id' => $user->id, 'created_at' => now()->subDays(2)]);
        Storage::disk('private')->put($stale->upload_key, 'wav');

        $this->getJson('/api/videos/'.$video->sqid())->assertJsonPath('data.status', 'expired')->assertJsonPath('data.url', null);

        $this->artisan('app:sharing:prune')->assertSuccessful();

        Storage::disk('private')->assertMissing((string) $video->file_key);
        Storage::disk('private')->assertMissing($stale->upload_key);
        $this->assertSame(ShareVideo::EXPIRED, $video->fresh()?->status);
        $this->assertNull($stale->fresh());
    }
}
