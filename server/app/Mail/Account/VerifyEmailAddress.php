<?php

declare(strict_types=1);

namespace App\Mail\Account;

use App\Models\User;
use App\Support\Accounts\SignUpCode;
use App\Support\Flags;
use App\Support\Http\Hosts;
use App\Support\Mail\Bold;
use App\Support\Mail\CalendarLinks;
use App\Support\Mail\NextLesson;
use Illuminate\Mail\Mailables\Envelope;

/**
 * The verification link, sent when someone makes an account with a password (or asks again).
 */
final class VerifyEmailAddress extends AccountMail
{
    /** @param  list<string>  $doneLessons  the free course's lessons the device finished before it had an account */
    public function __construct(public readonly string $token, public readonly string $personName, public readonly array $doneLessons = []) {}

    /**
     * Whether it carries the six digits too (SignUpCode): a web sign-up, whose own page takes them. Not a constructor argument,
     * so an email queued before this was here still opens, without one.
     */
    private bool $withCode = false;

    public function withCode(bool $withCode = true): static
    {
        $this->withCode = $withCode;

        return $this;
    }

    protected function key(): string
    {
        return 'verify';
    }

    /**
     * The code first, so a phone's notification shows it.
     */
    public function envelope(): Envelope
    {
        $code = $this->code();

        return $code === null ? parent::envelope() : new Envelope(subject: (string) __('account.mail.verify.subject_code', ['code' => $code['digits']]));
    }

    protected function code(): ?array
    {
        return $this->withCode ? ['digits' => SignUpCode::of(hash('sha256', $this->token)), 'after' => (string) __('account.mail.verify.or_link')] : null;
    }

    protected function soon(): ?string
    {
        return $this->withCode ? (string) __('account.mail.verify.soon_code') : parent::soon();
    }

    protected function note(): ?array
    {
        return $this->withCode ? ['lead' => (string) __('account.mail.verify.note_lead'), 'text' => (string) __('account.mail.verify.note_code')] : parent::note();
    }

    protected function url(): string
    {
        return Hosts::appLink('/verify?token='.$this->token);
    }

    /**
     * Hillel's words: the greeting and the address in one line, and no greeting of its own.
     */
    protected function name(): ?string
    {
        return null;
    }

    protected function greeting(): bool
    {
        return false;
    }

    /**
     * The free course's next lesson for this account (NextLesson), linked with ?ref=welcome so Growth counts who came back
     * from it (docs/retention-plan.md, row 7).
     *
     * @return array{line: string, button: string, url: string}|null
     */
    protected function next(): ?array
    {
        // From the first song's launch (part_emails), its next part on Home, as the welcome says (the reviews of 2026-12-10):
        // a lesson link would send someone who kept part 1 at the wall on to lesson 2, past the song.
        if (app(Flags::class)->on('part_emails')) {
            $sung = $this->lesson() === null || ($this->lesson()['n'] ?? 1) > 1;

            return [
                'line' => (string) __($sung ? 'account.mail.verify.next_tune' : 'account.mail.verify.next_song'),
                'button' => (string) __($sung ? 'account.mail.welcome.tune.button' : 'account.mail.welcome.song.button'),
                'url' => Hosts::appLink('/?ref=welcome'),
            ];
        }

        $lesson = $this->lesson();

        return $lesson === null ? null : [
            'line' => (string) __('account.mail.verify.next', ['n' => $lesson['n'], 'title' => $lesson['title']]),
            'button' => (string) __('account.mail.verify.next_button'),
            'url' => Hosts::appLink('/learn/'.$lesson['id'].'?ref=welcome'),
        ];
    }

    /**
     * "Add tomorrow to my calendar" for that lesson (docs/coming-back-plan.md, decision 2).
     *
     * @return array{line: string, links: list<array{label: string, url: string}>}|null
     */
    protected function calendar(): ?array
    {
        $lesson = $this->lesson();

        return $lesson === null || app(Flags::class)->on('part_emails') ? null : CalendarLinks::for($lesson['id'], $this->account);
    }

    /** The account and its next lesson, looked up once when the email is drawn (never before it's queued). */
    private bool $looked = false;

    private ?User $account = null;

    /** @var array{n: int, id: string, title: string}|null */
    private ?array $nextLesson = null;

    /** @return array{n: int, id: string, title: string}|null */
    private function lesson(): ?array
    {
        if (! $this->looked) {
            $this->looked = true;
            $this->account = User::query()->with('learning')->where('email', (string) $this->recipient())->first();
            $this->nextLesson = NextLesson::for($this->account, $this->doneLessons);
        }

        return $this->nextLesson;
    }

    protected function lines(): array
    {
        $words = ['name' => $this->personName, 'email' => (string) $this->recipient()];

        $body = $this->withCode ? 'body_code' : 'body';

        return [Bold::words('account.mail.verify.'.($this->personName !== '' ? $body : $body.'_plain'), $words)];
    }
}
