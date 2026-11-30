<?php

declare(strict_types=1);

namespace Tests\Feature\AiVoices;

use App\Models\OwnChoirConsent;
use App\Models\OwnChoirPart;
use App\Models\OwnChoirRequest;
use App\Models\OwnChoirVoice;
use App\Models\User;
use App\Support\Flags;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Tests\Support\BetaFixtures;
use Tests\Support\Wav;
use Tests\TestCase;

/**
 * A saved voice's score (2026-11-29, with ai-design and ai-modal): a re-recording whose voice ranks lower is held for
 * the singer's choice and never silently thrown away, and the song it came with is made from the better voice.
 */
final class VoiceScoreTest extends TestCase
{
    use BetaFixtures;
    use RefreshDatabase;

    private const TOKEN = 'test-worker-token-0123456789abcdef0123';

    protected function setUp(): void
    {
        parent::setUp();
        $this->catalogue();
        app(Flags::class)->set('own_choir', 'on', null, 'Testing');
        config(['services.ai_worker.choir_token' => self::TOKEN, 'own_choir.free_songs' => 5]);
        $this->actingAs(User::factory()->create());
        OwnChoirConsent::factory()->create(['user_id' => auth()->id()]);
    }

    public function test_a_weaker_re_recording_is_held_and_the_song_is_made_from_the_saved_voice_until_they_choose(): void
    {
        [$first] = $this->song(['fit' => 0.9, 'noiseBelowDb' => 30, 'seconds' => 18]);
        $this->assertSame('new', $first->json('data.voiceUsed'));

        [$weaker, $claim, $song] = $this->song(['fit' => 0.7, 'noiseBelowDb' => 40, 'seconds' => 20]);
        $this->assertMatchesContract($claim, 'worker.choir.claim', 200);
        $claim->assertJsonPath('data.reference.voiceScore', ['fit' => 0.9, 'noiseBelowDb' => 30.0, 'seconds' => 18.0]);
        $this->assertMatchesContract($weaker, 'worker.choir.references.complete', 200);
        $weaker->assertJsonPath('data.voiceUsed', 'saved');
        $this->assertSame(0.9, (float) OwnChoirVoice::query()->where('status', 'ready')->sole()->fit);

        $shown = $this->getJson('/api/own-choir');
        $this->assertMatchesContract($shown, 'ownChoir.show', 200);
        $this->assertNotNull($shown->json('data.voice.held.createdAt'));
        $this->assertSame('earlier', collect((array) $shown->json('data.requests'))->firstWhere('id', $song->sqid())['voiceKept'] ?? null);

        $this->assertMatchesContract($this->postJson('/api/own-choir/voice/use-new'), 'ownChoir.voice.useNew', 204);
        $this->assertSame([0.7], OwnChoirVoice::query()->pluck('fit')->map(fn (mixed $f): float => (float) $f)->all());
        $this->getJson('/api/own-choir')->assertJsonPath('data.voice.held', null);
        $this->assertMatchesContract($this->postJson('/api/own-choir/voice/use-new'), 'ownChoir.voice.useNew', 409);
    }

    public function test_a_better_or_unscored_take_replaces_the_saved_voice_and_deleting_takes_a_held_one_too(): void
    {
        $this->song(['fit' => 0.8, 'noiseBelowDb' => 30, 'seconds' => 18]);
        // Within 0.02 of fit and 2 dB: a tie, which goes to the new take.
        [$tie] = $this->song(['fit' => 0.79, 'noiseBelowDb' => 31, 'seconds' => 18]);
        $tie->assertJsonPath('data.voiceUsed', 'new');
        // A new take with no score can't be ranked: it wins.
        [$unscored] = $this->song(null);
        $unscored->assertJsonPath('data.voiceUsed', 'new');
        $this->assertSame(1, OwnChoirVoice::query()->count());

        // Against an unscored saved voice, a scored take wins too; then a weaker one is held, and deleting takes both.
        $this->song(['fit' => 0.9, 'noiseBelowDb' => 30, 'seconds' => 18])[0]->assertJsonPath('data.voiceUsed', 'new');
        $this->song(['fit' => 0.5, 'noiseBelowDb' => 30, 'seconds' => 18])[0]->assertJsonPath('data.voiceUsed', 'saved');
        $this->assertSame(2, OwnChoirVoice::query()->count());
        $this->deleteJson('/api/own-choir/voice')->assertNoContent();
        $this->assertSame(0, OwnChoirVoice::query()->count());
    }

    public function test_an_unusable_take_with_a_saved_voice_makes_the_song_from_it_and_says_why(): void
    {
        $this->song(['fit' => 0.9, 'noiseBelowDb' => 30, 'seconds' => 18]);
        $song = $this->sentUp();
        $claim = $this->worker('POST', '/api/worker/choir/claim')->assertOk();
        $token = (string) $claim->json('data.claim');
        $this->parts($song, $claim);

        $done = $this->worker('POST', "/api/worker/choir/jobs/{$song->sqid()}/finish", ['failed' => null, 'claim' => $token, 'clipUnusable' => ['detail' => 'quiet', 'detailNumbers' => [['name' => 'snrDb', 'value' => 6.5]]]]);
        $this->assertMatchesContract($done, 'worker.choir.jobs.finish', 200);
        $done->assertJsonPath('data.status', 'ready');
        $made = collect((array) $this->getJson('/api/own-choir')->json('data.requests'))->firstWhere('id', $song->sqid());
        $this->assertSame(['earlier', 'quiet'], [$made['voiceKept'] ?? null, $made['clipDetail'] ?? null]);
        $this->assertSame(1, OwnChoirVoice::query()->count());
    }

    public function test_an_unusable_take_can_be_kept_only_on_a_job_that_carried_a_saved_voice(): void
    {
        $song = $this->sentUp();
        $claim = $this->worker('POST', '/api/worker/choir/claim')->assertOk()->assertJsonPath('data.reference', null);
        $this->parts($song, $claim);

        $this->worker('POST', "/api/worker/choir/jobs/{$song->sqid()}/finish", ['failed' => null, 'claim' => (string) $claim->json('data.claim'), 'clipUnusable' => ['detail' => 'quiet']])->assertStatus(422);
        $this->worker('POST', "/api/worker/choir/jobs/{$song->sqid()}/finish", ['failed' => 'clip_unusable', 'claim' => (string) $claim->json('data.claim'), 'clipUnusable' => ['detail' => 'quiet']])->assertStatus(422);
    }

    /**
     * One song from a new take, through the worker: its reference (with this score) completed, every part sent, finished.
     *
     * @param  array{fit: float|int, noiseBelowDb: float|int, seconds: float|int}|null  $score
     * @return array{0: TestResponse, 1: TestResponse, 2: OwnChoirRequest}
     */
    private function song(?array $score): array
    {
        $song = $this->sentUp();
        $claim = $this->worker('POST', '/api/worker/choir/claim')->assertOk();
        $token = (string) $claim->json('data.claim');
        $reference = Wav::tone(2.0, 24000);
        $this->worker('POST', "/api/worker/choir/jobs/{$song->sqid()}/reference", ['claim' => $token, 'sampleRate' => 24000, 'frames' => intdiv(strlen($reference) - 44, 2), 'bytes' => strlen($reference),
            'sha256' => hash('sha256', $reference), 'meta' => ['x' => 1], ...($score === null ? [] : ['voiceScore' => $score])])->assertCreated();
        $voice = OwnChoirVoice::query()->latest('id')->firstOrFail();
        Storage::disk('private')->put($voice->upload_key, $reference);
        $complete = $this->worker('POST', "/api/worker/choir/references/{$voice->sqid()}/complete")->assertOk();
        $this->parts($song, $claim);
        $this->worker('POST', "/api/worker/choir/jobs/{$song->sqid()}/finish", ['failed' => null, 'claim' => $token])->assertOk()->assertJsonPath('data.status', 'ready');

        return [$complete, $claim, $song];
    }

    private function parts(OwnChoirRequest $song, TestResponse $claim): void
    {
        $part = Wav::tone(1.0);
        $frames = intdiv(strlen($part) - 44, 2);

        foreach ((array) $claim->json('data.parts') as $key) {
            $this->worker('POST', "/api/worker/choir/jobs/{$song->sqid()}/parts", ['claim' => (string) $claim->json('data.claim'), 'part' => $key, 'sampleRate' => 48000, 'frames' => $frames, 'bytes' => strlen($part), 'sha256' => hash('sha256', $part),
                'checks' => ['pitchMaxCents' => 20.0, 'pitchMedianCents' => 8.0, 'notesMeasured' => 40, 'notesTotal' => 40, 'notesOver15' => 1, 'notesOver30' => 0, 'dropouts' => 0, 'heldSeconds' => 1.0, 'durationSeconds' => $frames / 48000],
                'renderer' => ['model' => 'soulx-singer', 'codeRevision' => str_repeat('a', 40), 'weightsRevision' => str_repeat('b', 40), 'steps' => 32, 'control' => 'melody', 'pitchShift' => 0, 'reference' => 'own-clip']])->assertCreated();
            $row = OwnChoirPart::query()->where('own_choir_request_id', $song->id)->where('part_key', $key)->sole();
            Storage::disk('private')->put($row->upload_key, $part);
            $this->worker('POST', "/api/worker/choir/parts/{$row->sqid()}/complete")->assertOk();
        }
    }

    private function sentUp(): OwnChoirRequest
    {
        $wav = Wav::tone(6.0);
        $this->postJson('/api/own-choir/requests', ['templateId' => 'silent-night', 'clipTemplateId' => 'silent-night', 'partKey' => 'alto', 'offsetFrames' => 24000, 'sampleRate' => 48000,
            'frames' => intdiv(strlen($wav) - 44, 2), 'bytes' => strlen($wav), 'sha256' => hash('sha256', $wav)])->assertCreated();
        $song = OwnChoirRequest::query()->latest('id')->firstOrFail();
        Storage::disk('private')->put((string) $song->upload_key, $wav);
        $this->postJson("/api/own-choir/requests/{$song->sqid()}/complete")->assertOk();

        return $song->refresh();
    }

    /**
     * @param  array<string, mixed>  $body
     */
    private function worker(string $method, string $uri, array $body = []): TestResponse
    {
        return $this->json($method, $uri, $body, ['Authorization' => 'Bearer '.self::TOKEN]);
    }
}
