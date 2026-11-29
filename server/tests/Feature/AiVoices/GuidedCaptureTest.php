<?php

declare(strict_types=1);

namespace Tests\Feature\AiVoices;

use App\Enums\OwnChoirStatus;
use App\Http\Resources\Worker\ChoirJobResource;
use App\Models\OwnChoirConsent;
use App\Models\OwnChoirRequest;
use App\Models\User;
use App\Support\Flags;
use App\Support\OwnChoir\ClipTune;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\BetaFixtures;
use Tests\Support\Wav;
use Tests\TestCase;

/**
 * Guided voice capture (Hillel, 2026-11-28: "rework the voice capture"; the guided_capture switch): a clip of six held
 * notes, "ah" into "oo", labelled by the server for the worker, and Amazing Grace the recommended tune all year.
 */
final class GuidedCaptureTest extends TestCase
{
    use BetaFixtures;
    use RefreshDatabase;

    private const NOTES = [50, 52, 55, 57, 59, 62];

    private function singer(): User
    {
        $this->catalogue();
        $user = User::factory()->create();
        app(Flags::class)->set('own_choir', 'on', null, 'Testing');
        config(['own_choir.free_songs' => 5]);
        $this->actingAs($user);
        OwnChoirConsent::factory()->create(['user_id' => $user->id]);

        return $user;
    }

    /**
     * @param  array<string, mixed>  $with
     * @return array<string, mixed>
     */
    private function clip(string $wav, array $with = []): array
    {
        return [
            'templateId' => 'silent-night', 'clipTemplateId' => ClipTune::GUIDED, 'guided' => ['version' => 1, 'notes' => self::NOTES],
            'partKey' => 'alto', 'offsetFrames' => 0, 'sampleRate' => 48000, 'frames' => intdiv(strlen($wav) - 44, 2), 'bytes' => strlen($wav), 'sha256' => hash('sha256', $wav), ...$with,
        ];
    }

    public function test_the_held_notes_are_labelled_ah_then_oo_with_the_quiet_between(): void
    {
        $data = (array) ClipTune::guidedVersion(self::NOTES)->data;
        $notes = $data['parts'][0]['guide']['notes'];

        $this->assertSame([60, 0], [$data['tempo'], $data['pickupBeats']]);
        $this->assertCount(12, $notes);
        $this->assertSame(['beat' => 0.0, 'length' => 1.5, 'pitch' => 50, 'lyric' => 'ah', 'br' => true], $notes[0]);
        $this->assertSame(['beat' => 1.5, 'length' => 1.5, 'pitch' => 50, 'lyric' => 'oo'], $notes[1]);
        // The next note 0.6 s after the last "oo" ends; the last ends at 21 s.
        $this->assertSame(3.6, $notes[2]['beat']);
        $this->assertSame(21.0, $notes[11]['beat'] + $notes[11]['length']);
        $this->assertSame(21.0, ClipTune::guidedSeconds());
    }

    public function test_a_guided_clip_needs_its_switch_rising_notes_and_its_length(): void
    {
        $this->singer();
        $wav = Wav::tone(21.0);

        // Off: refused.
        $this->postJson('/api/own-choir/requests', $this->clip($wav))->assertStatus(422)->assertJsonValidationErrors('guided');

        app(Flags::class)->set('guided_capture', 'on', null, 'Testing');
        $this->getJson('/api/auth/config')->assertJsonPath('data.guidedCapture', true);
        $this->postJson('/api/own-choir/requests', $this->clip($wav, ['guided' => ['version' => 1, 'notes' => [50, 52, 52, 57, 59, 62]]]))->assertStatus(422)->assertJsonValidationErrors('guided.notes');
        $this->postJson('/api/own-choir/requests', $this->clip($wav, ['guided' => ['version' => 1, 'notes' => [50, 52, 55, 57]]]))->assertStatus(422)->assertJsonValidationErrors('guided.notes');
        $this->postJson('/api/own-choir/requests', $this->clip($wav, ['clipTranspose' => 2]))->assertStatus(422)->assertJsonValidationErrors('guided');
        $this->postJson('/api/own-choir/requests', $this->clip($wav, ['clipTemplateId' => 'amazing-grace']))->assertStatus(422)->assertJsonValidationErrors('clipTemplateId');
        $short = Wav::tone(12.0);
        $this->postJson('/api/own-choir/requests', $this->clip($short))->assertStatus(422)->assertJsonValidationErrors('frames');
        // The tune without its notes.
        $this->postJson('/api/own-choir/requests', array_diff_key($this->clip($wav), ['guided' => true]))->assertStatus(422)->assertJsonValidationErrors('guided');

        // Right: kept with the request, the free song the one asked for (a guided clip sings no song).
        $this->postJson('/api/own-choir/requests', $this->clip($wav))->assertCreated();
        $song = OwnChoirRequest::query()->sole();
        $this->assertSame(self::NOTES, $song->clip_guided);
        $this->assertNull($song->clip_template_version_id);

        // The worker gets the labels.
        $song->forceFill(['status' => OwnChoirStatus::Queued, 'clip_key' => 'choir/clips/x.wav'])->save();
        $clip = (new ChoirJobResource($song->fresh()))->resolve()['clip'];
        $this->assertSame([ClipTune::GUIDED, 1, 0], [$clip['template'], $clip['version'], $clip['transpose']]);
        $this->assertSame(array_merge(...array_map(static fn (int $p): array => [$p, $p], self::NOTES)), array_column((array) $clip['data']->parts[0]['guide']['notes'], 'pitch'));
    }

    public function test_amazing_grace_is_the_recommended_tune_all_year(): void
    {
        $this->singer();
        $this->travelTo(now()->setDate(2026, 12, 10));
        $songs = ClipTune::songs();

        $this->assertSame('amazing-grace', $songs[0]['templateId']);
        $this->assertTrue($songs[0]['recommended'] && $songs[0]['slow']);
        $this->assertSame(1, count(array_filter(array_column($songs, 'recommended'))));
        $this->assertSame('amazing-grace', ClipTune::default());
    }
}
