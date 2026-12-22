<?php

declare(strict_types=1);

namespace Tests\Feature\Beta;

use App\Enums\SubmissionStatus;
use App\Models\BetaAssignment;
use App\Models\BetaSinger;
use App\Models\BetaSubmission;
use App\Models\Template;
use App\Models\TemplateVersion;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\Support\BetaFixtures;
use Tests\TestCase;

/**
 * Two hired singers on one song (Hillel, 2026-12-22): the tenor hears the alto another singer was asked for, in the same
 * song, version and key, once it's accepted; and nobody else does.
 */
final class DuetTest extends TestCase
{
    use BetaFixtures;
    use RefreshDatabase;

    private Template $song;

    private BetaSinger $tenor;

    private BetaSinger $alto;

    private BetaSubmission $take;

    protected function setUp(): void
    {
        parent::setUp();
        $this->song = $this->catalogue();
        $this->tenor = $this->hired();
        $this->alto = $this->hired();
        $this->asked($this->tenor, 'tenor');
        $this->take = $this->sent($this->asked($this->alto, 'alto'));
    }

    private function hired(): BetaSinger
    {
        return BetaSinger::factory()->accepted()->consented()->create(['name' => 'Ada Example', 'email' => 'ada@example.com']);
    }

    private function asked(BetaSinger $singer, string $part, int $transpose = -3): BetaAssignment
    {
        $assignment = BetaAssignment::factory()->create(['beta_singer_id' => $singer->id, 'template_id' => $this->song->id, 'part_key' => $part, 'transpose' => $transpose]);
        $assignment->forceFill(['asked_at' => now()])->save();

        return $assignment;
    }

    private function sent(BetaAssignment $assignment, SubmissionStatus $status = SubmissionStatus::Accepted, ?string $reviewed = '2026-12-22 12:00:00', int $rate = 48000): BetaSubmission
    {
        $key = 'beta/masters/'.uniqid('take', true).'.wav';
        Storage::disk('private')->put($key, 'a take');

        return BetaSubmission::factory()->create([
            'beta_assignment_id' => $assignment->id, 'template_version_id' => $this->song->current_version_id, 'part_key' => $assignment->part_key,
            'music_key' => $assignment->sungKey('G'), 'status' => $status, 'master_key' => $key, 'sample_rate' => $rate, 'frames' => $rate, 'reviewed_at' => $reviewed,
        ]);
    }

    /**
     * What a singer hears with a part of theirs: the masters, by part.
     *
     * @return array<string, string>
     */
    private function heard(BetaSinger $singer, string $part = 'tenor', int $transpose = -3): array
    {
        $list = $this->asSinger($singer)->getJson('/api/beta/parts');
        $this->assertMatchesContract($list, 'beta.parts.list', 200);
        $mine = (array) collect((array) $list->json('data'))->where('partKey', $part)->firstWhere('transpose', $transpose);
        $heard = [];

        foreach ((array) ($mine['others'] ?? []) as $other) {
            $path = (string) parse_url((string) data_get($other, 'url'), PHP_URL_PATH);
            $heard[(string) data_get($other, 'partKey')] = 'beta/masters/'.basename($path);
        }

        return $heard;
    }

    public function test_an_accepted_take_is_heard_by_the_other_singer_with_no_name(): void
    {
        $this->assertSame(['alto' => $this->take->master_key], $this->heard($this->tenor));

        $answer = (string) $this->asSinger($this->tenor)->getJson('/api/beta/parts')->getContent();
        $this->assertStringNotContainsString('Ada', $answer);
        $this->assertStringNotContainsString('ada@example.com', $answer);

        // Both ways once the tenor's is accepted too, whatever rate it was recorded at; never the singer's own back to them.
        $tenors = $this->sent($this->tenor->assignments()->firstOrFail(), rate: 44100);
        $this->assertSame(['tenor' => $tenors->master_key], $this->heard($this->alto, 'alto'));
        $this->assertSame(['alto' => $this->take->master_key], $this->heard($this->tenor));
    }

    public function test_only_an_accepted_take_is_heard(): void
    {
        foreach (SubmissionStatus::cases() as $status) {
            $this->take->forceFill(['status' => $status])->save();
            $this->assertSame($status === SubmissionStatus::Accepted ? ['alto' => $this->take->master_key] : [], $this->heard($this->tenor), $status->value);
        }
    }

    public function test_a_newer_take_is_heard_once_it_is_accepted_and_the_accepted_one_until_then(): void
    {
        $again = $this->sent($this->take->assignment, SubmissionStatus::Submitted, null);
        $this->assertSame(['alto' => $this->take->master_key], $this->heard($this->tenor), 'the new one waits for a decision');

        $again->forceFill(['status' => SubmissionStatus::Retake, 'reviewed_at' => '2026-12-22 13:00:00'])->save();
        $this->assertSame(['alto' => $this->take->master_key], $this->heard($this->tenor), 'another take was asked for');

        $again->forceFill(['status' => SubmissionStatus::Accepted, 'reviewed_at' => '2026-12-22 14:00:00'])->save();
        $this->assertSame(['alto' => $again->master_key], $this->heard($this->tenor));
    }

    public function test_two_singers_with_one_part_are_heard_as_the_one_accepted_last(): void
    {
        $second = $this->sent($this->asked($this->hired(), 'alto'), reviewed: '2026-12-22 11:00:00');
        $this->assertSame(['alto' => $this->take->master_key], $this->heard($this->tenor));

        $second->forceFill(['reviewed_at' => '2026-12-22 15:00:00'])->save();
        $this->assertSame(['alto' => $second->master_key], $this->heard($this->tenor));

        // Someone asked for that same part hears the others, never another singer's take of their own part.
        $third = $this->hired();
        $this->asked($third, 'alto');
        $this->assertSame([], $this->heard($third, 'alto'));
    }

    public function test_only_the_same_song_version_and_key(): void
    {
        $this->asked($this->tenor, 'tenor', -2);
        $this->assertSame([], $this->heard($this->tenor, 'tenor', -2), 'another key');

        // In the song's own key an accepted take is a real voice already, or was taken down.
        $this->asked($this->tenor, 'tenor', 0);
        $this->sent($this->asked($this->alto, 'alto', 0));
        $this->assertSame([], $this->heard($this->tenor, 'tenor', 0));

        $older = TemplateVersion::factory()->create(['template_id' => $this->song->id, 'version' => 900]);
        $this->take->forceFill(['template_version_id' => $older->id])->save();
        $this->assertSame([], $this->heard($this->tenor), 'another version of the notes');
    }

    public function test_never_to_or_from_a_volunteer(): void
    {
        $this->alto->forceFill(['volunteer' => true])->save();
        $this->assertSame([], $this->heard($this->tenor), 'a volunteer, even one asked for it, is not handed on');
        $this->alto->forceFill(['volunteer' => false])->save();

        $this->take->assignment->forceFill(['chosen_at' => now()])->save();
        $this->assertSame([], $this->heard($this->tenor), 'nor what a hired singer chose to give');
        $this->take->assignment->forceFill(['chosen_at' => null])->save();
        $this->assertSame(['alto' => $this->take->master_key], $this->heard($this->tenor));

        $this->tenor->assignments()->update(['chosen_at' => now()]);
        $this->assertSame([], $this->heard($this->tenor), 'nor to someone singing what they chose themselves');
        $this->tenor->assignments()->update(['chosen_at' => null]);

        $this->tenor->forceFill(['volunteer' => true, 'asked_consent_version' => config('beta.agreement_version'), 'asked_consented_at' => now()])->save();
        $this->assertSame([], $this->heard($this->tenor), 'nor to a volunteer');
    }

    public function test_never_from_or_to_a_singer_who_has_ended(): void
    {
        foreach (['revoked_at', 'forgotten_at'] as $ended) {
            $this->alto->forceFill([$ended => now()])->save();
            $this->assertSame([], $this->heard($this->tenor), $ended);
            $this->alto->forceFill([$ended => null])->save();
        }

        $this->tenor->forceFill(['revoked_at' => now()])->save();
        $this->asSinger($this->tenor)->getJson('/api/beta/parts')->assertForbidden();
    }

    public function test_someone_who_has_not_agreed_yet_or_was_not_asked_for_the_song_hears_nothing(): void
    {
        $this->tenor->forceFill(['consent_version' => 1])->save();
        $this->assertSame([], $this->heard($this->tenor));

        $elsewhere = $this->hired();
        $this->assertStringNotContainsString($this->take->master_key, (string) $this->asSinger($elsewhere)->getJson('/api/beta/parts')->assertOk()->getContent());
    }
}
