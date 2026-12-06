<?php

declare(strict_types=1);

namespace App\Actions\Support;

use App\Actions\Billing\SaleEmail;
use App\Http\Resources\Admin\AccountAdminResource;
use App\Jobs\SendSupportRollup;
use App\Models\SupportMessage;
use App\Notifications\Admin\OpsAlert;
use App\Support\Admin\Admins;
use App\Support\Http\Hosts;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;

/**
 * A support message, to the admins the moment it arrives (Hillel, 2026-12-02: "like in eventschedule"), the sale
 * emails' list: its topic and first line as the subject; the message, who (name, plan, their account in Admin) and the
 * app's context; a button to it in Admin. Never a maybe-spam one (the digest counts those). More than BURST in WINDOW
 * minutes: the rest go as one roll-up at the window's end. Its reply-to is ours, never the person's.
 */
final class SupportReceivedEmail
{
    public const BURST = 5;

    public const WINDOW = 10;

    public const KEY = 'support-mail:burst';

    public function __construct(private readonly Admins $admins) {}

    public function send(SupportMessage $message): void
    {
        if ($message->maybe_spam || ($recipients = $this->admins->all())->isEmpty()) {
            return;
        }

        Cache::add(self::KEY, 0, now()->addMinutes(self::WINDOW));
        $n = (int) Cache::increment(self::KEY);

        if ($n > self::BURST) {
            // The first past the burst asks for the roll-up, once a window.
            if ($n === self::BURST + 1) {
                SendSupportRollup::dispatch(now()->toIso8601String())->delay(now()->addMinutes(self::WINDOW));
            }

            return;
        }

        $t = static fn (string $key, array $with = []): string => (string) __('ops.support_mail.'.$key, $with);
        $topic = $t('topics.'.(in_array($message->category, [...SupportMessage::CATEGORIES, SupportMessage::BETA, SupportMessage::TRACKS], true) ? $message->category : 'other'));
        $first = Str::limit(trim((string) strtok($message->body, "\n")), 70);
        $user = $message->user;
        // An answer to Home's question: the question in the topic's place, so it reads without opening Admin.
        $question = $message->homeQuestion();
        $rows = [
            $question !== null ? [$t('rows.question'), $question['text']] : [$t('rows.topic'), $topic],
            [$t('rows.from'), $user !== null ? ($user->name !== '' ? $user->name : $t('no_name')) : $t('guest')],
            [$t('rows.plan'), $user !== null ? (AccountAdminResource::plan($user)['plus'] ? 'Plus' : $t('free')) : '-'],
            [$t('rows.account'), $user !== null ? Hosts::appUrl().'/admin/people/'.$user->sqid() : '-'],
            [$t('rows.reply'), $message->email !== null ? $t('can_reply') : $t('no_reply')],
        ];

        $context = array_diff_key($message->context ?? [], $question !== null ? ['question' => true] : []);

        if ($context !== []) {
            $rows[] = [$t('rows.context'), Str::limit(implode(', ', array_map(static fn (string $k, mixed $v): string => $k.': '.(is_scalar($v) ? (string) $v : (string) json_encode($v)), array_keys($context), $context)), 300)];
        }

        Notification::send($recipients, new OpsAlert(
            $question !== null ? $t('home_subject', ['first' => $first]) : $t('subject', ['topic' => $topic, 'first' => $first]),
            $t($question !== null ? 'home_title' : 'title'),
            [$message->body],
            [SaleEmail::table($t('table'), $rows)],
            ['label' => $t('open'), 'url' => Hosts::appUrl().'/admin/support/'.$message->sqid()],
        ));
    }
}
