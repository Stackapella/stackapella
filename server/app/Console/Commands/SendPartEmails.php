<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Support\FirstSong\PartEmails;
use Illuminate\Console\Command;

/**
 * Hourly: "Your next part is ready" to whoever tapped for it, about a day after a part (docs/first-song-plan.md).
 */
final class SendPartEmails extends Command
{
    protected $signature = 'app:part-emails:send';

    protected $description = 'Email whoever asked that their next part is ready, three times at most, ever';

    public function handle(PartEmails $emails): int
    {
        $this->info('Queued '.$emails->send().'.');

        return self::SUCCESS;
    }
}
