<?php

declare(strict_types=1);

namespace App\Listeners;

use App\Actions\Requests\SongReadyEmail;
use App\Mail\Account\NextPartReady;
use App\Mail\Account\SongReady;
use App\Support\FirstSong\PartEmails;
use App\Support\Mail\MailKinds;
use App\Support\Mail\MailPreferences;
use App\Support\Mail\MailUnsubscribe;
use Illuminate\Mail\Events\MessageSending;
use LogicException;
use Symfony\Component\Mime\Address;

/**
 * The one check every email passes as it goes, queued or not, whichever code sent it (Hillel, 2026-12-06: "Make sure
 * we don't email them any more"): an email a person turned off, or one to an address that unsubscribed, isn't sent
 * (false stops it). One that goes gets List-Unsubscribe and List-Unsubscribe-Post (RFC 8058) pointing at its own
 * signed link, unless it brought its own. Email to the admins passes untouched. "Your next part is ready", the one email
 * that comes more than once, goes only as PartEmails lets it: to whoever tapped for it, three at most, ever. "Your song is
 * ready" goes only as SongReadyEmail lets it: to whoever asked for the song, once. News goes only to whoever turned it on.
 */
final class MailOptOut
{
    public function handle(MessageSending $event): bool
    {
        $kind = $this->kind($event->data);

        if ($kind === MailKinds::ADMIN) {
            return true;
        }

        $to = array_map(static fn (Address $a): string => $a->getAddress(), $event->message->getTo());

        // News goes to one person at a time, so nobody else's yes, copy or blind copy carries it to them.
        if ($kind === MailKinds::NEWS && (count($to) !== 1 || $event->message->getCc() !== [] || $event->message->getBcc() !== [])) {
            return false;
        }

        foreach ($to as $address) {
            if (! MailPreferences::allows($address, $kind)) {
                return false;
            }
        }

        if (($event->data['__laravel_mailable'] ?? null) === NextPartReady::class
            && (count($to) !== 1 || ! app(PartEmails::class)->go((int) ($event->data['userId'] ?? 0), (int) ($event->data['number'] ?? 0), $to[0]))) {
            return false;
        }

        if (($event->data['__laravel_mailable'] ?? null) === SongReady::class
            && (count($to) !== 1 || ! app(SongReadyEmail::class)->go((int) ($event->data['requestId'] ?? 0), $to[0]))) {
            return false;
        }

        $headers = $event->message->getHeaders();

        if (count($to) === 1 && ! $headers->has('List-Unsubscribe')) {
            $headers->addTextHeader('List-Unsubscribe', '<'.MailUnsubscribe::url($to[0], $kind).'>');
            $headers->addTextHeader('List-Unsubscribe-Post', 'List-Unsubscribe=One-Click');
        }

        return true;
    }

    /**
     * The email's kind, from the class that sent it: a mailable by MailKinds, a notification to the admins as admin.
     * An unnamed one is reported (a test catches it first) and counts as unasked.
     *
     * @param  array<string, mixed>  $data
     */
    private function kind(array $data): string
    {
        $notification = $data['__laravel_notification'] ?? null;

        if (is_string($notification) && str_starts_with($notification, 'App\\Notifications\\Admin\\')) {
            return MailKinds::ADMIN;
        }

        $mailable = $data['__laravel_mailable'] ?? null;

        if (! is_string($mailable) || ! MailKinds::known($mailable)) {
            report(new LogicException('An email with no kind in MailKinds: '.(is_string($mailable) ? $mailable : (is_string($notification) ? $notification : 'unknown'))));
        }

        return MailKinds::of(is_string($mailable) ? $mailable : '');
    }
}
