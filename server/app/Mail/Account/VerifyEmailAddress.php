<?php

declare(strict_types=1);

namespace App\Mail\Account;

use App\Models\User;
use App\Support\Http\Hosts;
use App\Support\Mail\Bold;
use App\Support\Mail\CalendarLinks;
use App\Support\Mail\NextLesson;

/**
 * The verification link, sent when someone makes an account with a password (or asks again).
 */
final class VerifyEmailAddress extends AccountMail
{
    /** @param  list<string>  $doneLessons  the free course's lessons the device finished before it had an account */
    public function __construct(public readonly string $token, public readonly string $personName, public readonly array $doneLessons = []) {}

    protected function key(): string
    {
        return 'verify';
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

        return $lesson === null ? null : CalendarLinks::for($lesson['id'], $this->account);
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

        return [Bold::words($this->personName !== '' ? 'account.mail.verify.body' : 'account.mail.verify.body_plain', $words)];
    }
}
