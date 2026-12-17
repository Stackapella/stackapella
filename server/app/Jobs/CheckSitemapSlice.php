<?php

declare(strict_types=1);

namespace App\Jobs;

use App\Support\Http\Hosts;
use App\Support\Ops\SitemapProblems;
use App\Support\Site\SitemapCheck;
use App\Support\Site\SitemapFetch;
use App\Support\Site\SitemapWalk;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

/**
 * The weekly sitemap check (app:sitemap:check's walk, SitemapCheck) on the long worker (1 GB), a slice at a time: the
 * whole walk takes about 35 minutes, which stacked with the hourly tasks on the scheduler's 512 MB (77% on 2026-12-09,
 * a restart mid-run on 12-16), and is longer than the long connection hands one job (retry_after 600). Each slice asks
 * at most PAGES pages or for SECONDS, keeps the walk in the cache and queues the next; the last saves what it found
 * (SitemapProblems), exactly as the command's --save does.
 *
 * In this worker's own process, unlike DateSitemapPages: the check only makes HTTP requests out (SitemapFetch) and
 * parses what comes back, so nothing of a request of ours (the locale, the session, who's signed in) is set or left.
 *
 * A run that dies part way (the worker killed, a deploy) leaves its walk untouched: after STALE_SECONDS the quarter
 * hour's job takes it up where it stopped, at most RESUMES times; a walk kept longer than KEEP_HOURS is gone, so next
 * Wednesday starts afresh. Each queued slice carries its walk's token, so a slice from before a takeover does nothing.
 */
final class CheckSitemapSlice implements ShouldBeUnique, ShouldQueue
{
    use Dispatchable;
    use InteractsWithQueue;
    use Queueable;

    /** The walk part way, its token, when a slice last kept it and how often it was taken up after dying. */
    public const KEY = 'ops.sitemap_check.walk';

    /** Pages a slice asks at most: about one a second in production (the 300 ms pause and the page), so four minutes. */
    public const PAGES = 240;

    /** And a slice stops after the page that passes this many seconds, however many it asked. */
    public const SECONDS = 240;

    /** A walk no slice has kept for this long has died: a slice (at most about 6 minutes) and a busy queue's wait are less. */
    public const STALE_SECONDS = 1200;

    /** A dead walk is taken up at most this many times. */
    public const RESUMES = 3;

    /** And kept no longer than this since a slice last kept it. */
    public const KEEP_HOURS = 6;

    public int $tries = 1;

    /** Under the connection's retry_after (600), and over a slice: SECONDS, then one page's worst (30 s, two retries). */
    public int $timeout = 570;

    /** The weekly and the deploy's start one at a time; a killed worker's lock lasts no longer than this. */
    public int $uniqueFor = 900;

    /**
     * @param  bool  $ifNewBuild  the quarter hour's: start a walk only while the kept result needs another look (SitemapProblems::recheckDue)
     * @param  string|null  $token  a walk's next slice; null starts one (or takes up a dead one)
     * @param  int  $pages  pages a slice asks at most
     */
    public function __construct(public readonly bool $ifNewBuild = false, public readonly ?string $token = null, public readonly int $pages = self::PAGES)
    {
        $this->onConnection('database_long')->onQueue('long');
    }

    /** Starts are unique among themselves; each slice by its token. */
    public function uniqueId(): string
    {
        return $this->token ?? 'start';
    }

    /** Should the quarter hour queue a start? To take up a walk that died, or with none going, for a result that needs another look. */
    public static function due(): bool
    {
        $kept = Cache::get(self::KEY);

        return is_array($kept) ? self::stalled($kept) : SitemapProblems::recheckDue();
    }

    public function handle(): void
    {
        $kept = Cache::get(self::KEY);
        $kept = is_array($kept) ? $kept : null;
        $walk = SitemapWalk::fromArray($kept['walk'] ?? null);
        $resumes = is_int($kept['resumes'] ?? null) ? $kept['resumes'] : 0;

        if ($this->token !== null) {
            // Only while it's still this walk's turn: a walk taken up after dying, or a new one, has its own token.
            if ($walk !== null && ($kept['token'] ?? null) === $this->token) {
                $this->slice($walk, $resumes);
            }

            return;
        }

        if ($kept !== null) {
            if (! self::stalled($kept)) {
                return; // A walk is going: its own slices carry on, and its result is saved.
            }
            if ($walk !== null && $resumes < self::RESUMES) {
                $this->slice($walk, $resumes + 1);

                return;
            }
            Cache::forget(self::KEY);
        }

        if ($this->ifNewBuild && ! SitemapProblems::recheckDue()) {
            return;
        }

        $fetch = new SitemapFetch;
        $this->slice((new SitemapCheck($fetch(...)))->start(Hosts::publicUrl()), 0, $fetch);
    }

    private function slice(SitemapWalk $walk, int $resumes, SitemapFetch $fetch = new SitemapFetch): void
    {
        $check = new SitemapCheck($fetch(...));
        $until = microtime(true) + self::SECONDS;

        for ($asked = 0; ! $walk->done() && $asked < $this->pages && microtime(true) < $until; $asked++) {
            $check->step($walk);
        }

        if ($walk->done()) {
            SitemapProblems::save($walk->base, SitemapCheck::lines(SitemapCheck::problems($walk)));
            Cache::forget(self::KEY);

            return;
        }

        $token = Str::random(20);
        Cache::put(self::KEY, ['token' => $token, 'at' => now()->getTimestamp(), 'resumes' => $resumes, 'walk' => $walk->toArray()], now()->addHours(self::KEEP_HOURS));
        self::dispatch($this->ifNewBuild, $token, $this->pages);
    }

    /**
     * @param  array<mixed>  $kept
     */
    private static function stalled(array $kept): bool
    {
        return ! is_int($kept['at'] ?? null) || $kept['at'] < now()->getTimestamp() - self::STALE_SECONDS;
    }
}
