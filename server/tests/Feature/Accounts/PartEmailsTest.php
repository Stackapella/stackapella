<?php

declare(strict_types=1);

namespace Tests\Feature\Accounts;

use App\Actions\Templates\SyncOfficialTemplates;
use App\Mail\Account\NextPartReady;
use App\Models\EmailSuppression;
use App\Models\PartEmail;
use App\Models\Template;
use App\Models\User;
use App\Support\FirstSong\PartEmails;
use App\Support\Flags;
use App\Support\Mail\MailPreferences;
use App\Support\Mail\MailUnsubscribe;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Mail\Transport\ArrayTransport;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Symfony\Component\Mime\Email;
use Tests\TestCase;

/**
 * "Email me when my next part is ready" (docs/first-song-plan.md), Hillel's one exception to no recurring email: nothing
 * goes to anyone who didn't tap, nothing can send a fourth, unsubscribing stops it, and nothing goes until the switch.
 */
final class PartEmailsTest extends TestCase
{
    use RefreshDatabase;

    private User $ana;

    protected function setUp(): void
    {
        parent::setUp();
        // A morning, so the day after is a whole day of sending (PartEmails::dayAfter); the night's own test moves the clock.
        $this->travelTo(Carbon::parse('2026-12-12 09:00:00', 'UTC'));
        config(['mail.default' => 'array', 'counts.enabled' => true]);
        app(Flags::class)->set(PartEmails::FLAG, 'on', null, 'test');
        $this->ana = User::factory()->create(['email' => 'ana@example.org', 'email_verified_at' => now(), 'name' => 'Ana']);
        $this->actingAs($this->fresh());
    }

    private function fresh(): User
    {
        return User::query()->findOrFail($this->ana->id);
    }

    /** @return list<Email> everything sent so far */
    private function inbox(): array
    {
        $transport = Mail::mailer('array')->getSymfonyTransport();
        $this->assertInstanceOf(ArrayTransport::class, $transport);

        return array_values(array_filter(array_map(static fn ($m) => $m->getOriginalMessage(), iterator_to_array($transport->messages())), static fn ($m): bool => $m instanceof Email));
    }

    /** @return list<string> */
    private function subjects(): array
    {
        return array_map(static fn (Email $m): string => (string) $m->getSubject(), $this->inbox());
    }

    private function tap(int $sung = 1, string $song = 'first', ?string $next = null): void
    {
        $this->actingAs($this->fresh())->postJson('/api/account/part-email', ['song' => $song, 'sung' => $sung, 'next' => $next])->assertOk();
    }

    private function sing(int $sung, string $song = 'first', ?string $next = null): void
    {
        $this->actingAs($this->fresh())->putJson('/api/account/part-email', ['song' => $song, 'sung' => $sung, 'next' => $next])->assertNoContent();
    }

    /** Some hours on, the hourly run each hour. */
    private function hours(int $hours): void
    {
        for ($i = 0; $i < $hours; $i++) {
            $this->travel(1)->hours();
            $this->artisan('app:part-emails:send')->assertSuccessful();
        }
    }

    /** Straight to the mailer, past the hourly run, as a bug or a retried job would. */
    private function force(int $number, int $sung = 1, ?User $to = null): void
    {
        Mail::to((string) ($to ?? $this->fresh())->email)->send(new NextPartReady($this->ana->id, $number, 'Ana', $sung, 'tune'));
    }

    public function test_each_part_sung_is_followed_a_day_on_by_the_next_once(): void
    {
        $this->assertMatchesContract($this->getJson('/api/account/part-email'), 'account.partEmail.show', 200);
        $tapped = $this->postJson('/api/account/part-email', ['song' => 'first', 'sung' => 1]);
        $this->assertMatchesContract($tapped, 'account.partEmail.create', 200);
        $tapped->assertJsonPath('data', ['on' => true, 'song' => 'first', 'left' => 3]);

        $this->hours(22);
        $this->assertSame([], $this->subjects());
        $this->hours(30);
        $this->assertSame(['Your next part is ready: the tune'], $this->subjects(), 'Once, however long the part is left.');

        $mail = $this->inbox()[0];
        $this->assertSame('ana@example.org', $mail->getTo()[0]->getAddress());
        $this->assertStringContainsString('/?ref=part-email', (string) $mail->getTextBody());
        $this->assertStringContainsString(MailUnsubscribe::url('ana@example.org', 'lessons'), (string) $mail->getTextBody());
        $this->assertStringNotContainsString('<img', preg_replace('#<img[^>]+(logo|icon)[^>]*>#', '', (string) $mail->getHtmlBody()) ?? '', 'No tracking pixel.');

        $this->sing(2);
        $this->hours(24);
        $this->sing(3);
        $this->hours(24);
        $this->sing(4);
        $this->hours(60);
        $this->assertSame(['Your next part is ready: the tune', 'Two parts are you. The low part is next', 'One part left'], $this->subjects());
        $this->getJson('/api/account/part-email')->assertJsonPath('data', ['on' => false, 'song' => null, 'left' => 0]);
        $this->assertSame(['ys_email_on' => 1, 'ys_mail:1' => 1, 'ys_mail:2' => 1, 'ys_mail:3' => 1], DB::table('usage_counts')->where('kind', 'like', 'ys%')->orderBy('kind')->groupBy('kind')->selectRaw('kind, sum(count) as n')->pluck('n', 'kind')->map(static fn (mixed $n): int => (int) $n)->all());
    }

    public function test_nothing_can_send_a_fourth(): void
    {
        app(SyncOfficialTemplates::class)->handle();
        $this->tap();

        foreach ([2, 3, 4] as $sung) {
            $this->hours(24);
            $this->sing($sung);
        }

        $this->assertCount(3, $this->inbox());

        // Tapped again, stopped and tapped, moved to other songs and sung on, for weeks.
        foreach (['first', 'amazing-grace', 'silent-night'] as $song) {
            $this->deleteJson('/api/account/part-email')->assertNoContent();
            $this->tap(1, $song, 'alto');
            $this->hours(25);
            $this->sing(2, $song, 'tenor');
            $this->hours(25);
            $this->sing(3, $song, 'bass');
            $this->hours(25);
        }

        // Sent straight to the mailer, under every number, twice each.
        PartEmail::query()->where('user_id', $this->ana->id)->update(['song' => 'first', 'sung' => 1, 'asked_at' => now(), 'sung_at' => now()->subDay(), 'stopped_at' => null]);
        foreach ([...range(-1, 6), ...range(-1, 6)] as $number) {
            $this->force($number);
        }

        $this->assertCount(3, $this->inbox());

        // And the database has no place for one.
        foreach ([0, 4, 5, 200] as $number) {
            try {
                DB::table('part_email_sends')->insert(['user_id' => $this->ana->id, 'number' => $number, 'song' => 'x'.$number, 'sung' => 1]);
                $this->fail('A number '.$number.' was taken.');
            } catch (QueryException $e) {
                $this->assertStringContainsString('part_email_sends_three', $e->getMessage());
            }
        }

        $this->assertSame(0, DB::table('part_email_sends')->insertOrIgnore(['user_id' => $this->ana->id, 'number' => 4, 'song' => 'x', 'sung' => 1]));
        $this->assertSame(3, DB::table('part_email_sends')->count());
    }

    public function test_a_job_run_twice_sends_once(): void
    {
        $this->tap();
        DB::table('part_email_sends')->insert(['user_id' => $this->ana->id, 'number' => 1, 'song' => 'first', 'sung' => 1, 'queued_at' => now()]);

        $this->force(1);
        $this->force(1);
        $this->assertCount(1, $this->inbox());
        $this->travel(1)->days();
        $this->hours(3);
        $this->assertCount(1, $this->inbox());
    }

    public function test_nothing_goes_to_anyone_who_did_not_tap(): void
    {
        // Parts sung and reported, for days, and the mailer asked outright.
        foreach ([1, 2, 3] as $sung) {
            $this->sing($sung);
            $this->hours(24);
            $this->force($sung, $sung);
        }

        $this->assertSame(0, PartEmail::query()->count());
        $this->assertSame([], $this->inbox());

        // Someone else's tap is theirs alone: their email never goes to another address.
        $this->tap();
        DB::table('part_email_sends')->insert(['user_id' => $this->ana->id, 'number' => 1, 'song' => 'first', 'sung' => 1, 'queued_at' => now()]);
        $this->force(1, 1, User::factory()->create(['email_verified_at' => now()]));
        Mail::to(['ana@example.org', 'kim@example.org'])->send(new NextPartReady($this->ana->id, 1, 'Ana', 1, 'tune'));
        $this->assertSame([], $this->inbox());
    }

    public function test_unsubscribing_however_it_is_done_stops_it_until_a_new_tap(): void
    {
        $ways = [
            'the footer\'s link' => fn () => $this->post(MailUnsubscribe::url('ana@example.org', 'lessons'))->assertOk(),
            'the mail provider\'s one click' => fn () => $this->call('POST', MailUnsubscribe::url('ana@example.org', 'lessons'), ['List-Unsubscribe' => 'One-Click'])->assertOk(),
            'everything' => fn () => $this->post(MailUnsubscribe::url('ana@example.org', 'lessons'), ['all' => '1'])->assertOk(),
            'another email\'s everything' => fn () => $this->post(MailUnsubscribe::url('ana@example.org', 'all'))->assertOk(),
            'Settings' => fn () => $this->actingAs($this->fresh())->patchJson('/api/account', ['emails' => ['lessons' => false]])->assertOk(),
            'the app\'s own stop' => fn () => $this->assertMatchesContract($this->deleteJson('/api/account/part-email'), 'account.partEmail.delete', 204),
        ];

        foreach ($ways as $way => $stop) {
            DB::table('part_email_sends')->delete();
            PartEmail::query()->delete();
            MailPreferences::set($this->fresh(), ['lessons' => true]);
            $this->tap();
            // One already queued as they stop it.
            DB::table('part_email_sends')->insert(['user_id' => $this->ana->id, 'number' => 1, 'song' => 'first', 'sung' => 1, 'queued_at' => now()]);
            $stop();
            $this->force(1);
            $this->sing(2);
            $this->hours(25);
            // Lesson emails on again isn't a tap.
            MailPreferences::set($this->fresh(), ['lessons' => true]);
            $this->sing(3);
            $this->hours(25);
            $this->assertSame([], $this->subjects(), $way);
            $this->actingAs($this->fresh())->getJson('/api/account/part-email')->assertJsonPath('data.on', false);
        }

        // Tapped again, with lesson emails off: they asked, so they come.
        DB::table('part_email_sends')->delete();
        MailPreferences::set($this->fresh(), ['lessons' => false]);
        $this->tap(2);
        $this->assertSame([], MailPreferences::off($this->fresh()) === [] ? [] : array_intersect(['lessons'], MailPreferences::off($this->fresh())));
        $this->hours(25);
        $this->assertSame(['Two parts are you. The low part is next'], $this->subjects());
    }

    public function test_nothing_goes_until_the_switch_is_on(): void
    {
        app(Flags::class)->set(PartEmails::FLAG, 'off', null, 'test');
        $this->tap();
        $this->hours(25);
        DB::table('part_email_sends')->insert(['user_id' => $this->ana->id, 'number' => 1, 'song' => 'first', 'sung' => 1, 'queued_at' => now()]);
        $this->force(1);
        $this->assertSame([], $this->inbox());

        // On, the tap kept is heeded.
        DB::table('part_email_sends')->delete();
        app(Flags::class)->set(PartEmails::FLAG, 'on', null, 'test');
        $this->hours(1);
        $this->assertCount(1, $this->inbox());
    }

    public function test_what_else_stops_one(): void
    {
        $never = [
            'the next part sung first' => function (): void {
                $this->travel(20)->hours();
                $this->sing(4);
            },
            'two weeks since the tap' => fn () => PartEmail::query()->update(['asked_at' => now()->subDays(14)]),
            'a run days late' => fn () => PartEmail::query()->update(['sung_at' => now()->subHours(30)]),
            'an address not confirmed' => fn () => $this->ana->forceFill(['email_verified_at' => null])->save(),
            'a bounce' => fn () => EmailSuppression::record('ana@example.org', 'permanent_bounce'),
            'a suspension' => fn () => $this->ana->forceFill(['suspended_at' => now()])->save(),
        ];

        foreach ($never as $why => $do) {
            DB::beginTransaction();
            $this->tap();
            $do();
            $this->travel(23)->hours();
            $this->artisan('app:part-emails:send')->assertSuccessful();
            $this->assertSame([], $this->subjects(), $why);
            DB::rollBack();
            $this->ana->refresh();
        }

        // The account gone, and everything kept for this with it.
        $this->tap();
        DB::table('part_email_sends')->insert(['user_id' => $this->ana->id, 'number' => 1, 'song' => 'first', 'sung' => 1]);
        $this->ana->forceDelete();
        $this->assertSame([0, 0], [PartEmail::query()->count(), DB::table('part_email_sends')->count()]);

        // No confirmed address, no tap.
        $this->actingAs(User::factory()->withPassword()->unverified()->create()->fresh() ?? $this->ana);
        $this->assertMatchesContract($this->postJson('/api/account/part-email', ['song' => 'first', 'sung' => 1]), 'account.partEmail.create', 403);
    }

    public function test_the_same_part_again_changes_nothing_and_another_song_waits_for_a_tap(): void
    {
        app(SyncOfficialTemplates::class)->handle();
        $this->tap(2);
        $this->travel(20)->hours();
        // Sung again, the key moved, tapped again, another song sung: the first's time stands.
        $this->sing(2);
        $this->sing(1);
        $this->sing(3, 'amazing-grace', 'bass');
        $this->tap(2);
        $this->hours(3);
        $this->assertSame(['Two parts are you. The low part is next'], $this->subjects());

        // Moved to a library song by a tap: its own title and part names, and its last part said as the last.
        $this->tap(1, 'amazing-grace', 'alto');
        $this->hours(24);
        $this->sing(3, 'amazing-grace', 'bass');
        $this->hours(24);
        $this->assertSame(['Your next part is ready: Alto', 'One part left'], array_slice($this->subjects(), 1));
        $this->assertStringContainsString('Sing the last part of Amazing Grace, and every voice is you: Bass.', (string) $this->inbox()[2]->getTextBody());

        // Finished, or a part that isn't the song's: nothing.
        DB::table('part_email_sends')->delete();
        foreach ([[4, null], [2, 'kazoo'], [1, null]] as [$sung, $next]) {
            PartEmail::query()->delete();
            $this->tap($sung, 'amazing-grace', $next);
            $this->hours(25);
        }
        $this->assertCount(3, $this->inbox());

        // A title someone typed is never in an email: their own arrangement isn't taken.
        $own = Template::factory()->create(['owner_id' => $this->ana->id]);
        foreach ([$own->slug, 'no-such-song', ''] as $song) {
            $this->assertMatchesContract($this->postJson('/api/account/part-email', ['song' => $song, 'sung' => 1]), 'account.partEmail.create', 422);
        }
        $this->assertMatchesContract($this->putJson('/api/account/part-email', ['song' => 'first']), 'account.partEmail.update', 422);
    }

    public function test_it_comes_in_the_accounts_language(): void
    {
        $this->ana->forceFill(['locale' => 'es'])->save();
        $this->tap();
        $this->hours(24);

        $this->assertSame(['Tu próxima voz está lista: la melodía'], $this->subjects());
        $this->assertStringContainsString('Ayer sostuviste una nota de Amazing Grace.', (string) $this->inbox()[0]->getTextBody());
    }

    public function test_it_comes_the_day_after_in_the_day_where_they_are_never_at_night(): void
    {
        $this->ana->forceFill(['timezone' => 'America/Los_Angeles'])->save();
        // Sung at 23:30 in Los Angeles: the next day there, from 12 hours after, never at night, so "yesterday" is true.
        $this->travelTo(Carbon::parse('2026-12-12 23:30:00', 'America/Los_Angeles'));
        $this->postJson('/api/account/part-email', ['song' => 'first', 'sung' => 1])->assertOk();

        $sentAt = null;
        for ($i = 0; $i < 40 && $sentAt === null; $i++) {
            $this->travel(1)->hours();
            $this->artisan('app:part-emails:send')->assertSuccessful();
            $sentAt = $this->subjects() !== [] ? now()->setTimezone('America/Los_Angeles') : null;
        }

        $this->assertNotNull($sentAt);
        $this->assertSame('2026-12-13', $sentAt->toDateString());
        $this->assertGreaterThanOrEqual(11, $sentAt->hour); // 12 hours after 23:30
        $this->assertGreaterThanOrEqual(PartEmails::DAY_FROM, $sentAt->hour);
        $this->assertLessThan(PartEmails::DAY_UNTIL, $sentAt->hour);
    }
}
