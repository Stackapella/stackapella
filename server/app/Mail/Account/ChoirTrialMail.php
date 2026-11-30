<?php

declare(strict_types=1);

namespace App\Mail\Account;

use App\Support\Http\Hosts;
use App\Support\Mail\Bold;
use Illuminate\Mail\Mailables\Envelope;

/**
 * The choir trial's two emails, to the director only (Hillel, 2026-11-29; docs/director-path-v2.md fix 9): when the trial
 * starts (its end date, and what the first rehearsal does to it), and a few days before it ends, with the plans. No more,
 * and both about their own choir's billing.
 */
final class ChoirTrialMail extends AccountMail
{
    /**
     * @param  'started'|'ending'  $kind
     * @param  array{choir25: string, choir60: string}|null  $prices  the plans' yearly prices (the ending email)
     */
    public function __construct(
        public readonly string $kind,
        public readonly string $person,
        public readonly string $choir,
        public readonly string $groupId,
        public readonly string $date,
        public readonly bool $rehearsal = false,
        public readonly ?array $prices = null,
    ) {}

    protected function key(): string
    {
        return 'choir_trial_'.$this->kind;
    }

    protected function name(): ?string
    {
        return $this->person !== '' ? $this->person : null;
    }

    protected function url(): string
    {
        // The ending email opens the director's plan sheet on the group page (?plan=1), the start one the group.
        return Hosts::appLink('/groups/'.$this->groupId.($this->kind === 'ending' ? '?plan=1&ref=trial-email' : '?ref=trial-email'));
    }

    public function envelope(): Envelope
    {
        return new Envelope(subject: (string) __('account.mail.'.$this->key().'.subject', ['date' => $this->date]));
    }

    protected function lines(): array
    {
        if ($this->kind === 'started') {
            return [
                Bold::words('account.mail.choir_trial_started.body', ['choir' => $this->choir, 'date' => $this->date]),
                (string) __('account.mail.choir_trial_started.'.($this->rehearsal ? 'rehearsal' : 'no_rehearsal')),
            ];
        }

        return [
            Bold::words('account.mail.choir_trial_ending.body', ['choir' => $this->choir, 'date' => $this->date, 'choir25_price' => $this->prices['choir25'] ?? '', 'choir60_price' => $this->prices['choir60'] ?? '']),
            (string) __('account.mail.choir_trial_ending.larger'),
        ];
    }
}
