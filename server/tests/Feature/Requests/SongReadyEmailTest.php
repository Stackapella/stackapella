<?php

declare(strict_types=1);

namespace Tests\Feature\Requests;

use App\Actions\Templates\SyncOfficialTemplates;
use App\Actions\Users\DeleteAccount;
use App\Mail\Account\SongReady;
use App\Models\EmailSuppression;
use App\Models\SongRequest;
use App\Models\User;
use App\Support\Flags;
use App\Support\Mail\MailPreferences;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Mail\Transport\ArrayTransport;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Symfony\Component\Mime\Email;
use Tests\TestCase;

/**
 * "Your song is ready" (Hillel, 2026-12-08: "can we send them an email?"): one plain email, once, to whoever asked for the
 * song, when Hillel ticks it as it's marked ready.
 */
final class SongReadyEmailTest extends TestCase
{
    use RefreshDatabase;

    private User $ana;

    private SongRequest $request;

    protected function setUp(): void
    {
        parent::setUp();
        app(SyncOfficialTemplates::class)->handle();
        app(Flags::class)->set('song_requests', 'on', null, 'test');
        app(Flags::class)->set('request_emails', 'on', null, 'test');
        config(['mail.default' => 'array', 'site.contact_email' => 'hello@example.com']);
        $this->ana = User::factory()->create(['name' => 'Ana Ruiz', 'email' => 'ana@example.com', 'trust_level_override' => 2, 'locale' => 'en'])->fresh() ?? throw new \LogicException;
        $this->actingAs($this->ana)->postJson('/api/requests', ['title' => 'Amazing Grace'])->assertCreated();
        $this->request = SongRequest::query()->sole();
        // Someone else wants it too: they hear in the app only.
        $this->actingAs(User::factory()->create(['email' => 'sam@example.com', 'trust_level_override' => 2])->fresh() ?? throw new \LogicException);
        $this->putJson('/api/requests/'.$this->request->sqid().'/vote')->assertOk();
        $this->hillel = $this->actingAsAdmin();
        $this->transport()->flush();
    }

    private User $hillel;

    private function transport(): ArrayTransport
    {
        $transport = Mail::mailer('array')->getSymfonyTransport();
        $this->assertInstanceOf(ArrayTransport::class, $transport);

        return $transport;
    }

    /** @return list<Email> what went to the people who wanted it */
    private function sent(): array
    {
        return array_values(array_filter(array_map(static fn ($m) => $m->getOriginalMessage(), iterator_to_array($this->transport()->messages())), static fn ($m): bool => $m instanceof Email && str_contains((string) $m->getSubject(), 'Amazing Grace')));
    }

    private function ready(bool $email = true, string $status = 'ready'): string
    {
        $this->actingAsAdmin($this->hillel);
        $answer = $this->patchJson('/api/admin/requests/'.$this->request->sqid(), ['status' => $status, 'templateId' => 'amazing-grace', 'email' => $email]);
        $this->assertMatchesContract($answer, 'admin.requests.update', 200);

        return (string) $answer->json('data.email');
    }

    public function test_it_goes_once_to_whoever_asked_and_is_a_plain_note(): void
    {
        $this->getJson('/api/admin/requests')->assertJsonPath('data.0.email', 'can');
        $preview = $this->getJson('/api/admin/requests/'.$this->request->sqid().'/email?templateId=amazing-grace');
        $this->assertMatchesContract($preview, 'admin.requests.email', 200);
        $this->assertSame([], $this->sent(), 'Looking sends nothing.');

        $this->ready();
        $this->getJson('/api/admin/requests')->assertJsonPath('data.0.email', 'sent');
        $this->assertCount(1, $this->sent());
        $mail = $this->sent()[0];
        $this->assertSame(['ana@example.com'], array_map(static fn ($a): string => $a->getAddress(), $mail->getTo()));
        $this->assertSame(['hello@example.com'], array_map(static fn ($a): string => $a->getAddress(), $mail->getReplyTo()));
        $this->assertSame('Your song is ready: Amazing Grace', $mail->getSubject());
        $text = (string) $mail->getTextBody();
        // The note Hillel saw, with their own name; the song's own address, and nothing to say who opened it.
        $this->assertStringStartsWith(str_replace('(their first name)', 'Ana', (string) $preview->json('data.text')), ltrim($text));
        $this->assertStringContainsString('/t/amazing-grace'."\n", $text);
        $this->assertNull($mail->getHtmlBody(), 'Plain text: no pictures, no pixels.');
        $this->assertStringNotContainsString('?ref', $text);
        $this->assertStringNotContainsString('Ruiz', $text);
        $this->assertStringContainsString("We hope you enjoy it.\n\nStackapella\n", $text);
        $this->assertStringNotContainsStringIgnoringCase('hillel', $mail->toString());
        $this->assertNotNull($mail->getHeaders()->get('List-Unsubscribe'));
        $this->assertStringContainsString(__('emails.unsubscribe').': ', $text);

        // Pressed again, set back and made ready again, or the same email retried: never another.
        $this->ready();
        $this->ready(false, 'arranging');
        $this->ready();
        Mail::to('ana@example.com')->send(new SongReady($this->request->id, 'Ana', 'Amazing Grace', 'amazing-grace'));
        $this->assertCount(1, $this->sent());
    }

    public function test_only_when_he_ticks_it_and_he_can_later(): void
    {
        $this->assertSame('can', $this->ready(false));
        $this->assertSame([], $this->sent());
        // Not for any other status, ticked or not.
        $this->ready(true, 'cant');
        $this->assertSame([], $this->sent());
        $this->ready();
        $this->assertCount(1, $this->sent());
    }

    public function test_not_until_the_switch_is_on(): void
    {
        app(Flags::class)->set('request_emails', 'off', null, 'test');
        $this->getJson('/api/admin/requests')->assertJsonPath('data.0.email', 'no');
        $this->assertSame('no', $this->ready());
        // Nor by any other way in.
        Mail::to('ana@example.com')->send(new SongReady($this->request->id, 'Ana', 'Amazing Grace', 'amazing-grace'));
        $this->assertSame([], $this->sent());
    }

    public function test_never_to_an_address_or_account_it_shouldnt(): void
    {
        $cases = [
            'not confirmed' => fn () => $this->ana->forceFill(['email_verified_at' => null])->save(),
            'suspended' => fn () => $this->ana->forceFill(['suspended_at' => now()])->save(),
            'bounced' => fn () => EmailSuppression::record('ANA@example.com', 'permanent_bounce'),
            'said stop' => fn () => MailPreferences::unsubscribe('ana@example.com'),
            'these turned off' => fn () => MailPreferences::set($this->ana, ['requests' => false]),
            'everything turned off' => fn () => MailPreferences::set($this->ana, ['all' => false]),
            'the account gone' => fn () => app(DeleteAccount::class)->handle($this->ana, null),
        ];

        foreach ($cases as $why => $do) {
            DB::beginTransaction();
            $this->ana = User::query()->findOrFail($this->ana->id);
            $do();
            $this->actingAsAdmin($this->hillel);
            $this->getJson('/api/admin/requests')->assertJsonPath('data.0.email', 'no');
            $this->ready();
            // And if one was already on its way, it stops as it goes.
            Mail::to('ana@example.com')->send(new SongReady($this->request->id, 'Ana', 'Amazing Grace', 'amazing-grace'));
            $this->assertSame([], $this->sent(), $why);
            DB::rollBack();
        }

        // Nor anyone but whoever asked.
        $this->ready(false);
        Mail::to('sam@example.com')->send(new SongReady($this->request->id, 'Sam', 'Amazing Grace', 'amazing-grace'));
        Mail::to(['ana@example.com', 'sam@example.com'])->send(new SongReady($this->request->id, 'Ana', 'Amazing Grace', 'amazing-grace'));
        $this->assertSame([], $this->sent());
    }

    public function test_in_their_language(): void
    {
        $this->ana->forceFill(['locale' => 'es'])->save();
        $preview = $this->getJson('/api/admin/requests/'.$this->request->sqid().'/email?templateId=amazing-grace')->assertOk()->assertJsonPath('data.language', 'es');
        $this->ready();
        $this->assertSame('Tu canción está lista: Amazing Grace', $this->sent()[0]->getSubject());
        $this->assertSame($preview->json('data.subject'), $this->sent()[0]->getSubject());
        $this->assertMatchesContract($this->getJson('/api/admin/requests/nope/email?templateId=amazing-grace'), 'admin.requests.email', 404);
        $this->assertMatchesContract($this->getJson('/api/admin/requests/'.$this->request->sqid().'/email?templateId=nope'), 'admin.requests.email', 422);
    }

    public function test_whoever_had_turned_every_email_off_has_this_new_one_off_too(): void
    {
        $every = ['sign_in', 'lessons', 'choir', 'ideas', 'billing', 'notices'];
        $all = User::factory()->create(['emails_off' => $every, 'choir_email' => false, 'idea_emails' => false]);
        $some = User::factory()->create(['emails_off' => ['lessons', 'choir', 'ideas'], 'choir_email' => false, 'idea_emails' => false]);
        $none = User::factory()->create();

        foreach ([1, 2] as $ignored) {
            (require database_path('migrations/2026_12_09_200000_add_song_ready_email.php'))->up();
        }

        $this->assertTrue(MailPreferences::allOff($all->refresh()));
        $this->assertFalse(MailPreferences::allows((string) $all->email, 'requests'));
        $this->assertTrue(MailPreferences::allows((string) $some->refresh()->email, 'requests'));
        $this->assertTrue(MailPreferences::allows((string) $none->refresh()->email, 'requests'));
    }
}
