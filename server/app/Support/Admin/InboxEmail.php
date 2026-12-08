<?php

declare(strict_types=1);

namespace App\Support\Admin;

use App\Notifications\Admin\OpsAlert;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Notification;

/**
 * Something new in Admin's Inbox, to the admins the moment it's there, as a support message is (Hillel, 2026-12-08: "make
 * sure it's clearer like when we have a support message"). Past BURST of a kind in WINDOW minutes, Admin's count alone says.
 */
final class InboxEmail
{
    public const BURST = 5;

    public const WINDOW = 10;

    public function __construct(private readonly Admins $admins) {}

    public function send(string $kind, OpsAlert $alert): void
    {
        if (($recipients = $this->admins->all())->isEmpty()) {
            return;
        }

        $key = 'inbox-mail:'.$kind;
        Cache::add($key, 0, now()->addMinutes(self::WINDOW));

        if ((int) Cache::increment($key) <= self::BURST) {
            Notification::send($recipients, $alert);
        }
    }
}
