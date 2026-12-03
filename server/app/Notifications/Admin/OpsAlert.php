<?php

declare(strict_types=1);

namespace App\Notifications\Admin;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/**
 * An email to the admins about how Stackapella is running: a readiness check that changed, an
 * alert over its threshold, or the daily digest. Each line is plain text, already in words.
 */
final class OpsAlert extends Notification implements ShouldQueue
{
    use Queueable;

    /**
     * @param  list<string>  $lines
     * @param  list<array{title: string, head: list<string>, rows: list<list<string>>, numbers: list<int>, note?: string, tones?: list<string>, toneColumn?: int, wrap?: bool}>  $tables  shown before the lines (the digest's)
     * @param  array{label: string, url: string}|null  $action  a button under the lines
     * @param  list<array{label: string, from: string|null, to: string, better: bool, message: string, fix: string}>  $changes  readiness
     *                                                                                                                          checks that changed, each marked better or worse (shown before the lines)
     */
    public function __construct(public string $subject, public string $title, public array $lines, public array $tables = [], public ?array $action = null, public array $changes = []) {}

    /**
     * A change in plain text: "worse: Backups went from pass to fail: the last backup is 30 hours old. Fix: ...".
     *
     * @param  array{label: string, from: string|null, to: string, better: bool, message: string, fix: string}  $change
     */
    public static function changeText(array $change): string
    {
        return __('ops.readiness.'.($change['better'] ? 'better' : 'worse')).': '
            .__('ops.readiness.line', ['label' => $change['label'], 'from' => $change['from'] ?? __('ops.readiness.new'), 'to' => $change['to'], 'message' => $change['message']])
            .($change['fix'] !== '' ? ' '.__('ops.readiness.fix', ['fix' => $change['fix']]) : '');
    }

    /**
     * @return list<string>
     */
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        // A reply goes to our own address, never to anyone an alert is about.
        return (new MailMessage)
            ->subject($this->subject)
            ->replyTo((string) config('mail.from.address'))
            ->view(['emails.admin.alert', 'emails.admin.alert-text'], ['title' => $this->title, 'lines' => $this->lines, 'tables' => $this->tables, 'action' => $this->action, 'changes' => $this->changes]);
    }
}
