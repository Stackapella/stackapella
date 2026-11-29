<?php

declare(strict_types=1);

namespace Tests\Feature\EventSchedule;

use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use PDOException;
use RuntimeException;
use Tests\TestCase;

/** The hourly reconcile tolerates the database being out of reach for a moment (Sentry PHP-LARAVEL-8), nothing else. */
final class ReconcileBlipTest extends TestCase
{
    use RefreshDatabase;

    /** The reconcile's read of the lessons fails with this (the database refusing it as it would). */
    private function failing(\Throwable $e): void
    {
        DB::connection()->beforeExecuting(static function (string $query) use ($e): void {
            if (str_contains($query, 'lesson_bookings')) {
                throw $e;
            }
        });
    }

    public function test_a_lost_connection_is_a_warning_and_the_next_hour_tries_again(): void
    {
        Log::spy();
        $this->failing(new QueryException('mysql', 'select * from lesson_bookings', [], new PDOException('SQLSTATE[HY000] [2002] Cannot connect to MySQL using SSL (Connection timed out)')));

        $this->artisan('app:event-schedule:reconcile')->assertSuccessful();
        Log::shouldHaveReceived('warning')->once();
    }

    public function test_any_other_failure_is_still_reported(): void
    {
        $this->failing(new QueryException('mysql', 'select bad', [], new PDOException('SQLSTATE[42S22]: Column not found')));
        $this->expectException(QueryException::class);
        $this->artisan('app:event-schedule:reconcile');
    }

    public function test_a_failure_that_isnt_the_database_is_still_reported(): void
    {
        $this->failing(new RuntimeException('Event Schedule changed its answer'));
        $this->expectException(RuntimeException::class);
        $this->artisan('app:event-schedule:reconcile');
    }
}
