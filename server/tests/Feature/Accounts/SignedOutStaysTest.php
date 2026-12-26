<?php

declare(strict_types=1);

namespace Tests\Feature\Accounts;

use App\Models\User;
use App\Support\Admin\AdminGate;
use App\Support\Admin\SecondFactor;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cookie;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * Signed out stays signed out: an answer still on its way as someone signs out sets its cookies after
 * the sign-out's, and mustn't bring them back. A browser is an array of cookies here, as the answers
 * set them, so an answer can also come late.
 */
final class SignedOutStaysTest extends TestCase
{
    use RefreshDatabase;

    private const MAC = 'Mozilla/5.0 (Macintosh) Safari/605.1.15';

    protected function setUp(): void
    {
        parent::setUp();
        Mail::fake();
        // As in production: a session is a row.
        config(['session.driver' => 'database']);
    }

    public function test_signing_out_ends_the_sessions_opened_beside_this_one(): void
    {
        $ben = $this->person('ben@example.com');
        $browser = $this->signedIn($ben);
        // The session has run out. The app's first requests go together, each with only the sign-in cookie: a session each.
        $asleep = $this->only($browser, 'remember_');
        $one = $this->after($asleep, $this->ask('GET', '/api/account', $asleep)->assertOk());
        $late = $this->ask('GET', '/api/usage', $asleep)->assertOk();
        $this->assertNotSame($one[$this->cookie()], $this->after($asleep, $late)[$this->cookie()]);

        $out = $this->after($one, $this->ask('POST', '/api/auth/sign-out', $one)->assertNoContent());
        $this->ask('GET', '/api/account', $out)->assertUnauthorized();
        // The other one's answer comes now, with its session.
        $this->ask('GET', '/api/account', [...$out, ...$this->only($this->after([], $late), $this->cookie())])->assertUnauthorized();
        $this->assertSame(0, DB::table('sessions')->where('user_id', $ben->id)->count());
    }

    /**
     * What the server alone can't do, and why the app lets every answer in before it signs out (js/request-line.js): the token is the
     * same on all of their devices, so the cookie itself stays good.
     */
    public function test_a_late_answer_to_a_visit_restored_by_the_sign_in_cookie_brings_that_cookie_too(): void
    {
        $asleep = $this->only($this->signedIn($this->person('ben@example.com')), 'remember_');
        $late = $this->after([], $this->ask('GET', '/api/usage', $asleep)->assertOk());
        $this->assertNotSame([], $this->only($late, 'remember_'));

        // A visit whose session is still there brings nothing that outlives it.
        $awake = $this->after($asleep, $this->ask('GET', '/api/account', $asleep)->assertOk());
        $this->assertSame([], $this->only($this->after([], $this->ask('GET', '/api/usage', $awake)->assertOk()), 'remember_'));
    }

    public function test_what_goes_by_itself_as_a_page_is_left_never_sets_a_cookie_that_signs_in(): void
    {
        $browser = $this->signedIn($this->person('ben@example.com'));

        foreach (['/api/counts' => ['events' => [['kind' => 'app_open']], 'signedIn' => true], '/api/live/beat' => ['area' => 'app', 'page' => 'home'], '/log/errors' => []] as $path => $body) {
            foreach ([$browser, $this->only($browser, 'remember_')] as $cookies) {
                $answer = $this->after([], $this->ask('POST', $path, $cookies, $body)->assertNoContent());
                $this->assertSame([], [...$this->only($answer, 'remember_'), ...$this->only($answer, $this->cookie())], $path);
            }
        }
    }

    public function test_their_other_devices_stay_signed_in_and_one_just_like_this_is_back_by_its_own_cookie(): void
    {
        $ben = $this->person('ben@example.com');
        $here = $this->signedIn($ben);
        $phone = $this->signedIn($ben, agent: 'Mozilla/5.0 (iPhone) Safari/604.1');
        $away = $this->signedIn($ben, ip: '203.0.113.9');
        $twin = $this->signedIn($ben);
        $kim = $this->signedIn($this->person('kim@example.com'));
        $token = $ben->refresh()->remember_token;

        $this->ask('POST', '/api/auth/sign-out', $here)->assertNoContent();

        // Another browser line, another address, and someone else here: untouched, each session the one it was.
        foreach ([$phone, $away, $kim] as $browser) {
            $this->ask('GET', '/api/account', $this->only($browser, $this->cookie()))->assertOk();
        }
        // One like this in both: its session went, and its own sign-in cookie signs it in again.
        $this->ask('GET', '/api/account', $this->only($twin, $this->cookie()))->assertUnauthorized();
        $back = $this->after($twin, $this->ask('GET', '/api/account', $twin)->assertOk()->assertJsonPath('data.email', 'ben@example.com'));
        $this->ask('GET', '/api/account', $this->only($back, $this->cookie()))->assertOk();
        $this->assertSame($token, $ben->refresh()->remember_token);
        // It's asked to sign in again before a sensitive change, as after any session that ran out.
        $this->ask('DELETE', '/api/account', $back)->assertForbidden()->assertJsonPath('code', 'recent_sign_in_required');
        $this->assertNotNull($ben->fresh());
    }

    public function test_an_admin_signed_out_beside_this_browser_is_their_account_again_but_not_yet_the_admin(): void
    {
        $admin = User::factory()->withPassword()->admin()->create();
        app(SecondFactor::class)->enableTotp($admin, app(SecondFactor::class)->newTotpSecret());
        $here = $this->signedIn($admin);
        // The same person in a browser just like it, past Google and the second factor, and in sudo.
        $twin = $this->signedIn($admin);
        $session = $this->app['session']->driver();
        $session->put([...$this->adminSession($admin), AdminGate::SESSION_UA => AdminGate::userAgentHash(self::MAC)]);
        $session->save();
        $this->assertNotNull($this->ask('GET', '/api/admin/me', $twin)->assertOk()->json('data.sudoUntil'));

        // Signed out here, by the admin's own button.
        $this->ask('POST', '/admin/sign-out', $here)->assertRedirect();

        $back = $this->after($twin, $this->ask('GET', '/api/account', $twin)->assertOk());
        $this->ask('GET', '/api/admin/me', $back)->assertForbidden()->assertJsonPath('code', 'not_admin');
        $this->ask('PUT', '/api/admin/flags/signups', $back)->assertForbidden();
    }

    private function person(string $email): User
    {
        return User::factory()->withPassword()->create(['email' => $email]);
    }

    /** @return array<string, string> */
    private function signedIn(User $user, string $agent = self::MAC, string $ip = '127.0.0.1'): array
    {
        return $this->after([], $this->ask('POST', '/api/auth/sign-in', [], ['email' => $user->email, 'password' => 'a-fine-long-passphrase-42'], $agent, $ip)->assertOk());
    }

    /**
     * @param  array<string, string>  $cookies
     * @param  array<string, mixed>  $body
     */
    private function ask(string $method, string $uri, array $cookies, array $body = [], string $agent = self::MAC, string $ip = '127.0.0.1'): TestResponse
    {
        // Each request on its own, as each is on the server: nobody known, and the session read from its row.
        Auth::forgetGuards();
        $this->app['session']->forgetDrivers();
        $this->app->forgetInstance('session.store');
        $this->app->forgetInstance('auth.driver');
        Cookie::flushQueuedCookies();
        $this->defaultCookies = [];
        $this->unencryptedCookies = $cookies; // as the answers set them: already encrypted

        return $this->withCredentials()->withServerVariables(['REMOTE_ADDR' => $ip])->json($method, $uri, $body, ['User-Agent' => $agent]);
    }

    /**
     * The browser once this answer is in.
     *
     * @param  array<string, string>  $cookies
     * @return array<string, string>
     */
    private function after(array $cookies, TestResponse $answer): array
    {
        foreach ($answer->headers->getCookies() as $cookie) {
            if ($cookie->isCleared()) {
                unset($cookies[$cookie->getName()]);
            } else {
                $cookies[$cookie->getName()] = (string) $cookie->getValue();
            }
        }

        return $cookies;
    }

    /**
     * @param  array<string, string>  $cookies
     * @return array<string, string>
     */
    private function only(array $cookies, string $start): array
    {
        return array_filter($cookies, static fn (string $name): bool => str_starts_with($name, $start), ARRAY_FILTER_USE_KEY);
    }

    private function cookie(): string
    {
        return (string) config('session.cookie');
    }
}
