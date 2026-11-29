<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Actions\Coaching\Lessons;
use Illuminate\Console\Command;
use Illuminate\Database\DetectsLostConnections;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Log;

/**
 * Hourly (docs/event-schedule-integration-plan.md G2.6): every lesson from 2 days ago to 60 days
 * ahead is checked with Event Schedule, in case a webhook was lost. What ES has is applied; what
 * doesn't match goes to the integration's health screen (admin.eventSchedule.show).
 */
final class EventScheduleReconcile extends Command
{
    use DetectsLostConnections;

    protected $signature = 'app:event-schedule:reconcile';

    protected $description = 'Check upcoming lessons against Event Schedule and fix what a lost webhook missed';

    public function handle(Lessons $lessons): int
    {
        try {
            $done = $lessons->reconcile();
        } catch (QueryException $e) {
            // The database out of reach for a moment (Sentry PHP-LARAVEL-8, 2026-11-22: an SSL handshake timed out): the
            // next hour checks the same lessons, so a blip is a warning, not a fault. Anything else is still reported.
            if (! $this->causedByLostConnection($e) && ! str_contains($e->getMessage(), '[2002]')) {
                throw $e;
            }

            Log::warning('app:event-schedule:reconcile could not reach the database; the next hour tries again', ['message' => mb_strimwidth($e->getMessage(), 0, 300, '...')]);
            $this->warn('The database was out of reach; the next hour tries again.');

            return self::SUCCESS;
        }

        $this->info("Checked {$done['checked']}, fixed {$done['fixed']}, problems {$done['problems']}, skipped {$done['skipped']}.");

        return self::SUCCESS;
    }
}
