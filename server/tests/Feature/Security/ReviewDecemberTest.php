<?php

declare(strict_types=1);

namespace Tests\Feature\Security;

use App\Models\User;
use App\Support\Templates\TemplateRules;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * The fixes from the security review of 2026-12-11's landings: a song file's time signature changes and bar-number marks
 * capped (their checks are quadratic), "Email me" on its own limiter, an empty concert refused, progress nested too deep
 * refused, and the launch guards' --day checked. (The concert email's one-line subject: OutreachConcertTest.)
 */
final class ReviewDecemberTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_song_with_thousands_of_meter_changes_or_bar_marks_is_refused_at_once(): void
    {
        $meters = array_map(static fn (int $i): array => ['beat' => $i * 4.0, 'timeSignature' => $i % 2 === 1 ? '3/4' : '4/4'], range(1, 3000));
        $marks = array_map(static fn (int $i): array => ['beat' => $i * 4.0, 'bar' => $i + 1], range(0, 2999));
        $start = microtime(true);
        $this->assertSame(['meters: at most 200 changes'], TemplateRules::meterProblems(['timeSignature' => '4/4', 'pickupBeats' => 0, 'meters' => $meters]));
        $this->assertSame(['barNumbers: at most 200 marks'], TemplateRules::barNumberProblems(['timeSignature' => '4/4', 'pickupBeats' => 0, 'barNumbers' => $marks]));
        $this->assertSame([], TemplateRules::barNumberProblems(['timeSignature' => '4/4', 'pickupBeats' => 0, 'meters' => $meters, 'barNumbers' => array_slice($marks, 0, 10)]));
        $this->assertLessThan(0.5, microtime(true) - $start);
        $this->assertNotContains('meters: at most 200 changes', TemplateRules::meterProblems(['timeSignature' => '4/4', 'pickupBeats' => 0, 'meters' => array_slice($meters, 0, 200)]));
    }

    public function test_email_me_has_its_own_limit_and_says_so(): void
    {
        $this->actingAs(User::factory()->create(['email_verified_at' => now()]));
        for ($i = 0; $i < 30; $i++) {
            $this->postJson('/api/account/part-email', ['song' => 'first', 'sung' => 1])->assertOk();
        }
        $this->postJson('/api/account/part-email', ['song' => 'first', 'sung' => 1])->assertStatus(429);
    }

    public function test_an_empty_or_odd_concert_is_refused(): void
    {
        $this->actingAsAdmin();
        $this->postJson('/api/admin/outreach', ['name' => 'Choir', 'group' => 'church', 'angle' => 'repertoire', 'concert' => []])->assertUnprocessable();
        $this->postJson('/api/admin/outreach', ['name' => 'Choir', 'group' => 'church', 'angle' => 'repertoire', 'concert' => ['title' => 'Spring', 'url' => 'https://x.example.com', 'pieces' => [['title' => 'A', 'source' => 'https://x.example.com']], 'extra' => 1]])->assertUnprocessable();
    }

    public function test_progress_nested_too_deep_is_a_422_not_a_500(): void
    {
        $this->actingAs(User::factory()->create());
        $deep = [];
        for ($i = 0; $i < 120; $i++) {
            $deep = ['x' => $deep];
        }
        $this->putJson('/api/account/learning', ['changeId' => (string) Str::uuid(), 'version' => 0, 'progress' => ['lessons' => [], 'other' => $deep]])->assertUnprocessable();
    }

    public function test_the_launch_guards_day_must_be_a_date(): void
    {
        $this->artisan('app:launch:guards --day=yesterday')->assertFailed();
        $this->artisan('app:launch:guards --day=2026-02-30')->assertFailed();
        $this->artisan('app:launch:guards --day=2026-12-15')->assertSuccessful();
    }
}
