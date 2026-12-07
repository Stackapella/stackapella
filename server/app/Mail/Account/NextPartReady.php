<?php

declare(strict_types=1);

namespace App\Mail\Account;

use App\Support\Http\Hosts;
use Illuminate\Mail\Mailables\Envelope;

/**
 * "Your next part is ready" (docs/first-song-plan.md): only to someone who tapped "Email me when my next part is ready",
 * three at most, ever. App\Support\FirstSong\PartEmails sends it, and lets each out once as the mailer sends it.
 */
final class NextPartReady extends AccountMail
{
    /**
     * @param  int  $number  which of the account's three it is
     * @param  int  $sung  how many parts they've sung
     * @param  string  $part  the next: tune, low or high, or a library song's own part name
     * @param  string|null  $song  a library song's title; null for the first line of Amazing Grace
     * @param  bool  $last  whether that part is the last
     */
    public function __construct(public readonly int $userId, public readonly int $number, public readonly string $personName, public readonly int $sung, public readonly string $part, public readonly ?string $song = null, public readonly bool $last = false) {}

    protected function key(): string
    {
        return 'next_part.'.($this->song === null ? $this->part : match (true) {
            $this->last => 'song_last',
            $this->sung === 1 => 'song_1',
            $this->sung === 2 => 'song_2',
            default => 'song_more',
        });
    }

    /** @return array{part: string, song: string} */
    private function words(): array
    {
        return ['part' => $this->part, 'song' => (string) $this->song];
    }

    public function envelope(): Envelope
    {
        return new Envelope(subject: (string) __('account.mail.'.$this->key().'.subject', $this->words()));
    }

    protected function lines(): array
    {
        return [(string) __('account.mail.'.$this->key().'.body', $this->words())];
    }

    /** Home, which leads with the next part. */
    protected function url(): string
    {
        return Hosts::appLink('/?ref=part-email');
    }

    protected function name(): string
    {
        return $this->personName;
    }

    protected function note(): array
    {
        return ['lead' => (string) __('account.mail.next_part.note_lead'), 'text' => (string) __('account.mail.next_part.note')];
    }

    protected function because(): string
    {
        return (string) __('account.mail.next_part.because');
    }
}
