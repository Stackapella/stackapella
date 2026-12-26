<?php

declare(strict_types=1);

namespace Tests\Feature\Projects;

use App\Http\Middleware\EnsureSameAccount;
use App\Models\Part;
use App\Models\Project;
use App\Models\Score;
use App\Models\Take;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Log\Events\MessageLogged;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Str;
use Tests\Support\CloudSave;
use Tests\Support\Wav;
use Tests\TestCase;

/**
 * Two tabs, one session: the first still has Ann's songs in hand when Ben signs in in the second. What the first one
 * asks says it's Ann's (X-Account), so nothing of hers goes into his account and nothing of his comes back as hers.
 */
final class SameAccountTest extends TestCase
{
    use CloudSave;
    use RefreshDatabase;

    public function test_nothing_of_one_accounts_goes_into_or_comes_out_of_anothers(): void
    {
        $ann = $this->owner();
        [$hers, $herPart] = $this->projectWithPart();
        $ben = $this->owner();
        [$his, $hisPart] = $this->projectWithPart();
        $take = $this->recordTake($hisPart);
        $before = $this->counts();
        $this->withHeader(EnsureSameAccount::HEADER, $ann->sqid());
        $change = '?version=1&changeId='.Str::uuid();

        $answers = [
            'sync.pull' => $this->getJson('/api/sync'),
            'projects.show' => $this->getJson('/api/projects/'.$his),
            'projects.shared' => $this->getJson('/api/projects/shared'),
            'projects.save' => $this->saveProject((string) Str::uuid()),
            'projects.delete' => $this->deleteJson('/api/projects/'.$his.$change),
            'projects.restore' => $this->postJson('/api/projects/'.$his.'/restore'),
            'parts.save' => $this->savePart((string) Str::uuid(), $his),
            'parts.delete' => $this->deleteJson('/api/parts/'.$hisPart.$change),
            'parts.takes.list' => $this->getJson('/api/parts/'.$hisPart.'/takes'),
            'takes.create' => $this->startTake((string) Str::uuid(), $hisPart, Wav::tone(1.0)),
            'takes.complete' => $this->postJson('/api/takes/'.$take->uuid.'/complete'),
            'takes.show' => $this->getJson('/api/takes/'.$take->uuid),
            'takes.delete' => $this->deleteJson('/api/takes/'.$take->uuid.'?everywhere=1'),
            'scores.create' => $this->postJson('/api/scores', $this->score()),
            'account.update' => $this->patchJson('/api/account', ['name' => 'Ann']),
            'account.learning.show' => $this->getJson('/api/account/learning'),
            'account.learning.update' => $this->putJson('/api/account/learning', []),
            'account.delete' => $this->deleteJson('/api/account', ['password' => null]),
        ];
        foreach ($answers as $operation => $answer) {
            $this->assertMatchesContract($answer, $operation, 409);
            $answer->assertExactJson(['message' => 'Conflict.', 'code' => 'another_account']);
        }

        // Her own record's address too: never "not found", which the app would take for a song that's gone.
        $this->saveProject($hers, 1)->assertStatus(409)->assertJsonPath('code', 'another_account');
        $this->savePart($herPart, $hers, 1)->assertStatus(409)->assertJsonPath('code', 'another_account');
        $this->assertSame($before, $this->counts());
        $this->assertSame([$ben->name, null], [User::query()->findOrFail($ben->id)->name, User::query()->findOrFail($ben->id)->deleted_at ?? null]);
        $this->assertNull(Project::query()->where('uuid', $his)->value('binned_at'));
        $this->assertSame(1, Project::query()->where('user_id', $ben->id)->count());
    }

    public function test_the_signed_in_accounts_own_requests_and_ones_that_dont_say_go_on_as_before(): void
    {
        $ann = $this->owner();
        foreach ([[EnsureSameAccount::HEADER => $ann->sqid()], [], [EnsureSameAccount::HEADER => '']] as $headers) {
            $this->flushHeaders()->withHeaders($headers);
            [$project, $part] = $this->projectWithPart();
            $this->recordTake($part);
            $this->getJson('/api/sync')->assertOk()->assertJsonFragment(['id' => $project]);
            $this->postJson('/api/scores', $this->score())->assertCreated();
        }
    }

    public function test_a_sign_out_for_someone_else_is_refused_and_leaves_the_one_who_is_here_signed_in(): void
    {
        $ann = User::factory()->create();
        $ben = $this->owner();
        $remembered = $ben->getRememberToken();

        foreach (['/api/auth/sign-out', '/api/auth/sign-out-everywhere'] as $path) {
            $this->withHeader(EnsureSameAccount::HEADER, $ann->sqid())->postJson($path)->assertStatus(409)->assertJsonPath('code', 'another_account');
        }
        $this->assertAuthenticatedAs($ben);
        $this->assertSame($remembered, $ben->refresh()->getRememberToken());

        $this->withHeader(EnsureSameAccount::HEADER, $ben->sqid())->postJson('/api/auth/sign-out')->assertNoContent();
        $this->assertGuest();
    }

    public function test_signed_out_it_is_the_usual_answer(): void
    {
        $this->withHeader(EnsureSameAccount::HEADER, User::factory()->create()->sqid());

        $this->getJson('/api/sync')->assertUnauthorized()->assertJsonPath('code', 'unauthenticated');
        $this->getJson('/api/templates')->assertOk();
    }

    public function test_the_header_is_never_written_in_a_log(): void
    {
        $written = [];
        Event::listen(MessageLogged::class, function (MessageLogged $log) use (&$written): void {
            $written[] = $log->message.json_encode($log->context);
        });
        $ann = User::factory()->create();
        $this->owner();

        $this->withHeader(EnsureSameAccount::HEADER, $ann->sqid())->getJson('/api/sync')->assertStatus(409);

        $this->assertStringNotContainsString($ann->sqid(), implode("\n", $written));
    }

    /** @return array<string, mixed> */
    private function score(): array
    {
        return ['id' => (string) Str::uuid(), 'lesson' => '1-match.2', 'templateId' => null, 'templateVersion' => null, 'partKey' => null, 'recordedAt' => '2026-10-20T09:00:00Z', 'summary' => ['pitchPercent' => 80]];
    }

    /** @return list<int> */
    private function counts(): array
    {
        return [Project::query()->count(), Part::query()->count(), Take::query()->count(), Score::query()->count()];
    }
}
