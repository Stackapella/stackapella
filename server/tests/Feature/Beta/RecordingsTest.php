<?php

declare(strict_types=1);

namespace Tests\Feature\Beta;

use App\Actions\Courses\CourseClips;
use App\Enums\SubmissionStatus;
use App\Models\BetaAssignment;
use App\Models\BetaSinger;
use App\Models\BetaSubmission;
use App\Models\CourseClip;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Admin's Recordings (Hillel, 2026-12-07): each course clip's one state, who has it and since when, the take to review, the
 * lessons that play it and what a learner gets meanwhile.
 */
final class RecordingsTest extends TestCase
{
    use RefreshDatabase;

    /** @return array<string, mixed> */
    private function clip(string $slot): array
    {
        $list = $this->getJson('/api/admin/beta/clips');
        $this->assertMatchesContract($list, 'admin.beta.clips.list', 200);

        return collect((array) $list->json('data'))->firstWhere('id', $slot);
    }

    private function asked(CourseClip $clip, ?SubmissionStatus $sent = null, ?BetaSinger $singer = null): BetaAssignment
    {
        $singer ??= BetaSinger::factory()->accepted()->consented()->create(['name' => 'Ana Ruiz']);
        $assignment = BetaAssignment::factory()->create(['beta_singer_id' => $singer->id, 'template_id' => null, 'part_key' => null, 'course_clip_id' => $clip->id]);
        $assignment->forceFill(['asked_at' => '2026-12-01 10:00:00'])->save();

        if ($sent !== null) {
            BetaSubmission::factory()->create(['beta_assignment_id' => $assignment->id, 'template_version_id' => null, 'part_key' => null, 'status' => $sent]);
        }

        return $assignment;
    }

    public function test_each_clip_has_one_plain_state(): void
    {
        $this->actingAsAdmin();
        $clip = CourseClip::factory()->create(['slot' => 'vibrato.natural']);
        $this->assertSame(['needs', [], null], [$this->clip('vibrato.natural')['state'], $this->clip('vibrato.natural')['asked'], $this->clip('vibrato.natural')['reviewId']]);

        // Asked: who, and since when. Not someone who no longer sings with us.
        $asked = $this->asked($clip);
        $row = $this->clip('vibrato.natural');
        $this->assertSame(['asked', [['singerId' => $asked->singer->sqid(), 'name' => 'Ana Ruiz', 'at' => '2026-12-01T10:00:00Z']]], [$row['state'], $row['asked']]);
        $asked->singer->forceFill(['revoked_at' => now()])->save();
        $this->assertSame('needs', $this->clip('vibrato.natural')['state']);
        $asked->singer->forceFill(['revoked_at' => null])->save();

        // A take to review, whichever it is; asked for another; or refused, so it needs someone again.
        foreach ([[SubmissionStatus::Processing, 'review'], [SubmissionStatus::Submitted, 'review'], [SubmissionStatus::InReview, 'review'], [SubmissionStatus::Retake, 'asked'], [SubmissionStatus::Failed, 'asked'], [SubmissionStatus::Rejected, 'needs']] as [$status, $state]) {
            BetaSubmission::query()->delete();
            $take = BetaSubmission::factory()->create(['beta_assignment_id' => $asked->id, 'template_version_id' => null, 'part_key' => null, 'status' => $status]);
            $row = $this->clip('vibrato.natural');
            $this->assertSame([$state, $state === 'review' ? $take->sqid() : null], [$row['state'], $row['reviewId']], $status->value);
        }

        // Live, and who sings it; asked of someone else meanwhile, it's still live; their take comes to review over it.
        $take->forceFill(['status' => SubmissionStatus::Accepted])->save();
        $clip->forceFill(['beta_submission_id' => $take->id, 'media_key' => 'clips/a.m4a', 'sample_rate' => 48000, 'frames' => 96000, 'published_at' => now()])->save();
        $row = $this->clip('vibrato.natural');
        $this->assertSame(['live', 'Ana Ruiz'], [$row['state'], $row['published']['singer']]);
        // Learners' list says whether we asked for it: anyone Hillel asks, a volunteer too, but not what a volunteer took.
        $said = fn (): mixed => $this->getJson('/api/courses/vibrato/clips')->json('data.0.asked');
        $this->assertTrue($said());
        $asked->singer->forceFill(['volunteer' => true])->save();
        $this->assertTrue($said());
        $asked->forceFill(['asked_at' => null])->save();
        $this->assertFalse($said());
        $asked->singer->forceFill(['volunteer' => false])->save();
        $other = BetaSinger::factory()->accepted()->consented()->create(['name' => 'Kim Lee']);
        $this->asked($clip, null, $other);
        $this->assertSame('live', $this->clip('vibrato.natural')['state']);
        $this->asked($clip, SubmissionStatus::Submitted, BetaSinger::factory()->accepted()->consented()->create());
        $row = $this->clip('vibrato.natural');
        $this->assertSame(['review', 'Ana Ruiz'], [$row['state'], $row['published']['singer']]);
    }

    public function test_it_says_the_lessons_that_play_it_and_what_a_learner_gets_meanwhile(): void
    {
        $path = storage_path('framework/testing/recordings-'.getmypid().'.json');
        $slot = static fn (string $id, array $with): array => ['id' => $id, 'course' => explode('.', $id)[0], 'sing' => ['en' => 'An easy "oo"'], 'seconds' => 4, ...$with];
        $guide = ['guide' => ['notes' => [['beat' => 0, 'length' => 3, 'step' => 0]], 'tempo' => 60]];
        file_put_contents($path, (string) json_encode(['clips' => [
            $slot('stackapella-course.hello', ['used' => ['1-comfortable']]),
            $slot('vibrato.natural', ['used' => ['vib-1-hear', 'vib-2-echo'], 'fallback' => $guide]),
            $slot('vibrato.spare', ['used' => []]),
        ]]));
        config(['templates.clips' => $path]);
        $this->assertSame([], app(CourseClips::class)->sync());
        $this->actingAsAdmin();

        $hello = $this->clip('stackapella-course.hello');
        $this->assertSame(['Learn to sing harmony', [['id' => '1-comfortable', 'title' => 'Your comfortable note']], null], [$hello['courseTitle'], $hello['lessons'], $hello['fallback']]);
        $natural = $this->clip('vibrato.natural');
        $this->assertSame(['vib-1-hear', 'vib-2-echo'], array_column($natural['lessons'], 'id'));
        $this->assertNotSame('vib-1-hear', $natural['lessons'][0]['title'], 'A lesson by its name.');
        $this->assertEquals($guide, $natural['fallback']);
        $this->assertSame([], $this->clip('vibrato.spare')['lessons'], 'Nothing plays it.');
    }
}
