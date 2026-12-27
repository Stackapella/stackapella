<?php

declare(strict_types=1);

namespace Tests\Feature\AiVoices;

use App\Actions\OwnChoir\OwnChoirRequests;
use App\Enums\OwnChoirStatus;
use App\Models\OwnChoirConsent;
use App\Models\OwnChoirFreeSong;
use App\Models\OwnChoirRequest;
use App\Models\OwnChoirVoice;
use App\Models\TemplateVersion;
use App\Models\User;
use App\Support\Flags;
use App\Support\OwnChoir\OwnChoir;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * What a song counts against its singer's limits, and that deleting it changes nothing of that: a failed song that was given back stays given back, and one
 * that was made, was being made or failed through them still counts.
 */
final class GivenBackTest extends TestCase
{
    use RefreshDatabase;

    private const MINUTES = 6.0;

    /** The limits a song can count against: the free song, the songs of Plus not paid for, paid Plus's minutes, the day's. */
    private const LIMITS = ['free', 'comped', 'paid', 'day'];

    /**
     * How a song can end (or stand), and the limits it counts against.
     *
     * @return array<string, array{0: array<string, mixed>, 1: list<string>}>
     */
    private static function songs(): array
    {
        $failed = static fn (string $why, float $gpu, array $more = []): array => ['status' => OwnChoirStatus::Failed, 'failure' => $why, 'gpu_seconds' => $gpu, ...$more];

        return [
            'an unusable clip, after GPU work' => [$failed('clip_unusable', 30), self::LIMITS],
            'an unusable clip, before any' => [$failed('clip_unusable', 0), []],
            'its voice gone, after GPU work' => [$failed('reference_gone', 30), self::LIMITS],
            'its voice gone, before any' => [$failed('reference_gone', 0), []],
            'the renderer\'s failure' => [$failed('render_failed', 300), ['day']],
            'the renderer\'s failure, before any GPU work' => [$failed('render_failed', 0), []],
            'a gates failure' => [$failed('gates_failed', 200), ['day']],
            'a gates failure on their own song' => [$failed('gates_failed', 200, ['own' => true]), self::LIMITS],
            'a gates failure on their own song, before any GPU work' => [$failed('gates_failed', 0, ['own' => true]), []],
            'the renderer\'s failure on their own song' => [$failed('render_failed', 200, ['own' => true]), ['day']],
            'a clip that failed its check' => [$failed('bad_clip', 0, ['tries' => 0, 'first_claimed_at' => null]), []],
            'a clip that never came' => [$failed('expired', 0, ['tries' => 0, 'first_claimed_at' => null]), []],
            'ready' => [['status' => OwnChoirStatus::Ready, 'gpu_seconds' => 200], self::LIMITS],
            'rendering' => [['status' => OwnChoirStatus::Rendering, 'gpu_seconds' => 0], self::LIMITS],
            'waiting for another try' => [['status' => OwnChoirStatus::Queued, 'gpu_seconds' => 0], self::LIMITS],
        ];
    }

    /**
     * @return iterable<string, array{array<string, mixed>, bool, string, bool}>
     */
    public static function cases(): iterable
    {
        foreach (self::songs() as $name => [$song, $against]) {
            foreach ([false, true] as $deleted) {
                foreach (self::LIMITS as $limit) {
                    yield $name.($deleted ? ', deleted' : '').': '.$limit => [$song, $deleted, $limit, in_array($limit, $against, true)];
                }
            }
        }
    }

    /**
     * @param  array<string, mixed>  $with
     */
    #[DataProvider('cases')]
    public function test_a_song_counts_the_same_deleted_or_not(array $with, bool $deleted, string $limit, bool $counts): void
    {
        $user = $this->singer($limit);
        $song = $this->song($user, $with);

        if ($deleted) {
            $this->deleteJson("/api/own-choir/requests/{$song->sqid()}")->assertNoContent();
            $this->assertSame(OwnChoirStatus::Deleted, $song->refresh()->status);
        }

        $this->assertSame($this->left($limit, $counts), $this->quota($user, $limit));

        // What the app says of a failed song is what its allowance does.
        if (! $deleted && $limit !== 'day') {
            $this->assertSame($song->status === OwnChoirStatus::Failed ? $counts : null, OwnChoir::countedAgainst($song));
        }
    }

    /**
     * @return iterable<string, array{array<string, mixed>, bool}>
     */
    public static function freeSongs(): iterable
    {
        foreach (self::songs() as $name => [$song, $against]) {
            yield $name => [$song, in_array('free', $against, true)];
        }
    }

    /**
     * @param  array<string, mixed>  $with
     */
    #[DataProvider('freeSongs')]
    public function test_deleting_a_song_leaves_its_address_the_free_song_only_where_it_was_given_back(array $with, bool $counts): void
    {
        $song = $this->song($this->singer('free'), $with);
        (new OwnChoirFreeSong(['key_hash' => str_repeat('a', 64)]))->forceFill(['own_choir_request_id' => $song->id])->save();

        $this->deleteJson("/api/own-choir/requests/{$song->sqid()}")->assertNoContent();

        $this->assertSame($counts ? 1 : 0, OwnChoirFreeSong::query()->count());
    }

    /**
     * @return iterable<string, array{array<string, mixed>, string, bool}>
     */
    public static function friendsParts(): iterable
    {
        foreach (self::songs() as $name => [$song, $against]) {
            foreach (['comped', 'paid', 'day'] as $limit) {
                yield $name.': '.$limit => [$song, $limit, in_array($limit, $against, true)];
            }
        }
    }

    /**
     * @param  array<string, mixed>  $with
     */
    #[DataProvider('friendsParts')]
    public function test_a_friends_parts_count_the_same_for_the_songs_owner_once_deleted(array $with, string $limit, bool $counts): void
    {
        $owner = $this->singer($limit);
        // The song itself is from long before any window.
        $theirs = $this->song($owner, ['first_claimed_at' => now()->subYear(), 'created_at' => now()->subYear()]);
        $job = $this->song(User::factory()->create(), ['parent_request_id' => $theirs->id, 'bill_to_user_id' => $owner->id, ...$with]);

        foreach (['before', 'deleted'] as $when) {
            if ($when === 'deleted') {
                OwnChoirRequests::purgeJob($job);
            }

            $this->assertSame($this->left($limit, $counts), $this->quota($owner, $limit), $when);
        }
    }

    public function test_a_song_deleted_before_the_renderer_took_it_still_gives_everything_back(): void
    {
        foreach (self::LIMITS as $limit) {
            $user = $this->singer($limit);
            $song = $this->song($user, ['status' => OwnChoirStatus::Queued, 'tries' => 0, 'first_claimed_at' => null]);
            $this->assertSame($this->left($limit, true), $this->quota($user, $limit), $limit);

            $this->deleteJson("/api/own-choir/requests/{$song->sqid()}")->assertNoContent();

            $this->assertSame($this->left($limit, false), $this->quota($user, $limit), $limit);
        }
    }

    protected function setUp(): void
    {
        parent::setUp();
        app(Flags::class)->set('own_choir', 'on', null, 'Testing');
        config(['services.turnstile.site_key' => '', 'own_choir.free_songs' => 1, 'own_choir.comped_songs' => 3, 'own_choir.plus_minutes' => 60, 'own_choir.daily' => 5]);
    }

    /** A singer on the plan whose limit this is (the day's is everyone's: a free singer). */
    private function singer(string $limit): User
    {
        $user = User::factory()->create(match ($limit) {
            'comped' => ['school_plus_until' => now()->addDays(20)],
            'paid' => ['store_plus_until' => now()->addDays(10)],
            default => [],
        })->fresh() ?? throw new \LogicException;
        $this->assertSame(in_array($limit, ['comped', 'paid'], true) ? $limit : 'free', OwnChoir::tier($user));
        OwnChoirConsent::factory()->create(['user_id' => $user->id]);
        OwnChoirVoice::factory()->create(['user_id' => $user->id]);
        $this->actingAs($user);

        return $user;
    }

    /**
     * @param  array<string, mixed>  $with
     */
    private function song(User $user, array $with): OwnChoirRequest
    {
        return OwnChoirRequest::factory()->create([
            'user_id' => $user->id,
            'template_version_id' => TemplateVersion::factory(),
            'status' => OwnChoirStatus::Ready,
            'tries' => 1,
            'first_claimed_at' => now(),
            'part_minutes' => self::MINUTES,
            ...$with,
        ]);
    }

    private function quota(User $user, string $limit): int|float|null
    {
        return OwnChoir::quota($user)[match ($limit) {
            'free' => 'freeLeft', 'comped' => 'monthLeft', 'paid' => 'minutesLeft', default => 'todayLeft',
        }];
    }

    private function left(string $limit, bool $counts): int|float
    {
        return match ($limit) {
            'free' => $counts ? 0 : 1,
            'comped' => $counts ? 2 : 3,
            'paid' => $counts ? 60.0 - self::MINUTES : 60.0,
            default => $counts ? 4 : 5,
        };
    }
}
