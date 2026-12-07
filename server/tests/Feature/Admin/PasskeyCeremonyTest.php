<?php

declare(strict_types=1);

namespace Tests\Feature\Admin;

use App\Models\User;
use App\Support\Admin\SecondFactor;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use OpenSSLAsymmetricKey;
use Tests\TestCase;

/**
 * A whole passkey, as an admin's device makes one: saved, then used for the second factor. A software key stands in for
 * the device, so an update to the passkey libraries that would lock the admins out fails here.
 */
final class PasskeyCeremonyTest extends TestCase
{
    use RefreshDatabase;

    private OpenSSLAsymmetricKey $key;

    private string $id = '';

    private string $userHandle = '';

    protected function setUp(): void
    {
        parent::setUp();
        Notification::fake();
        $key = openssl_pkey_new(['private_key_type' => OPENSSL_KEYTYPE_EC, 'curve_name' => 'prime256v1', 'private_key_bits' => 2048]);
        $this->assertInstanceOf(OpenSSLAsymmetricKey::class, $key);
        $this->key = $key;
        $this->id = random_bytes(32);
    }

    private static function b64(string $bytes): string
    {
        return rtrim(strtr(base64_encode($bytes), '+/', '-_'), '=');
    }

    /** CBOR bytes, with their length. */
    private static function bytes(string $bytes): string
    {
        return (strlen($bytes) < 256 ? "\x58".chr(strlen($bytes)) : "\x59".pack('n', strlen($bytes))).$bytes;
    }

    private function clientData(string $type, string $challenge, ?string $origin = null): string
    {
        return (string) json_encode(['type' => $type, 'challenge' => $challenge, 'origin' => $origin ?? config('passkeys.allowed_origins')[0], 'crossOrigin' => false], JSON_UNESCAPED_SLASHES);
    }

    /** Who it's for, what the person did (present and verified), and how often it's been used. */
    private static function authenticator(int $flags, int $count): string
    {
        return hash('sha256', (string) config('passkeys.relying_party_id'), true).chr($flags).pack('N', $count);
    }

    /** @return array<string, mixed> */
    private function made(): array
    {
        $options = $this->getJson('/admin/second-factor/passkey/options')->assertOk()->json('options');
        $this->userHandle = (string) $options['user']['id'];
        $point = openssl_pkey_get_details($this->key)['ec'] ?? [];
        $public = "\xa5\x01\x02\x03\x26\x20\x01\x21".self::bytes(str_pad($point['x'], 32, "\0", STR_PAD_LEFT))."\x22".self::bytes(str_pad($point['y'], 32, "\0", STR_PAD_LEFT));
        $data = self::authenticator(0x45, 0).str_repeat("\0", 16).pack('n', strlen($this->id)).$this->id.$public;
        $object = "\xa3\x63fmt\x64none\x67attStmt\xa0\x68authData".self::bytes($data);

        return ['id' => self::b64($this->id), 'rawId' => self::b64($this->id), 'type' => 'public-key', 'clientExtensionResults' => [], 'response' => ['clientDataJSON' => self::b64($this->clientData('webauthn.create', (string) $options['challenge'])), 'attestationObject' => self::b64($object), 'transports' => ['internal']]];
    }

    /** @return array<string, mixed> */
    private function used(?OpenSSLAsymmetricKey $key = null, ?string $origin = null): array
    {
        $client = $this->clientData('webauthn.get', (string) $this->getJson('/admin/second-factor/challenge/options')->assertOk()->json('options.challenge'), $origin);
        $data = self::authenticator(0x05, 1);
        $this->assertTrue(openssl_sign($data.hash('sha256', $client, true), $signature, $key ?? $this->key, OPENSSL_ALGO_SHA256));

        return ['id' => self::b64($this->id), 'rawId' => self::b64($this->id), 'type' => 'public-key', 'clientExtensionResults' => [], 'response' => ['clientDataJSON' => self::b64($client), 'authenticatorData' => self::b64($data), 'signature' => self::b64($signature), 'userHandle' => $this->userHandle]];
    }

    private function signedIn(User $admin): void
    {
        $this->flushSession();
        $this->actingAs($admin->fresh() ?? $admin)->withSession($this->adminSession($admin, secondFactorPassed: false));
    }

    public function test_a_passkey_is_saved_and_then_passes_the_second_factor(): void
    {
        $admin = User::factory()->admin()->create();
        $this->signedIn($admin);

        $this->postJson('/admin/second-factor/passkey', ['credential' => $this->made()])->assertOk()->assertJsonStructure(['redirect']);
        $this->assertSame(1, $admin->passkeys()->count());

        $this->signedIn($admin);
        $this->assertFalse(app(SecondFactor::class)->passedThisSession(session()->driver(), $admin));
        $this->postJson('/admin/second-factor/challenge/passkey', ['credential' => $this->used()])->assertOk()->assertJsonStructure(['redirect']);
        $this->assertTrue(app(SecondFactor::class)->passedThisSession(session()->driver(), $admin));
    }

    public function test_another_key_or_another_site_never_passes(): void
    {
        $admin = User::factory()->admin()->create();
        $this->signedIn($admin);
        $this->postJson('/admin/second-factor/passkey', ['credential' => $this->made()])->assertOk();
        $other = openssl_pkey_new(['private_key_type' => OPENSSL_KEYTYPE_EC, 'curve_name' => 'prime256v1', 'private_key_bits' => 2048]);
        $this->assertInstanceOf(OpenSSLAsymmetricKey::class, $other);

        foreach ([[$other, null], [null, 'https://stackapella.example']] as [$key, $origin]) {
            $this->signedIn($admin);
            $this->postJson('/admin/second-factor/challenge/passkey', ['credential' => $this->used($key, $origin)])->assertStatus(422);
            $this->assertFalse(app(SecondFactor::class)->passedThisSession(session()->driver(), $admin));
        }
    }
}
