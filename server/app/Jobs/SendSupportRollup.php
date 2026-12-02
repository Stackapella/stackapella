<?php

declare(strict_types=1);

namespace App\Jobs;

use App\Actions\Support\SupportReceivedEmail;
use App\Models\SupportMessage;
use App\Notifications\Admin\OpsAlert;
use App\Support\Admin\Admins;
use App\Support\Http\Hosts;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Notification;

/**
 * A burst's roll-up (SupportReceivedEmail): the messages past the first BURST in its window, one email, with a link to
 * the open ones in Admin.
 */
final class SendSupportRollup implements ShouldQueue
{
    use Dispatchable;
    use InteractsWithQueue;
    use Queueable;

    public function __construct(public readonly string $since) {}

    public function handle(Admins $admins): void
    {
        $from = Carbon::parse($this->since)->subMinutes(SupportReceivedEmail::WINDOW);
        $more = SupportMessage::query()->where('created_at', '>=', $from)->where('maybe_spam', false)->count() - SupportReceivedEmail::BURST;
        $recipients = $admins->all();

        if ($more < 1 || $recipients->isEmpty()) {
            return;
        }

        Notification::send($recipients, new OpsAlert(
            (string) __('ops.support_mail.rollup_subject', ['count' => $more]),
            (string) __('ops.support_mail.rollup_title'),
            [(string) __('ops.support_mail.rollup_line', ['count' => $more, 'minutes' => SupportReceivedEmail::WINDOW])],
            [],
            ['label' => (string) __('ops.support_mail.rollup_open'), 'url' => Hosts::appUrl().'/admin/support?status=open'],
        ));
    }
}
