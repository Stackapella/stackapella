<?php

declare(strict_types=1);

namespace App\Support\Mail;

use App\Models\User;
use App\Support\Http\Hosts;
use App\Support\Ids;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\URL;
use Throwable;

/**
 * Every email's own way out: a signed link that needs no sign-in (the footer's, and List-Unsubscribe's one click,
 * RFC 8058). An account's link names the account; an address with no account carries the address encrypted, so the
 * link shows nothing about who it's for. Its kind is the email's (MailKinds), or MailKinds::ALL for one they asked for.
 */
final class MailUnsubscribe
{
    /** An address's token's mark: a sqid has no hyphen. */
    private const ADDRESS = 'to-';

    public static function url(string $address, string $kind): string
    {
        $kind = MailKinds::offable($kind) ? $kind : MailKinds::ALL;
        $user = User::query()->where('email', $address)->first(['id']);
        $who = $user !== null ? Ids::encode($user->id) : self::ADDRESS.rtrim(strtr(Crypt::encryptString(strtolower(trim($address))), '+/', '-_'), '=');

        return Hosts::public(URL::signedRoute('mail.unsubscribe', ['kind' => $kind, 'who' => $who], absolute: false));
    }

    /**
     * Who a link is for: an account, an address with no account, or nobody (gone since, or unreadable).
     *
     * @return array{user: User|null, address: string|null}
     */
    public static function who(string $who): array
    {
        if (str_starts_with($who, self::ADDRESS)) {
            try {
                $token = strtr(substr($who, strlen(self::ADDRESS)), '-_', '+/');
                $address = Crypt::decryptString($token.str_repeat('=', (4 - strlen($token) % 4) % 4));
            } catch (Throwable) {
                return ['user' => null, 'address' => null];
            }

            return ['user' => User::query()->where('email', $address)->first(), 'address' => $address];
        }

        return ['user' => User::query()->find(Ids::decode($who) ?? 0), 'address' => null];
    }
}
