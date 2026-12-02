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
     */
    public function __construct(public string $subject, public string $title, public array $lines, public array $tables = [], public ?array $action = null) {}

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
            ->view(['emails.admin.alert', 'emails.admin.alert-text'], ['title' => $this->title, 'lines' => $this->lines, 'tables' => $this->tables, 'action' => $this->action]);
    }
}
