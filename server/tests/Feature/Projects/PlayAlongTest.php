<?php

declare(strict_types=1);

namespace Tests\Feature\Projects;

use App\Models\Score;
use App\Models\Take;
use App\Models\User;
use App\Support\Flags;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Support\CloudSave;
use Tests\Support\Wav;
use Tests\TestCase;

/**
 * Play along's server side (docs/play-along-plan.md, item 1, Hillel's yes of 2026-12-01): a take marked played (no
 * stars, so no scores kept), the account's I play, the play_along switch (staff first), and its counts and sources.
 */
final class PlayAlongTest extends TestCase
{
    use CloudSave;
    use RefreshDatabase;

    public function test_a_take_recorded_while_playing_is_marked_for_good_and_keeps_no_scores(): void
    {
        $this->owner();
        [, $part] = $this->projectWithPart();
        $played = (string) Str::uuid();

        $created = $this->startTake($played, $part, Wav::tone(0.5), ['played' => true]);
        $this->assertMatchesContract($created, 'takes.create', 201);
        $created->assertJsonPath('data.played', true);
        $this->assertTrue(Take::query()->where('uuid', $played)->value('played'));
        $this->assertFalse(Score::query()->where('take_uuid', $played)->exists());

        // A sung take, as ever: not played, its scores kept.
        $sung = (string) Str::uuid();
        $this->startTake($sung, $part, Wav::tone(0.5))->assertCreated()->assertJsonPath('data.played', false);
        $this->assertTrue(Score::query()->where('take_uuid', $sung)->exists());
        $this->startTake((string) Str::uuid(), $part, Wav::tone(0.5), ['played' => 'strummed'])->assertJsonValidationErrors('played');
    }

    public function test_the_accounts_i_play_is_an_instrument_and_left_handed_or_just_singing(): void
    {
        $this->owner();
        $this->assertMatchesContract($this->getJson('/api/account'), 'account.show', 200);
        $this->getJson('/api/account')->assertJsonPath('data.play', null);

        $set = $this->patchJson('/api/account', ['play' => ['instrument' => 'ukulele', 'leftHanded' => true]]);
        $this->assertMatchesContract($set, 'account.update', 200);
        $set->assertJsonPath('data.play', ['instrument' => 'ukulele', 'leftHanded' => true]);
        $this->patchJson('/api/account', ['play' => ['instrument' => 'guitar']])->assertJsonPath('data.play', ['instrument' => 'guitar', 'leftHanded' => false]);
        $this->patchJson('/api/account', ['play' => ['instrument' => 'banjo']])->assertJsonValidationErrors('play.instrument');
        $this->patchJson('/api/account', ['play' => null])->assertJsonPath('data.play', null);
    }

    public function test_the_switch_is_off_for_everyone_but_staff_until_it_goes_on(): void
    {
        $this->getJson('/api/auth/config')->assertJsonPath('data.playAlong', false);
        $this->actingAs(User::factory()->create(['is_editor' => true])->fresh() ?? throw new \LogicException);
        $this->getJson('/api/auth/config')->assertJsonPath('data.playAlong', true);

        app(Flags::class)->set('play_along', 'on', null, 'test');
        $this->actingAs(User::factory()->create()->fresh() ?? throw new \LogicException);
        $this->getJson('/api/auth/config')->assertJsonPath('data.playAlong', true);
    }

    public function test_its_counts_and_ways_in_are_kept(): void
    {
        config(['counts.enabled' => true]);
        $this->postJson('/api/counts', ['events' => [['kind' => 'pa_on:ukulele'], ['kind' => 'pa_song'], ['kind' => 'pa_take'], ['kind' => 'pa_on:banjo'], ['kind' => 'f_arrive']], 'signedIn' => false, 'source' => 'uke-tuner'])->assertNoContent();

        $this->assertEqualsCanonicalizing(['pa_on:ukulele', 'pa_song', 'pa_take', 'f_arrive'], DB::table('usage_counts')->pluck('kind')->all());
        $this->assertSame('uke-tuner', DB::table('usage_counts')->where('kind', 'f_arrive')->value('source'));
    }
}
