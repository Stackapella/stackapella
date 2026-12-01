<?php

declare(strict_types=1);

namespace App\Mail\Account;

use App\Models\User;
use App\Support\Http\Hosts;
use App\Support\Mail\CalendarLinks;
use App\Support\Mail\NextLesson;

/**
 * "Your next lesson" for a Google or Apple sign-up (docs/coming-back-plan.md, decision 1, Hillel's yes of 2026-12-01):
 * the verify email's next lesson without the verify step, once, a few minutes after the account is made (so the device's
 * lessons have synced), with "Add tomorrow to my calendar". About something they just did, never repeated.
 */
final class WelcomeNextLesson extends AccountMail
{
    public function __construct(public readonly int $userId, public readonly string $personName) {}

    protected function key(): string
    {
        return 'welcome';
    }

    /** The account and its next lesson, looked up once when the email is drawn (never before it's queued). */
    private bool $looked = false;

    private ?User $account = null;

    /** @var array{n: int, id: string, title: string}|null */
    private ?array $nextLesson = null;

    /** @return array{n: int, id: string, title: string}|null */
    private function lesson(): ?array
    {
        $this->look();

        return $this->nextLesson;
    }

    private function user(): ?User
    {
        $this->look();

        return $this->account;
    }

    private function look(): void
    {
        if (! $this->looked) {
            $this->looked = true;
            $this->account = User::query()->with('learning')->find($this->userId);
            $this->nextLesson = NextLesson::for($this->account);
        }
    }

    protected function url(): string
    {
        $lesson = $this->lesson();

        return Hosts::appLink(($lesson !== null ? '/learn/'.$lesson['id'] : '/learn').'?ref=welcome');
    }

    protected function name(): string
    {
        return $this->personName;
    }

    protected function lines(): array
    {
        $lesson = $this->lesson();

        return [$lesson !== null
            ? (string) __('account.mail.welcome.body', ['n' => $lesson['n'], 'title' => $lesson['title']])
            : (string) __('account.mail.welcome.body_plain')];
    }

    /**
     * @return array{line: string, links: list<array{label: string, url: string}>}|null
     */
    protected function calendar(): ?array
    {
        $lesson = $this->lesson();

        return $lesson === null ? null : CalendarLinks::for($lesson['id'], $this->user());
    }
}
