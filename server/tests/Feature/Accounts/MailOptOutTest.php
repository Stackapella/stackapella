<?php

declare(strict_types=1);

namespace Tests\Feature\Accounts;

use App\Listeners\MailOptOut;
use App\Mail\Account\AccountMail;
use App\Mail\Account\NewSignIn;
use App\Mail\Account\SignInLinkMail;
use App\Mail\Outreach\OutreachEmail;
use App\Models\EmailSuppression;
use App\Models\User;
use App\Support\Mail\MailKinds;
use App\Support\Mail\MailPreferences;
use App\Support\Mail\MailUnsubscribe;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Mail\Events\MessageSending;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Transport\ArrayTransport;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Mail;
use Illuminate\Testing\PendingCommand;
use ReflectionClass;
use Symfony\Component\Mime\Email;
use Tests\TestCase;

/**
 * Every email passes one check as it goes (App\Listeners\MailOptOut), and every one has a way out (Hillel, 2026-12-06:
 * "Make sure we don't email them any more and also check all emails have 'unsubscribe' links in the footers").
 */
final class MailOptOutTest extends TestCase
{
    use RefreshDatabase;

    /** Would this mailable class go to this address now? (The check as the mailer runs it.) */
    private function goes(string $class, string $to): bool
    {
        $message = (new Email)->to($to)->text('x');

        return (new MailOptOut)->handle(new MessageSending($message, ['__laravel_mailable' => $class]));
    }

    /** @return list<Email> what the array mailer sent */
    private function sent(callable $send): array
    {
        config(['mail.default' => 'array']);
        $transport = Mail::mailer('array')->getSymfonyTransport();
        $this->assertInstanceOf(ArrayTransport::class, $transport);
        $transport->flush();
        $send();

        return array_values(array_filter(array_map(static fn ($m) => $m->getOriginalMessage(), iterator_to_array($transport->messages())), static fn ($m): bool => $m instanceof Email));
    }

    public function test_turning_a_kind_off_stops_every_email_of_it_and_nothing_they_ask_for(): void
    {
        $user = User::factory()->create(['email' => 'ana@example.com']);

        foreach (MailKinds::KINDS as $class => $kind) {
            if (! MailKinds::offable($kind)) {
                continue;
            }

            // That kind off, every other on: only it stops.
            MailPreferences::set($user->refresh(), [MailKinds::ALL => true, $kind => false]);
            $this->assertFalse($this->goes($class, 'ana@example.com'), "{$class} went with {$kind} off");

            foreach (MailKinds::OFFABLE as $other) {
                if ($other !== $kind) {
                    $sample = array_search($other, MailKinds::KINDS, true);
                    $this->assertIsString($sample);
                    $this->assertTrue($this->goes($sample, 'ana@example.com'), "{$sample} stopped with only {$kind} off");
                }
            }
        }

        // Everything off: what they ask for still comes, a list or outreach email doesn't.
        MailPreferences::set($user->refresh(), [MailKinds::ALL => false]);
        $this->assertTrue(MailPreferences::allOff($user->refresh()));
        foreach (MailKinds::KINDS as $class => $kind) {
            $this->assertSame($kind === MailKinds::ASKED, $this->goes($class, 'ana@example.com'), $class);
        }

        // Choir and ideas stay in step with their own columns, which their senders read.
        $this->assertFalse($user->choir_email);
        $this->assertFalse($user->idea_emails);
        $this->assertSame(MailKinds::OFFABLE, MailPreferences::off($user));
    }

    public function test_a_real_send_is_stopped_and_one_that_goes_has_the_footer_link_and_one_click_headers(): void
    {
        $user = User::factory()->create(['email' => 'ana@example.com']);
        MailPreferences::set($user, ['sign_in' => false]);

        $this->assertSame([], $this->sent(fn () => Mail::to('ana@example.com')->send(new NewSignIn('Safari, iPhone'))));

        // A sign-in link they asked for comes anyway, its footer turning off everything they didn't ask for.
        [$link] = $this->sent(fn () => Mail::to('ana@example.com')->send(new SignInLinkMail('tok')));
        $url = MailUnsubscribe::url('ana@example.com', MailKinds::ALL);
        $this->assertStringContainsString(e($url), (string) $link->getHtmlBody());
        $this->assertStringContainsString(__('emails.unsubscribe_all').': '.$url, (string) $link->getTextBody());
        $this->assertSame('<'.$url.'>', $link->getHeaders()->get('List-Unsubscribe')?->getBodyAsString());
        $this->assertSame('List-Unsubscribe=One-Click', $link->getHeaders()->get('List-Unsubscribe-Post')?->getBodyAsString());

        MailPreferences::set($user->refresh(), ['sign_in' => true]);
        [$notice] = $this->sent(fn () => Mail::to('ana@example.com')->send(new NewSignIn('Safari, iPhone')));
        $this->assertStringContainsString(e(MailUnsubscribe::url('ana@example.com', 'sign_in')), (string) $notice->getHtmlBody());
        $this->assertStringContainsString(__('emails.unsubscribe'), (string) $notice->getHtmlBody());
    }

    public function test_the_link_works_signed_out_and_a_tampered_one_is_refused(): void
    {
        $user = User::factory()->create(['email' => 'ana@example.com']);
        $url = MailUnsubscribe::url('ana@example.com', 'lessons');

        // Tampered: another kind, or another account, under the same signature.
        $this->get(str_replace('/lessons/', '/sign_in/', $url))->assertForbidden();
        $this->post(str_replace('/lessons/', '/sign_in/', $url))->assertForbidden();
        $this->post((string) preg_replace('/signature=[0-9a-f]{4}/', 'signature=0000', $url))->assertForbidden();
        $this->assertSame([], MailPreferences::off($user->refresh()));

        // Signed out, no session or token: the page asks, the button does it.
        $this->assertGuest();
        $this->get($url)->assertOk()->assertSee(__('emails.off.button'))->assertSee(__('emails.off.button_all'))->assertSee(__('emails.off.kinds.lessons'));
        $this->post($url)->assertOk()->assertSee(__('emails.off.done_title'));
        $this->assertSame(['lessons'], MailPreferences::off($user->refresh()));

        // The mail provider's one click (RFC 8058): its body names nothing, so the link's own kind; `all` from the
        // page's second button stops everything they didn't ask for.
        $this->call('POST', MailUnsubscribe::url('ana@example.com', 'billing'), ['List-Unsubscribe' => 'One-Click'])->assertOk();
        $this->assertSame(['lessons', 'billing'], MailPreferences::off($user->refresh()));
        $this->post(MailUnsubscribe::url('ana@example.com', 'billing'), ['all' => '1'])->assertOk();
        $this->assertTrue(MailPreferences::allOff($user->refresh()));
        $this->get($url)->assertOk()->assertSee(__('emails.off.done_title'));
    }

    public function test_an_address_with_no_account_unsubscribes_and_still_gets_what_it_asks_for(): void
    {
        $url = MailUnsubscribe::url('kim@example.org', MailKinds::OUTREACH);
        $this->assertStringNotContainsString('kim', $url);
        $this->assertTrue($this->goes(OutreachEmail::class, 'kim@example.org'));

        $this->get($url)->assertOk()->assertSee(__('emails.off.ask_address'));
        $this->post($url)->assertOk();
        $this->assertTrue(MailPreferences::unsubscribed('kim@example.org'));
        $this->assertFalse($this->goes(OutreachEmail::class, 'kim@example.org'));
        // A sign-up link they ask for later still comes; unsubscribing isn't a bounce.
        $this->assertTrue($this->goes(SignInLinkMail::class, 'kim@example.org'));
        $this->assertFalse(EmailSuppression::isSuppressed('kim@example.org'));

        // A bounced address unsubscribing stays bounced.
        EmailSuppression::record('lee@example.org', 'permanent_bounce');
        $this->post(MailUnsubscribe::url('lee@example.org', MailKinds::OUTREACH))->assertOk();
        $this->assertTrue(EmailSuppression::isSuppressed('lee@example.org'));
    }

    public function test_settings_turn_each_kind_on_and_off(): void
    {
        $user = User::factory()->create();
        $this->actingAs($user->refresh());

        $off = $this->patchJson('/api/account', ['emails' => ['signIn' => false, 'lessons' => false]])->assertOk();
        $this->assertMatchesContract($off, 'account.update', 200);
        $off->assertJsonPath('data.emails', ['signIn' => false, 'lessons' => false, 'choir' => true, 'ideas' => true, 'requests' => true, 'billing' => true, 'notices' => true]);

        // The older switches and the new ones agree whichever is used.
        $this->patchJson('/api/account', ['choirEmail' => false])->assertOk()->assertJsonPath('data.emails.choir', false);
        $this->patchJson('/api/account', ['emails' => ['choir' => true, 'signIn' => true]])->assertOk()->assertJsonPath('data.choirEmail', true)->assertJsonPath('data.emails.signIn', true);
        $this->assertSame(['lessons'], MailPreferences::off($user->refresh()));
        $this->patchJson('/api/account', ['emails' => ['spam' => false]])->assertUnprocessable();
    }

    public function test_every_mailable_is_named_and_rendered_with_its_way_out(): void
    {
        // A new mailable fails here until MailKinds names it and the email renderer makes one (whose footer and headers
        // the next test reads).
        $renderer = (string) File::get(app_path('Console/Commands/RenderEmails.php'));

        foreach (File::allFiles(app_path('Mail')) as $file) {
            $class = 'App\\Mail\\'.str_replace(['/', '.php'], ['\\', ''], $file->getRelativePathname());
            $this->assertTrue(class_exists($class), $class);
            $reflection = new ReflectionClass($class);

            if ($reflection->isAbstract() || ! $reflection->isSubclassOf(Mailable::class)) {
                continue;
            }

            $this->assertTrue(MailKinds::known($class), "{$class} isn't in MailKinds::KINDS");
            $this->assertMatchesRegularExpression('/new '.$reflection->getShortName().'\\b/', $renderer, "{$class} isn't rendered by app:emails:render");
            $this->assertTrue($reflection->isSubclassOf(AccountMail::class) || in_array(MailKinds::of($class), [MailKinds::LIST, MailKinds::OUTREACH], true), "{$class}: its footer link comes from AccountMail, or it's the list's or outreach's own");
        }
    }

    public function test_every_rendered_email_but_ours_has_the_footer_link_and_the_one_click_headers(): void
    {
        $dir = storage_path('framework/testing/emails-'.uniqid());
        $command = $this->artisan('app:emails:render', ['dir' => $dir]);
        $this->assertInstanceOf(PendingCommand::class, $command);
        $command->assertSuccessful()->run();
        $index = (string) File::get($dir.'/index.md');
        $sections = preg_split('/^## /m', $index) ?: [];
        $checked = 0;

        foreach (array_slice($sections, 1) as $section) {
            if (preg_match('/\[(\d\d-[a-z0-9-]+)\.txt\]/', $section, $file) !== 1) {
                $this->fail('No file in: '.$section);
            }
            // To us (the admins' alerts, sign-ins and second factor): no way out, by design.
            if (preg_match('/- \*\*To:\*\* (The admins|An admin|Hillel|The admin)/', $section) === 1) {
                continue;
            }

            $this->assertStringContainsString('- **List-Unsubscribe:** `<https://', $section, $file[1]);
            $this->assertStringContainsString('- **List-Unsubscribe-Post:** `List-Unsubscribe=One-Click`', $section, $file[1]);
            $this->assertMatchesRegularExpression('#/unsubscribe/[^"\s]+#', (string) File::get($dir.'/'.$file[1].'.txt'), $file[1].': the plain text has no way out');
            $html = $dir.'/'.$file[1].'.html';
            if (File::exists($html) && trim((string) File::get($html)) !== '') {
                $this->assertMatchesRegularExpression('#href="[^"]*/unsubscribe/#', (string) File::get($html), $file[1].': the footer has no way out');
            }
            $checked++;
        }

        $this->assertGreaterThan(25, $checked);
        File::deleteDirectory($dir);
    }
}
