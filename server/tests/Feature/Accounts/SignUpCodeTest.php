<?php

declare(strict_types=1);

namespace Tests\Feature\Accounts;

use App\Mail\Account\AlreadyHaveAnAccount;
use App\Mail\Account\VerifyEmailAddress;
use App\Models\AuditLog;
use App\Models\EmailToken;
use App\Models\SecurityEvent;
use App\Models\User;
use App\Support\Accounts\SignUpCode;
use App\Support\Accounts\UnconfirmedAccounts;
use App\Support\Trust\Limits;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Log\Events\MessageLogged;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Mail;
use Illuminate\Testing\TestResponse;
use Symfony\Component\HttpFoundation\Response;
use Tests\TestCase;

/**
 * The six digits in the sign-up email (docs/sign-up-code-plan.md): typed in the browser that signed up they do what the link
 * does there, five wrong tries end them, and no answer says whether an address has an account.
 */
final class SignUpCodeTest extends TestCase
{
    use RefreshDatabase;

    private const PASSWORD = 'a-fine-long-passphrase-42';

    protected function setUp(): void
    {
        parent::setUp();

        Mail::fake();
        // Many sign-ups and tries from one address here: the per-IP limits have their own test.
        config(['limits.sign-up.ip_hour.max' => 1000, 'limits.sign-up.ip_day.max' => 1000, 'limits.sign-up-code.ip_minute.max' => 1000]);
    }

    /**
     * @param  array<string, mixed>  $with
     * @return string the browser's secret
     */
    private function signUp(string $email = 'ada@example.com', array $with = []): string
    {
        $response = $this->postJson('/api/auth/register', ['name' => 'Ada Lovelace', 'email' => $email, 'password' => self::PASSWORD, 'birthMonth' => 5, 'birthYear' => 1990, 'elapsedMs' => 45000, 'nickname' => '', ...$with]);
        $this->assertMatchesContract($response, 'auth.register', 202);
        $response->assertExactJson(['data' => ['status' => 'check_email', 'code' => true]]);

        return (string) $response->getCookie('sa_signup')?->getValue();
    }

    private function mail(string $email = 'ada@example.com'): VerifyEmailAddress
    {
        $newest = null;
        Mail::assertQueued(VerifyEmailAddress::class, function (VerifyEmailAddress $mail) use ($email, &$newest): bool {
            $newest = $mail->hasTo($email) ? $mail : $newest;

            return true;
        });
        $this->assertInstanceOf(VerifyEmailAddress::class, $newest);

        return $newest;
    }

    /** The code as the newest email to the address shows it. */
    private function code(string $email = 'ada@example.com'): string
    {
        $this->assertSame(1, preg_match('/^(\d{6})\b/', (string) $this->mail($email)->envelope()->subject, $m));

        return $m[1];
    }

    /** Six digits that aren't it. */
    private function wrong(string $code, int $by = 1): string
    {
        return str_pad((string) (((int) $code + $by) % 1_000_000), 6, '0', STR_PAD_LEFT);
    }

    /** @return TestResponse<Response> */
    private function type(string $code, ?string $secret): TestResponse
    {
        // Each request is its own browser's: no session or sign-in left from the last.
        $this->app['auth']->forgetGuards();
        $this->flushSession();
        $this->defaultCookies = [];
        $request = $secret === null ? $this->withCredentials() : $this->withCredentials()->withCookie('sa_signup', $secret);

        return $request->postJson('/api/auth/verify-code', ['code' => $code]);
    }

    private function resend(string $email, ?string $secret): TestResponse
    {
        $this->defaultCookies = [];

        return ($secret === null ? $this : $this->withCredentials()->withCookie('sa_signup', $secret))->postJson('/api/auth/verification', ['email' => $email]);
    }

    public function test_the_right_code_signs_in_and_answers_where_to_go_back_to(): void
    {
        $secret = $this->signUp(with: ['intended' => '/fly-the-song?flown=abc&share=1']);
        $before = $this->app['session']->getId();

        $response = $this->type($this->code(), $secret);

        $this->assertMatchesContract($response, 'auth.verifyCode', 200);
        $response->assertJsonPath('intended', '/fly-the-song?flown=abc&share=1')->assertJsonPath('data.emailVerified', true)
            // Nothing starts fresh: the name, the age and the password are the sign-up's.
            ->assertJsonPath('data.name', 'Ada Lovelace')->assertJsonPath('data.methods.password', true);
        $this->assertAuthenticatedAs(User::query()->where('email', 'ada@example.com')->firstOrFail());
        $this->assertNotSame($before, $this->app['session']->getId(), 'a new session id, as every way in');
        $this->assertNotNull(User::query()->where('email', 'ada@example.com')->value('birth_year'));
    }

    public function test_only_our_own_paths_are_gone_back_to(): void
    {
        foreach (['https://evil.example.com/x', '//evil.example.com', '/\\evil.example.com', '/api/account'] as $i => $elsewhere) {
            $email = "ada{$i}@example.com";
            $secret = $this->signUp($email, ['intended' => $elsewhere]);
            $this->type($this->code($email), $secret)->assertOk()->assertJsonPath('intended', '/');
        }
    }

    public function test_spaces_are_fine_and_anything_but_six_digits_is_no_try(): void
    {
        $secret = $this->signUp();
        $code = $this->code();

        $this->assertMatchesContract($this->type('12345', $secret), 'auth.verifyCode', 422, 'validation_failed');

        foreach (['', '1234567', 'abcdef', '12345a', '１２３４５６', $code."\n0", str_repeat(' ', 60)] as $not) {
            $this->type($not, $secret)->assertStatus(422)->assertJsonPath('code', 'validation_failed');
        }

        $this->postJson('/api/auth/verify-code', ['code' => [$code]])->assertStatus(422)->assertJsonPath('code', 'validation_failed');
        $this->postJson('/api/auth/verify-code', ['code' => (int) $code])->assertStatus(422);

        $this->type(' '.substr($code, 0, 3).' '.substr($code, 3).' ', $secret)->assertOk();
    }

    public function test_five_wrong_tries_end_the_code_but_not_the_link(): void
    {
        $secret = $this->signUp();
        $code = $this->code();

        foreach ([4, 3, 2, 1] as $i => $left) {
            $answer = $this->type($this->wrong($code, $i + 1), $secret);
            $this->assertMatchesContract($answer, 'auth.verifyCode', 422, 'code_wrong');
            $answer->assertJsonPath('triesLeft', $left);
        }

        $this->assertMatchesContract($this->type($this->wrong($code, 9), $secret), 'auth.verifyCode', 410, 'code_ended');
        // The sixth, the right one: too late, however it's asked.
        $this->type($code, $secret)->assertStatus(410)->assertJsonPath('code', 'code_ended');
        $this->assertGuest();
        $this->assertNull(User::query()->where('email', 'ada@example.com')->value('email_verified_at'));

        $this->withCredentials()->withCookie('sa_signup', $secret)->postJson('/api/auth/verify', ['token' => $this->mail()->token])->assertOk()->assertJsonPath('data.methods.password', true);
    }

    public function test_a_fifth_try_that_is_right_is_right(): void
    {
        $secret = $this->signUp();

        foreach (range(1, 4) as $i) {
            $this->type($this->wrong($this->code(), $i), $secret)->assertStatus(422);
        }

        $this->type($this->code(), $secret)->assertOk();
    }

    public function test_asking_again_ends_the_old_code_and_starts_the_tries_over(): void
    {
        $secret = $this->signUp();
        $old = $this->code();

        foreach (range(1, 5) as $i) {
            $this->type($this->wrong($old, $i), $secret);
        }

        $this->travel(61)->seconds();
        $again = $this->resend('ada@example.com', $secret);
        $this->assertMatchesContract($again, 'auth.verification.resend', 202);
        $again->assertJsonPath('data.code', true);
        $new = $this->code();
        $this->assertNotSame($old, $new);

        $this->type($old, $secret)->assertStatus(422)->assertJsonPath('code', 'code_wrong')->assertJsonPath('triesLeft', 4);
        $this->type($new, $secret)->assertOk();
    }

    public function test_asking_again_when_nothing_is_sent_gives_no_more_tries_at_the_old_code(): void
    {
        $secret = $this->signUp();
        $code = $this->code();

        foreach (range(1, 5) as $i) {
            $this->type($this->wrong($code, $i), $secret);
        }

        // Within the minute no email goes, so the code is still the old one: its own count holds, though the answers start over.
        $this->resend('ada@example.com', $secret)->assertStatus(202);
        Mail::assertQueued(VerifyEmailAddress::class, 1);
        $this->type($code, $secret)->assertStatus(422)->assertJsonPath('triesLeft', 4);
        $this->assertGuest();
        // Nor does asking for another address.
        $this->resend('someone@example.com', $secret)->assertStatus(202);
        $this->type($code, $secret)->assertStatus(422);
        $this->assertGuest();
    }

    public function test_an_expired_code_says_so_only_to_who_has_it(): void
    {
        $secret = $this->signUp();
        $code = $this->code();
        $this->travel(25)->hours();

        $this->type($this->wrong($code), $secret)->assertStatus(422)->assertJsonPath('code', 'code_wrong');
        $this->type($code, $secret)->assertStatus(410)->assertJsonPath('code', 'code_ended');
        $this->assertGuest();
    }

    public function test_another_browser_cant_use_it(): void
    {
        $this->signUp();
        $code = $this->code();
        $theirs = $this->signUp('bea@example.com');

        $this->type($code, null)->assertStatus(410)->assertJsonPath('code', 'code_ended');
        $this->type($code, $theirs)->assertStatus(422);
        $this->type($code, 'made-up')->assertStatus(422);
        // Never by an address, nor an app's key.
        $this->defaultCookies = [];
        $this->postJson('/api/auth/verify-code', ['code' => $code, 'email' => 'ada@example.com', 'signupKey' => $theirs])->assertStatus(410);
        $this->assertGuest();
        $this->assertSame(0, User::query()->whereNotNull('email_verified_at')->count());
    }

    public function test_two_sign_ups_in_one_browser_the_last_one_counts(): void
    {
        $first = $this->signUp();
        $second = $this->signUp('bea@example.com');
        $this->assertNotSame($first, $second);

        // The browser holds the second's cookie now.
        $this->type($this->code(), $second)->assertStatus(422);
        $this->type($this->code('bea@example.com'), $second)->assertOk()->assertJsonPath('data.email', 'bea@example.com');
    }

    public function test_the_link_ends_the_code_and_the_code_ends_the_link(): void
    {
        $secret = $this->signUp();
        $this->withCredentials()->withCookie('sa_signup', $secret)->postJson('/api/auth/verify', ['token' => $this->mail()->token])->assertOk();

        $used = $this->type($this->code(), $secret);
        $this->assertMatchesContract($used, 'auth.verifyCode', 410, 'code_used');
        $this->assertGuest();

        $secret = $this->signUp('bea@example.com');
        $this->type($this->code('bea@example.com'), $secret)->assertOk();
        $this->withCredentials()->withCookie('sa_signup', $secret)->postJson('/api/auth/verify', ['token' => $this->mail('bea@example.com')->token])->assertStatus(410)->assertJsonPath('code', 'link_expired');
        $this->type($this->code('bea@example.com'), $secret)->assertStatus(410)->assertJsonPath('code', 'code_used');
    }

    public function test_a_link_opened_in_another_browser_first_leaves_the_code_used(): void
    {
        $secret = $this->signUp();
        $this->defaultCookies = [];
        $this->postJson('/api/auth/verify', ['token' => $this->mail()->token, 'confirm' => true])->assertOk()->assertJsonPath('data.methods.password', false);

        $this->type($this->code(), $secret)->assertStatus(410)->assertJsonPath('code', 'code_used');
        $this->assertGuest();
    }

    public function test_an_address_with_an_account_is_answered_just_the_same(): void
    {
        // One of each: with a password, with Google, signed up and never confirmed, suspended. And one with none.
        User::factory()->create(['email' => 'has@example.com']);
        User::factory()->create(['email' => 'google@example.com', 'password' => null])->forceFill(['google_id' => 'g-1'])->save();
        User::factory()->create(['email' => 'waiting@example.com', 'email_verified_at' => null]);
        User::factory()->create(['email' => 'gone@example.com'])->forceFill(['suspended_at' => now()])->save();
        $heard = [];

        foreach (['new@example.com', 'has@example.com', 'google@example.com', 'waiting@example.com', 'gone@example.com'] as $email) {
            $secret = $this->signUp($email);
            $answers = [];

            foreach (range(1, 7) as $i) {
                $answer = $this->type('000000', $secret);
                $answers[] = [$answer->status(), $answer->json()];
            }

            $again = $this->resend($email, $secret);
            $answers[] = [$again->status(), $again->json()];
            $after = $this->type('000000', $secret);
            $answers[] = [$after->status(), $after->json()];
            $heard[$email] = $answers;
        }

        foreach ($heard as $email => $answers) {
            $this->assertSame($heard['new@example.com'], $answers, $email);
        }

        $this->assertGuest();
        Mail::assertQueued(AlreadyHaveAnAccount::class, 4);
        Mail::assertQueued(VerifyEmailAddress::class, 1);
    }

    public function test_asking_for_someone_elses_address_tells_nothing_through_ones_own_code(): void
    {
        // Bea signed up and hasn't confirmed; Ada, with a code of her own, asks for Bea's again.
        $this->signUp('bea@example.com');
        $this->travel(61)->seconds();
        $secret = $this->signUp();
        $this->resend('bea@example.com', $secret)->assertStatus(202);

        // Ada's still works, as it would had there been no Bea.
        $this->type($this->code(), $secret)->assertOk()->assertJsonPath('data.email', 'ada@example.com');
    }

    public function test_a_code_never_opens_an_account_proven_another_way_since(): void
    {
        $secret = $this->signUp();
        $code = $this->code();
        // The inbox's owner proves it (an admin's change leaves the link's row, as here).
        User::query()->where('email', 'ada@example.com')->firstOrFail()->forceFill(['email_verified_at' => now()])->save();

        $this->type($code, $secret)->assertStatus(410)->assertJsonPath('code', 'code_used');
        $this->assertGuest();

        // Google with the same address: the unconfirmed sign-up goes, and its code with it.
        $secret = $this->signUp('bea@example.com');
        $code = $this->code('bea@example.com');
        UnconfirmedAccounts::release('bea@example.com');
        $this->type($code, $secret)->assertStatus(422)->assertJsonPath('code', 'code_wrong');
        $this->assertGuest();
    }

    public function test_a_suspended_account_is_refused(): void
    {
        $secret = $this->signUp();
        User::query()->where('email', 'ada@example.com')->firstOrFail()->forceFill(['suspended_at' => now()])->save();

        $this->type($this->code(), $secret)->assertStatus(403)->assertJsonPath('code', 'suspended');
        $this->assertGuest();
    }

    public function test_someone_too_young_gets_no_account_and_no_code(): void
    {
        $this->postJson('/api/auth/register', ['name' => 'Kid', 'email' => 'kid@example.com', 'password' => self::PASSWORD, 'birthMonth' => 1, 'birthYear' => (int) now()->year - 9, 'elapsedMs' => 45000, 'nickname' => ''])
            ->assertStatus(422)->assertJsonPath('code', 'too_young')->assertCookieMissing('sa_signup');
        Mail::assertNothingQueued();
    }

    public function test_the_code_replaces_whoever_was_signed_in(): void
    {
        $bea = User::factory()->create(['email' => 'bea@example.com']);
        $secret = $this->signUp();

        $this->actingAs($bea)->withCredentials()->withCookie('sa_signup', $secret)->postJson('/api/auth/verify-code', ['code' => $this->code()])->assertOk()->assertJsonPath('data.email', 'ada@example.com');
        $this->assertAuthenticatedAs(User::query()->where('email', 'ada@example.com')->firstOrFail());
    }

    public function test_the_route_is_limited(): void
    {
        config(['limits.sign-up-code.ip_minute.max' => 3]);
        app()->forgetInstance(Limits::class);

        foreach (range(1, 3) as $i) {
            $this->type('000000', "browser-{$i}")->assertStatus(422);
        }

        $this->assertMatchesContract($this->type('000000', 'browser-4'), 'auth.verifyCode', 429, 'rate_limited');
    }

    public function test_the_email_shows_the_code_over_the_link_in_both_its_parts_and_languages(): void
    {
        $this->signUp(with: ['name' => 'Ana <b>']);
        $mail = $this->mail();
        $code = $this->code();

        $mail->assertHasSubject("{$code} is your Stackapella code");
        $mail->assertSeeInOrderInHtml([$code, '/verify?token='.$mail->token], false);
        $mail->assertSeeInOrderInText([$code, '/verify?token='.$mail->token]);
        $mail->assertDontSeeInHtml('Ana <b>', false);
        $mail->assertSeeInText('Never give the code to anyone.');

        $spanish = (new VerifyEmailAddress($mail->token, 'Ana'))->withCode()->to('ada@example.com')->locale('es');
        $spanish->assertHasSubject("{$code} es tu código de Stackapella");
        $spanish->assertSeeInText('No le des el código a nadie.');
        $spanish->assertSeeInHtml('Escribe este código');

        // Kept nowhere: the database has the link's hash alone.
        $row = EmailToken::query()->firstOrFail();
        $this->assertStringNotContainsString($code, (string) json_encode($row->getAttributes()));
        $this->assertSame($code, SignUpCode::of($row->token_hash));
        config(['app.key' => 'base64:another']);
        $this->assertNotSame($code, SignUpCode::of($row->token_hash), 'without the app\'s key the database gives nothing');
    }

    public function test_only_a_browser_that_can_type_it_is_sent_one(): void
    {
        // An app, with its own key: the link, no code.
        $this->postJson('/api/auth/register', ['name' => 'Ada', 'email' => 'app@example.com', 'password' => self::PASSWORD, 'birthMonth' => 5, 'birthYear' => 1990, 'elapsedMs' => 45000, 'nickname' => '', 'signupKey' => str_repeat('k', 40)])
            ->assertStatus(202)->assertJsonPath('data.code', false)->assertCookieMissing('sa_signup');
        $this->mail('app@example.com')->assertHasSubject('Confirm your email for Stackapella');

        // Asked again from a browser that didn't sign up: the same.
        $this->signUp();
        $this->travel(61)->seconds();
        $this->resend('ada@example.com', null)->assertStatus(202)->assertJsonPath('data.code', false);
        $this->mail()->assertHasSubject('Confirm your email for Stackapella');
        $this->mail()->assertSeeInText('This link works for 24 hours.');
    }

    public function test_the_code_is_in_no_log_and_no_record(): void
    {
        $logged = [];
        Event::listen(MessageLogged::class, function (MessageLogged $event) use (&$logged): void {
            $logged[] = $event->message.json_encode(array_map(strval(...), array_filter($event->context, is_scalar(...))));
        });
        $secret = $this->signUp();
        $code = $this->code();
        $wrong = $this->wrong($code);
        $this->type($wrong, $secret)->assertStatus(422);
        $this->type($code, $secret)->assertOk();

        $kept = implode("\n", $logged).json_encode(SecurityEvent::query()->get()->toArray()).json_encode(AuditLog::query()->get()->toArray()).json_encode(DB::table('cache')->get(['key', 'value']));

        foreach ([$code, $wrong] as $digits) {
            $this->assertDoesNotMatchRegularExpression('/(?<!\d)'.$digits.'(?!\d)/', $kept);
        }

        // Counted where nothing but the server can start it over.
        $this->assertGreaterThan(0, DB::table('cache')->where('key', 'like', '%sign-up-code:%')->count());
    }
}
