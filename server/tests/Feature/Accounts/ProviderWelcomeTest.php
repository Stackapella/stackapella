<?php

declare(strict_types=1);

namespace Tests\Feature\Accounts;

use App\Actions\Users\SignInWithProvider;
use App\Jobs\SendWelcomeNextLesson;
use App\Mail\Account\VerifyEmailAddress;
use App\Mail\Account\WelcomeNextLesson;
use App\Models\User;
use App\Models\UserLearning;
use App\Support\Flags;
use App\Support\Mail\EmailSkin;
use App\Support\OwnChoir\OwnChoir;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

/**
 * The coming back plan's emails (Hillel's yes of 2026-12-01): a Google or Apple sign-up's one "Your next lesson", and
 * "Add tomorrow to my calendar" (Morning, Evening) in it and in the verify email, each a calendar file.
 */
final class ProviderWelcomeTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_new_google_or_apple_account_gets_one_next_lesson_email_five_minutes_on_and_is_counted(): void
    {
        Queue::fake();
        $sign = app(SignInWithProvider::class);

        $ada = $sign->handle('google', 'g-1', 'Ada Lovelace', 'ada@example.com', 'en', null, null);
        Queue::assertPushed(SendWelcomeNextLesson::class, static fn (SendWelcomeNextLesson $job): bool => $job->userId === $ada->id && $job->provider === 'google' && $job->delay !== null);

        // Signing in again, an Event Schedule sign-up, or one with no address: nothing more.
        $sign->handle('google', 'g-1', 'Ada Lovelace', 'ada@example.com', 'en', null, null);
        $sign->handle('event_schedule', 'e-1', 'Grace', 'grace@example.com', 'en', null, null);
        $sign->handle('apple', 'a-1', 'Lin', null, 'en', null, null);
        $sign->handle('apple', 'a-2', 'Mae', 'mae@example.com', 'en', null, null);
        Queue::assertPushed(SendWelcomeNextLesson::class, 2);
    }

    public function test_a_provider_that_gives_no_name_leaves_it_blank_never_the_email(): void
    {
        // A name is shown to a choir's members: an email standing in for it would show them the address.
        $user = app(SignInWithProvider::class)->handle('apple', 'a-blank', "  \n ", 'quiet@example.com', 'en', null, null);
        $this->assertSame('', $user->fresh()?->name);
        $this->assertSame('quiet@example.com', $user->fresh()?->email);
    }

    public function test_it_goes_only_if_the_account_is_there_and_hasnt_gone_on_and_is_counted_when_it_goes(): void
    {
        Mail::fake();
        config(['counts.enabled' => true]);
        $this->travelTo(Carbon::parse('2026-12-01 10:00:00', 'UTC'));
        $ada = User::factory()->create(['email' => 'ada@example.com']);
        // Lesson 1, finished as a guest before the account: still sent.
        UserLearning::factory()->create(['user_id' => $ada->id, 'progress' => ['lessons' => ['1-comfortable' => ['stars' => 2, 'at' => now()->subMinutes(3)->getTimestampMs()]]]]);
        $this->travel(5)->minutes();
        app()->call([new SendWelcomeNextLesson($ada->id, 'google'), 'handle']);
        Mail::assertQueued(WelcomeNextLesson::class, 1);
        $this->assertSame(1, (int) DB::table('usage_counts')->where('kind', 'welcome_sent:google')->value('count'));

        // A lesson finished since the account was made: it has gone on, so nothing.
        $mae = User::factory()->create(['email' => 'mae@example.com', 'created_at' => now()->subMinutes(5)]);
        UserLearning::factory()->create(['user_id' => $mae->id, 'progress' => ['lessons' => ['1-match' => ['stars' => 1, 'at' => now()->subMinute()->getTimestampMs()]]]]);
        app()->call([new SendWelcomeNextLesson($mae->id, 'apple'), 'handle']);
        // A deleted account: nothing.
        app()->call([new SendWelcomeNextLesson(999999, 'apple'), 'handle']);
        Mail::assertQueued(WelcomeNextLesson::class, 1);
        $this->assertNull(DB::table('usage_counts')->where('kind', 'welcome_sent:apple')->value('count'));
    }

    public function test_it_names_the_next_lesson_with_its_button_and_the_calendar_links_in_the_accounts_zone(): void
    {
        $ada = User::factory()->create(['email' => 'ada@example.com', 'timezone' => 'America/Los_Angeles']);
        UserLearning::factory()->create(['user_id' => $ada->id, 'progress' => ['lessons' => ['1-comfortable' => ['stars' => 2]]]]);

        $mail = (new WelcomeNextLesson($ada->id, 'Ada'))->to('ada@example.com')->skinned(EmailSkin::SERIOUS);
        $html = (string) $mail->render();
        $this->assertStringContainsString('Welcome, Ada', $html);
        $this->assertStringContainsString('Your next lesson is Lesson 2, <strong', $html);
        $this->assertStringContainsString('Match a note</strong>', $html);
        $this->assertStringContainsString('Start the lesson', $html);
        $this->assertStringContainsString('We only send this once.', $html);
        // Only Google and Apple sign-ups get it: no "Didn't sign up?".
        $this->assertStringNotContainsString('sign up?', $html);
        // What else is in it, each linked to its own page (Hillel, 2026-12-11); no AI for someone who hasn't chosen it.
        $this->assertStringContainsString('When you&#039;re ready', $html);
        $this->assertStringContainsString('/songs?ref=welcome', $html);
        $this->assertStringContainsString('/learn?ref=welcome', $html);
        $this->assertStringContainsString('/tools?ref=welcome', $html);
        // The site's vocal range test (free, no account), and a line in the body inviting replies (Hillel, 2026-12-11).
        $this->assertStringContainsString('/tools/vocal-range-test?ref=welcome', $html);
        $this->assertStringContainsString('Just reply to this email; a real person reads every one.', $html);
        $this->assertStringNotContainsString('Hear yourself as a choir', $html);
        $ada->forceFill(['ai_features' => true, 'ai_features_source' => 'settings'])->save();
        app(Flags::class)->set(OwnChoir::FLAG, 'on', null, 'test');
        $this->assertStringContainsString('Hear yourself as a choir', (string) (new WelcomeNextLesson($ada->id, 'Ada'))->to('ada@example.com')->render());
        $this->assertStringContainsString('/learn/1-match?ref=welcome', $html);
        $this->assertStringContainsString('Add tomorrow to my calendar:', $html);
        $this->assertStringContainsString('/calendar/tomorrow.ics?at=morning&amp;lesson=1-match&amp;tz=America%2FLos_Angeles', $html);
        $this->assertStringContainsString('/calendar/tomorrow.ics?at=evening&amp;lesson=1-match', $html);
        $this->assertStringNotContainsString('/verify', $html);
        $mail->assertHasSubject('Your next lesson is ready');

        // The verify email carries the same two links under its next lesson.
        $verify = (string) (new VerifyEmailAddress('token', 'Ada'))->to('ada@example.com')->render();
        $this->assertStringContainsString('/calendar/tomorrow.ics?at=evening&amp;lesson=1-match&amp;tz=America%2FLos_Angeles', $verify);

        // No zone from the device: no calendar links, never a guess.
        $ada->forceFill(['timezone' => null])->save();
        $this->assertStringNotContainsString('/calendar/tomorrow.ics', (string) (new WelcomeNextLesson($ada->id, 'Ada'))->to('ada@example.com')->render());
    }

    public function test_lesson_one_next_is_the_first_note_and_a_nameless_account_is_welcomed_without_one(): void
    {
        $bo = User::factory()->create(['email' => 'bo@example.com']);

        $mail = (new WelcomeNextLesson($bo->id, ''))->to('bo@example.com')->skinned(EmailSkin::SERIOUS);
        $html = (string) $mail->render();
        $this->assertStringContainsString('>Welcome<', $html);
        $this->assertStringContainsString('hear it come back as a chord', $html);
        $this->assertStringContainsString('Find my note', $html);
        $this->assertStringContainsString('/learn/1-comfortable?ref=welcome', $html);
        $mail->assertHasSubject('Your first note is waiting');
        // The inbox's preview line, hidden in the email.
        $this->assertStringContainsString('Hum one easy note and hear it come back as a chord. About 2 minutes, no experience needed.', $html);
    }

    public function test_from_the_first_songs_launch_it_names_the_song_or_the_tune_and_opens_home(): void
    {
        app(Flags::class)->set('part_emails', 'on', null, 'test');
        $ada = User::factory()->create(['email' => 'ada@example.com', 'timezone' => 'America/Los_Angeles']);

        // Not sung yet: the song, day 1.
        $mail = (new WelcomeNextLesson($ada->id, 'Ada'))->to('ada@example.com')->skinned(EmailSkin::SERIOUS);
        $html = (string) $mail->render();
        $mail->assertHasSubject('Your first song is Amazing Grace');
        $this->assertStringContainsString('Sing my note', $html);
        $this->assertStringContainsString('/?ref=welcome', $html);
        $this->assertStringNotContainsString('/learn/', $html);
        // The song's lines say tomorrow; no lesson's calendar entry.
        $this->assertStringNotContainsString('/calendar/tomorrow.ics', $html);

        // Lesson 1 sung (day 1's part kept, signed up at "Keep your part"): the tune, never lesson 2.
        UserLearning::factory()->create(['user_id' => $ada->id, 'progress' => ['lessons' => ['1-comfortable' => ['stars' => 2]]]]);
        $mail = (new WelcomeNextLesson($ada->id, 'Ada'))->to('ada@example.com')->skinned(EmailSkin::SERIOUS);
        $html = (string) $mail->render();
        $mail->assertHasSubject('1 of 4 parts is you. Next: the tune');
        $this->assertStringContainsString('Sing the tune', $html);
        $this->assertStringNotContainsString('Match a note', $html);

        // The game skin names the level.
        $this->assertStringContainsString('Level 2: the tune', (string) (new WelcomeNextLesson($ada->id, 'Ada'))->to('ada@example.com')->skinned(EmailSkin::GAME)->render());

        // The verify email's next step is the song's too, on Home.
        $verify = (string) (new VerifyEmailAddress('token', 'Ada'))->to('ada@example.com')->render();
        $this->assertStringContainsString('Next, sing the tune over your own voice', $verify);
        $this->assertStringNotContainsString('/learn/1-match', $verify);
    }

    public function test_the_calendar_file_is_the_day_after_the_tap_on_the_singers_own_clock(): void
    {
        // 03:00 UTC on 2 December is still the 1st in Los Angeles: tomorrow there is the 2nd.
        $this->travelTo(Carbon::parse('2026-12-02 03:00:00', 'UTC'));
        $file = $this->get('/calendar/tomorrow.ics?at=evening&lesson=1-match&tz=America/Los_Angeles');
        $file->assertOk()->assertHeader('Content-Type', 'text/calendar; charset=utf-8');
        $ics = (string) $file->getContent();
        $this->assertStringContainsString("DTSTART:20261202T190000\r\n", $ics);
        $this->assertStringContainsString("DTEND:20261202T191500\r\n", $ics);
        $this->assertStringContainsString('SUMMARY:Stackapella: your note in a chord\, about a minute', $ics);
        $this->assertStringContainsString('/learn/1-match?ref=back-calendar', $ics);

        // In Tokyo it's already the 2nd: tomorrow is the 3rd.
        $this->assertStringContainsString('DTSTART:20261203T090000', (string) $this->get('/calendar/tomorrow.ics?at=morning&lesson=1-match&tz=Asia/Tokyo')->getContent());
        $this->getJson('/calendar/tomorrow.ics?at=noon&lesson=1-match&tz=UTC')->assertStatus(422);
        $this->getJson('/calendar/tomorrow.ics?at=morning&lesson=../x&tz=UTC')->assertStatus(422);
        $this->getJson('/calendar/tomorrow.ics?at=morning&lesson=1-match')->assertStatus(422);
    }

    public function test_a_password_sign_up_keeps_the_devices_zone_for_the_verify_emails_calendar(): void
    {
        Mail::fake();
        $form = ['name' => 'Ada Lovelace', 'email' => 'ada@example.com', 'password' => 'a-fine-long-passphrase-42', 'birthMonth' => 5, 'birthYear' => 1990, 'elapsedMs' => 45000, 'nickname' => ''];
        $this->postJson('/api/auth/register', [...$form, 'timezone' => 'Asia/Tokyo'])->assertStatus(202);
        $this->assertSame('Asia/Tokyo', User::query()->where('email', 'ada@example.com')->value('timezone'));
        $this->assertMatchesContract($this->postJson('/api/auth/register', [...$form, 'email' => 'mae@example.com', 'timezone' => 'Mars/Olympus']), 'auth.register', 422);
    }
}
