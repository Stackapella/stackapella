<?php

declare(strict_types=1);

namespace Tests\Feature\Accounts;

use App\Mail\Account\VerifyEmailAddress;
use App\Models\EmailToken;
use App\Models\User;
use App\Support\Accounts\EmailTokens;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

/**
 * A verification link opened in a new tab lands on the lesson the sign-up came from: auth.register and
 * auth.verification.resend take `intended`, checked by IntendedUrl::app and kept with the link, and auth.verify
 * answers it (`/` when none was kept).
 */
final class VerifyIntendedTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Mail::fake();
    }

    /**
     * @param  array<string, mixed>  $with
     * @return array<string, mixed>
     */
    private function form(string $email, array $with = []): array
    {
        return ['name' => 'Ada Lovelace', 'email' => $email, 'password' => 'a-fine-long-passphrase-42', 'birthMonth' => 5, 'birthYear' => 1990, 'elapsedMs' => 45000, 'nickname' => '', ...$with];
    }

    /** The newest verification link mailed to the address. */
    private function token(string $email): string
    {
        $token = null;
        Mail::assertQueued(VerifyEmailAddress::class, function (VerifyEmailAddress $mail) use ($email, &$token): bool {
            if ($mail->hasTo($email)) {
                $token = $mail->token;
            }

            return true;
        });

        return (string) $token;
    }

    private function kept(string $email): ?string
    {
        $value = EmailToken::query()->where('email', $email)->where('purpose', EmailToken::VERIFY)->whereNull('used_at')->latest('id')->value('intended');

        return is_string($value) ? $value : null;
    }

    public function test_the_sign_up_lesson_is_kept_with_the_link_and_answered_by_verify(): void
    {
        $response = $this->postJson('/api/auth/register', $this->form('ada@example.com', ['intended' => '/learn/1-match?step=2']));

        $this->assertMatchesContract($response, 'auth.register', 202);
        $this->assertSame('/learn/1-match?step=2', $this->kept('ada@example.com'));

        $verified = $this->withCredentials()->withCookie('sa_signup', (string) $response->getCookie('sa_signup')?->getValue())->postJson('/api/auth/verify', ['token' => $this->token('ada@example.com')]);

        $this->assertMatchesContract($verified, 'auth.verify', 200);
        $verified->assertJsonPath('intended', '/learn/1-match?step=2')->assertJsonPath('data.emailVerified', true)->assertJsonPath('data.methods.password', true);
    }

    public function test_a_sign_up_with_none_answers_home(): void
    {
        $response = $this->postJson('/api/auth/register', $this->form('bea@example.com'))->assertStatus(202);
        $this->assertNull($this->kept('bea@example.com'));

        $verified = $this->withCredentials()->withCookie('sa_signup', (string) $response->getCookie('sa_signup')?->getValue())->postJson('/api/auth/verify', ['token' => $this->token('bea@example.com')]);

        $this->assertMatchesContract($verified, 'auth.verify', 200);
        $verified->assertJsonPath('intended', '/');
    }

    public function test_the_fresh_start_path_still_answers_the_kept_path(): void
    {
        $this->postJson('/api/auth/register', $this->form('cy@example.com', ['intended' => '/learn/2-hold']))->assertStatus(202);
        $token = $this->token('cy@example.com');

        // Opened in another browser: confirmed, then a fresh start, and still the lesson.
        $this->postJson('/api/auth/verify', ['token' => $token])->assertStatus(409);
        $verified = $this->postJson('/api/auth/verify', ['token' => $token, 'confirm' => true]);

        $this->assertMatchesContract($verified, 'auth.verify', 200);
        $verified->assertJsonPath('intended', '/learn/2-hold')->assertJsonPath('data.methods.password', false);
    }

    public function test_the_resend_keeps_its_own_path_with_the_new_link(): void
    {
        $response = $this->postJson('/api/auth/register', $this->form('di@example.com', ['intended' => '/learn/1-match']))->assertStatus(202);
        $cookie = (string) $response->getCookie('sa_signup')?->getValue();

        // Past the address's one-a-minute cap.
        $this->travel(2)->minutes();
        $resent = $this->withCredentials()->withCookie('sa_signup', $cookie)->postJson('/api/auth/verification', ['email' => 'di@example.com', 'intended' => '/songs/amazing-grace']);

        $this->assertMatchesContract($resent, 'auth.verification.resend', 202);
        $this->assertSame('/songs/amazing-grace', $this->kept('di@example.com'));
        $this->withCredentials()->withCookie('sa_signup', $cookie)->postJson('/api/auth/verify', ['token' => $this->token('di@example.com')])->assertOk()->assertJsonPath('intended', '/songs/amazing-grace');

        // A resend without one keeps none: the new link goes Home.
        $user = User::factory()->create(['email' => 'eve@example.com', 'email_verified_at' => null]);
        $this->postJson('/api/auth/verification', ['email' => $user->email])->assertStatus(202);
        $this->assertNull($this->kept('eve@example.com'));
    }

    public function test_anything_that_isnt_a_path_in_the_app_is_kept_as_home(): void
    {
        $refused = ['//evil.example.com/learn', 'https://evil.example.com/learn', '/api/auth/me', '/auth/verify', '/dev/x', '/learn\\evil', "/learn/1\nmatch", "/learn/\x7f", '/'.str_repeat('a', 2000), 'learn/1-match', '/'];

        // Through the link's issuer (the sign-up's own limit is 5 an hour): each one kept as none, so `/`.
        $user = User::factory()->create(['email_verified_at' => null]);

        foreach ($refused as $intended) {
            app(EmailTokens::class)->issue($user, EmailToken::VERIFY, (string) $user->email, 24, intended: $intended);

            $this->assertNull($this->kept((string) $user->email), 'Refused: '.json_encode($intended));
        }

        // And through the sign-up itself.
        $this->postJson('/api/auth/register', $this->form('fay@example.com', ['intended' => 'https://evil.example.com/learn']))->assertStatus(202);
        $this->assertNull($this->kept('fay@example.com'));

        // Too long to be anything: a 422, as any field past its cap.
        $this->postJson('/api/auth/register', $this->form('long@example.com', ['intended' => '/'.str_repeat('a', 8000)]))->assertStatus(422);
    }

    public function test_links_made_before_have_none(): void
    {
        $this->assertTrue(Schema::hasColumn('email_tokens', 'intended'));
        $row = EmailToken::factory()->create();

        // Run again over existing rows: nothing changes.
        (require database_path('migrations/2026_11_26_100000_add_intended_to_email_tokens.php'))->up();

        $this->assertNull($row->fresh()?->intended);
    }
}
