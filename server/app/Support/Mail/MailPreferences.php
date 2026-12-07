<?php

declare(strict_types=1);

namespace App\Support\Mail;

use App\Models\EmailSuppression;
use App\Models\User;
use App\Support\FirstSong\PartEmails;

/**
 * Which emails a person turned off (users.emails_off, a list of MailKinds::OFFABLE), and whether one may go to an
 * address. The choir and ideas switches that came first (choir_email, idea_emails) are kept in step, as their own
 * senders read them. An address with no account that unsubscribed is an EmailSuppression with the reason
 * "unsubscribed": it stops all but what it asks for.
 */
final class MailPreferences
{
    public const UNSUBSCRIBED = 'unsubscribed';

    /**
     * The kinds turned off. Choir and ideas are their own columns' (choir_email, idea_emails: their senders and older
     * clients write them), the rest emails_off's.
     *
     * @return list<string>
     */
    public static function off(User $user): array
    {
        $attributes = $user->getAttributes();
        $list = json_decode((string) ($attributes['emails_off'] ?? '[]'), true);
        $off = is_array($list) ? array_intersect(MailKinds::OFFABLE, $list) : [];

        foreach (['choir' => 'choir_email', 'ideas' => 'idea_emails'] as $kind => $column) {
            if (array_key_exists($column, $attributes)) {
                $off = array_diff($off, [$kind]);
                $off = $attributes[$column] ? $off : [...$off, $kind];
            }
        }

        return array_values(array_intersect(MailKinds::OFFABLE, $off));
    }

    /**
     * Every kind a switch, true while it comes (account.show's `emails`).
     *
     * @return array<string, bool>
     */
    public static function view(User $user): array
    {
        $off = self::off($user);
        $view = [];

        foreach (MailKinds::OFFABLE as $kind) {
            $view[self::field($kind)] = ! in_array($kind, $off, true);
        }

        return $view;
    }

    /**
     * Turn kinds on or off (Settings, or the footer's link; MailKinds::ALL is every offable one).
     *
     * @param  array<string, bool>  $on  kind => whether it comes
     */
    public static function set(User $user, array $on): void
    {
        $off = self::off($user);

        foreach ($on as $kind => $comes) {
            $kinds = $kind === MailKinds::ALL ? MailKinds::OFFABLE : (MailKinds::offable($kind) ? [$kind] : []);
            $off = $comes ? array_diff($off, $kinds) : [...$off, ...$kinds];
        }

        $off = array_values(array_intersect(MailKinds::OFFABLE, array_unique($off)));
        $user->forceFill([
            'emails_off' => $off === [] ? null : $off,
            'choir_email' => ! in_array('choir', $off, true),
            'idea_emails' => ! in_array('ideas', $off, true),
        ])->save();

        // "Your next part is ready" comes as lesson emails: off, it's stopped for good, until they tap for it again.
        if (in_array('lessons', $off, true)) {
            PartEmails::stop($user);
        }
    }

    /** Whether everything they didn't ask for is off. */
    public static function allOff(User $user): bool
    {
        return array_diff(MailKinds::OFFABLE, self::off($user)) === [];
    }

    /**
     * May an email of this kind go to this address? Asked-for and admin email always; an offable kind unless its
     * account turned it off; a list or outreach email unless the address unsubscribed or its account turned all off.
     */
    public static function allows(string $address, string $kind): bool
    {
        if ($kind === MailKinds::ASKED || $kind === MailKinds::ADMIN) {
            return true;
        }

        if (self::unsubscribed($address)) {
            return false;
        }

        $user = User::query()->where('email', $address)->first();

        if ($user === null) {
            return true;
        }

        return MailKinds::offable($kind) ? ! in_array($kind, self::off($user), true) : ! self::allOff($user);
    }

    /** An address with no account said stop (the footer's link on an outreach or invite email); a bounce stays a bounce. */
    public static function unsubscribe(string $address): void
    {
        if (! EmailSuppression::query()->where('email', strtolower(trim($address)))->exists()) {
            EmailSuppression::record($address, self::UNSUBSCRIBED);
        }
    }

    /** Unsubscribed, bounced or complained: nothing it didn't ask for goes there. */
    public static function unsubscribed(string $address): bool
    {
        return EmailSuppression::query()->where('email', strtolower(trim($address)))->exists();
    }

    /** sign_in => signIn: account.show's and account.update's field for a kind. */
    public static function field(string $kind): string
    {
        return lcfirst(str_replace('_', '', ucwords($kind, '_')));
    }
}
