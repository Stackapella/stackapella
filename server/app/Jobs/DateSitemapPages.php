<?php

declare(strict_types=1);

namespace App\Jobs;

use App\Console\Commands\RecordPageVersions;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Process\Exceptions\ProcessFailedException;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Facades\Process;
use Throwable;

/**
 * app:sitemap:dates on the long worker (1 GB): the scheduler's 512 MB has too little left for it (it restarted at 04:23
 * every day, 2026-12-02 to 12-07), so the scheduler only queues this. The command runs in a process of its own: it
 * renders every public page through the HTTP kernel, whose state (the locale, the request, who's signed in) must not
 * stay in a worker that renders people's takes and videos.
 */
final class DateSitemapPages implements ShouldBeUnique, ShouldQueue
{
    use Dispatchable;
    use InteractsWithQueue;
    use Queueable;

    public int $tries = 1;

    /** Under the connection's retry_after (600), and over the process's own limit. */
    public int $timeout = 570;

    /** The process is stopped after this many seconds (a run is two to four minutes). */
    public const PROCESS_SECONDS = 540;

    /** One run at a time, the day's and a new build's alike; a killed worker's lock lasts no longer than this. */
    public int $uniqueFor = 900;

    public function __construct(public readonly bool $ifNewBuild = false)
    {
        $this->onConnection('database_long')->onQueue('long');
    }

    public function handle(): void
    {
        // With the option, the process asks again whether this build is due: the job may have waited, or been taken by
        // the last build's worker during a deploy.
        Process::path(base_path())->timeout(self::PROCESS_SECONDS)
            ->run([PHP_BINARY, 'artisan', 'app:sitemap:dates', ...($this->ifNewBuild ? ['--if-new-build'] : [])])
            ->throw();
    }

    /** The process failed, ran out of time or was killed, or this worker was: the run's summary says so. */
    public function failed(?Throwable $e): void
    {
        RecordPageVersions::ended(match (true) {
            $e instanceof ProcessFailedException => 'exit code '.$e->result->exitCode(),
            $e !== null => class_basename($e),
            default => null,
        });
    }
}
