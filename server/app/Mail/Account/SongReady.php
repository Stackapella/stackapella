<?php

declare(strict_types=1);

namespace App\Mail\Account;

use App\Support\Http\Hosts;
use Illuminate\Mail\Mailables\Address;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

/**
 * "Your song is ready" (Hillel, 2026-12-08): one email, once, to whoever asked for the song, when Hillel chooses to send
 * it. A plain note, from Stackapella, with no one's name: text only, the song's own address, nothing tracked; a reply
 * reaches our contact address.
 * App\Actions\Requests\SongReadyEmail sends it, and lets each out once as the mailer sends it.
 */
final class SongReady extends AccountMail
{
    public function __construct(public readonly int $requestId, public readonly string $personName, public readonly string $song, public readonly string $songId) {}

    protected function key(): string
    {
        return 'song_ready';
    }

    protected function url(): string
    {
        return Hosts::appLink('/t/'.$this->songId);
    }

    protected function name(): ?string
    {
        $first = trim((string) strtok(trim($this->personName), ' '));

        return $first !== '' ? $first : null;
    }

    public function envelope(): Envelope
    {
        return new Envelope(subject: $this->subjectLine(), replyTo: [new Address((string) config('site.contact_email'))]);
    }

    public function subjectLine(): string
    {
        return (string) __('account.mail.song_ready.subject', ['song' => $this->song]);
    }

    /** The note itself, without the footer: what Admin shows before it's sent. */
    public function letter(): string
    {
        $name = $this->name();

        return implode("\n\n", [
            $name !== null ? (string) __('account.mail.hello', ['name' => $name]) : (string) __('account.mail.hello_plain'),
            (string) __('account.mail.song_ready.body', ['song' => $this->song])."\n".$this->url(),
            (string) __('account.mail.song_ready.thanks'),
            (string) __('account.mail.song_ready.from'),
        ]);
    }

    public function content(): Content
    {
        return new Content(text: 'emails.song-ready-text', with: [
            'body' => $this->letter(),
            'sentTo' => $this->recipient(),
            'because' => $this->because(),
            'optOut' => $this->optOut(),
            'postal' => (string) config('mail.mudeo.postal_address'),
        ]);
    }
}
