<?php

declare(strict_types=1);

namespace Tests\Feature\Admin;

use App\Models\ChoirTrial;
use App\Models\Group;
use App\Models\User;
use App\Support\Flags;
use App\Support\Stats\DigestTables;
use App\Support\Stats\LaunchGuards;
use App\Support\Stats\ReportDay;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Choir plans in the morning digest and on Admin > Growth (ai-voice, 2026-12-01): yesterday against a week before, from
 * the anonymous counts and our own rows, under Coming back, while choir_seats is on. Numbers only, nobody named.
 */
final class ChoirPlansGrowthTest extends TestCase
{
    use RefreshDatabase;

    private string $day;

    private string $week;

    protected function setUp(): void
    {
        parent::setUp();
        config(['billing.choir.plans.choir_25.price' => 'price_choir_25', 'billing.choir.plans.choir_60.price' => 'price_choir_60']);
        $this->day = ReportDay::now()->subDay()->toDateString();
        $this->week = ReportDay::now()->subDays(8)->toDateString();
    }

    private function counted(string $day, string $kind, int $n): void
    {
        DB::table('usage_counts')->insert(['day' => $day, 'kind' => $kind, 'audience' => 'account', 'country' => '', 'variant' => '', 'source' => '', 'count' => $n]);
    }

    /** @return array<string, array{0: string, 1: string, 2: string, 3: string}> each row by its measure */
    private static function rows(array $table): array
    {
        return collect($table['rows'])->mapWithKeys(static fn (array $row): array => [$row[0] => $row])->all();
    }

    public function test_the_digest_has_the_choir_plans_table_under_coming_back_only_while_the_switch_is_on(): void
    {
        // The first song launch's guards lead the digest on their own days (LaunchGuards::shownOn, from 2026-12-14).
        $guards = LaunchGuards::shownOn($this->day) ? [LaunchGuards::table($this->day)['title']] : [];
        $this->assertSame([...$guards, 'Yesterday', 'Coming back', 'Where new visitors came from'], array_column(DigestTables::of($this->day), 'title'));

        app(Flags::class)->set('choir_seats', 'on', null, 'test');
        $director = User::factory()->create(['name' => 'Ana Ruiz', 'email' => 'ana@example.com']);
        Group::factory()->count(3)->create(['director_id' => $director->id, 'name' => 'Thursday Singers', 'created_at' => ReportDay::start($this->day)->addHours(3)]);
        Group::factory()->create(['director_id' => $director->id, 'created_at' => ReportDay::start($this->week)->addHours(3)]);
        // A trial running at the day's end and ending within the week; one running and ending later; one over.
        ChoirTrial::query()->create(['user_id' => $director->id, 'first_group_id' => Group::query()->value('id'), 'started_at' => now()->subDays(25), 'ends_at' => now()->addDays(4)]);
        ChoirTrial::query()->create(['user_id' => User::factory()->create()->id, 'first_group_id' => Group::query()->value('id'), 'started_at' => now()->subDays(5), 'ends_at' => now()->addDays(40)]);
        ChoirTrial::query()->create(['user_id' => User::factory()->create()->id, 'first_group_id' => Group::query()->value('id'), 'started_at' => now()->subDays(70), 'ends_at' => now()->subDays(10)]);
        $this->counted($this->day, 'choir_card_chosen', 2);
        $this->counted($this->day, 'choir_invoice_requested', 1);
        $this->counted($this->week, 'choir_invoice_paid', 1);
        $this->counted($this->day, 'plan_offer_shown:trial_end', 5);
        $this->counted($this->day, 'plan_offer_tap:trial_end', 2);
        // A card plan paid in euros: its revenue a year by the plan's own currency.
        $paid = Group::factory()->create(['director_id' => $director->id, 'plan_currency' => 'eur', 'created_at' => now()->subDays(30)]);
        $director->subscriptions()->create(['type' => 'choir_'.$paid->id, 'stripe_id' => 'sub_1', 'stripe_status' => 'active', 'stripe_price' => 'price_choir_60', 'quantity' => 1]);

        $tables = DigestTables::of($this->day);
        $this->assertSame([...$guards, 'Yesterday', 'Coming back', 'Choir plans', 'Where new visitors came from'], array_column($tables, 'title'));
        $rows = self::rows($tables[count($guards) + 2]);
        $this->assertSame(['3', '1', '▲ +2 (+200%)'], array_slice($rows['Choir groups started'], 1));
        $this->assertSame(['2', '0', '▲ +2 (new)'], array_slice($rows['Plans chosen by card'], 1));
        $this->assertSame(['0', '1', '▼ -1 (-100%)'], array_slice($rows['Invoices paid'], 1));
        $this->assertSame('5 / 2', $rows['Plan offer, trial ending (shown / tapped)'][1]);
        $this->assertSame('€249', $rows["Plans' revenue a year (now)"][1]);
        $this->assertSame(['2', '1'], [$rows['Trials running'][1], $rows['Trials ending within 7 days'][1]]);
        // Coloured as the digest's other tables: fewer invoices paid is red, trials ending neutral.
        $tones = array_combine(array_keys($rows), $tables[count($guards) + 2]['tones']);
        $this->assertSame(['good', 'bad', 'flat'], [$tones['Plans chosen by card'], $tones['Invoices paid'], $tones['Trials ending within 7 days']]);
        $this->assertStringNotContainsString('Ana Ruiz', (string) json_encode($tables));
        $this->assertStringNotContainsString('Thursday Singers', (string) json_encode($tables));
    }

    public function test_admin_reads_the_same_table_for_a_day_and_a_bad_day_is_refused(): void
    {
        $this->actingAsAdmin();
        $off = $this->getJson('/api/admin/growth/choir-plans');
        $this->assertMatchesContract($off, 'admin.growth.choirPlans', 200);
        $off->assertJsonPath('data.table', null)->assertJsonPath('data.day', $this->day);

        app(Flags::class)->set('choir_seats', 'on', null, 'test');
        $this->counted($this->week, 'choir_card_chosen', 1);
        $shown = $this->getJson('/api/admin/growth/choir-plans?day='.$this->week);
        $this->assertMatchesContract($shown, 'admin.growth.choirPlans', 200);
        $shown->assertJsonPath('data.day', $this->week)->assertJsonPath('data.table.title', 'Choir plans');
        $this->assertSame(DigestTables::choirPlans($this->week), $shown->json('data.table'));

        $this->assertMatchesContract($this->getJson('/api/admin/growth/choir-plans?day=yesterday'), 'admin.growth.choirPlans', 422);
    }
}
