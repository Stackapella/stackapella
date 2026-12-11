<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Support\Stats\DigestTables;
use App\Support\Stats\LaunchGuards;
use App\Support\Stats\ReportDay;
use Illuminate\Console\Command;

/**
 * The first song launch's guards as of yesterday, printed (docs/launch-2026-12-12.md): the same table the daily digest
 * shows, for the coordinator to read at any time. Read only.
 */
final class LaunchGuardsCheck extends Command
{
    protected $signature = 'app:launch:guards {--day= : the last whole day to read (YYYY-MM-DD, the report zone), default yesterday}';

    protected $description = 'Print the first song launch\'s guards against the days before it';

    public function handle(): int
    {
        $day = (string) ($this->option('day') ?: ReportDay::now()->subDay()->toDateString());

        if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $day) !== 1 || ! checkdate((int) substr($day, 5, 2), (int) substr($day, 8, 2), (int) substr($day, 0, 4))) {
            $this->error('--day is a date, YYYY-MM-DD.');

            return self::FAILURE;
        }

        foreach (DigestTables::text(LaunchGuards::table($day)) as $line) {
            $this->line($line);
        }

        return self::SUCCESS;
    }
}
