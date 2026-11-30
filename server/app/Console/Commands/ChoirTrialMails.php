<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Actions\Groups\SendChoirTrialMails;
use Illuminate\Console\Command;

/**
 * Hourly: the choir trial's two emails to the director, each once (docs/director-path-v2.md fix 9).
 */
final class ChoirTrialMails extends Command
{
    protected $signature = 'app:choir-trials:mail';

    protected $description = 'Send each choir trial its start and ending email to the director, once each';

    public function handle(SendChoirTrialMails $send): int
    {
        $sent = $send->handle();
        $this->info('Sent '.$sent['started'].' trial starts and '.$sent['ending'].' trial endings.');

        return self::SUCCESS;
    }
}
