<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Actions\Templates\SyncOfficialTemplates;
use App\Console\Commands\RecordPageVersions;
use App\Jobs\DateSitemapPages;
use App\Models\PageVersion;
use App\Models\Template;
use App\Support\Pages\SongStories;
use App\Support\Site\SitemapPaths;
use Illuminate\Console\Scheduling\Event;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Process\Exceptions\ProcessFailedException;
use Illuminate\Process\PendingProcess;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\View;
use RuntimeException;
use Tests\TestCase;

/**
 * The sitemap's lastmod is when a page's words last changed: a deploy that changes none keeps the
 * date, a change of words moves it, a song's page is its current version's day, and a page never
 * read has none.
 */
final class SitemapDatesTest extends TestCase
{
    use RefreshDatabase;

    private function lastmod(string $path): ?string
    {
        $xml = (string) $this->get('/sitemap.xml')->assertOk()->getContent();
        $loc = preg_quote(htmlspecialchars(rtrim((string) config('app.url'), '/').$path, ENT_XML1), '#');

        $this->assertMatchesRegularExpression('#<loc>'.$loc.'</loc>#', $xml, $path.' is in the sitemap');

        return preg_match('#<loc>'.$loc.'</loc><lastmod>([0-9-]+)</lastmod>#', $xml, $m) === 1 ? $m[1] : null;
    }

    public function test_a_page_is_dated_when_its_words_change_and_not_by_a_deploy(): void
    {
        $this->travelTo(Carbon::parse('2026-11-02 10:00:00', 'UTC'));
        $this->assertNull($this->lastmod('/about'));

        $this->artisan('app:sitemap:dates')->assertSuccessful();
        $this->assertSame('2026-11-02', $this->lastmod('/about'));
        $this->assertSame('2026-11-02', $this->lastmod('/pricing'));

        // A week on, a deploy (a new build, so new asset versions) with the same words: the date stays.
        $this->travelTo(Carbon::parse('2026-11-09 10:00:00', 'UTC'));
        config(['app.build' => 'a-new-build']);
        $this->artisan('app:sitemap:dates')->assertSuccessful();
        $this->assertSame('2026-11-02', $this->lastmod('/about'));

        // About's words change: only its date moves.
        app('translator')->addLines(['site.about.lead' => 'Words that are new this week.'], 'en');
        $this->artisan('app:sitemap:dates')->assertSuccessful();
        $this->assertSame('2026-11-09', $this->lastmod('/about'));
        $this->assertSame('2026-11-02', $this->lastmod('/pricing'));
    }

    public function test_a_page_that_wont_render_is_named_and_the_rest_are_still_dated(): void
    {
        $this->travelTo(Carbon::parse('2026-11-08 02:20:00', 'UTC'));
        config(['app.build' => 'abc1234']);
        View::composer('site.about', static fn () => throw new RuntimeException('About broke'));

        $this->artisan('app:sitemap:dates')->expectsOutputToContain('1 skipped: /about (500).')->assertSuccessful();
        $this->assertSame('2026-11-08', $this->lastmod('/pricing'));
        $this->assertNull($this->lastmod('/about'));

        // The last run's summary, for the growth pull (no agent reads the deploy's log).
        $last = (array) Cache::get(RecordPageVersions::LAST);
        $this->assertSame(['2026-11-08T02:20:00Z', 'abc1234', 'finished', 1, ['/about (500)']], [$last['at'], $last['build'], $last['state'], $last['skipped'], $last['skippedPages']]);
        $this->assertSame([$last['of'] - 1, $last['of']], [$last['dated'], $last['read']]);
    }

    public function test_a_run_says_it_started_before_it_reads_a_page_so_one_that_dies_says_how_far_it_got(): void
    {
        // A page part way through looks at the summary while the run is reading it.
        $during = null;
        View::composer('site.about', static function () use (&$during): void {
            $during ??= Cache::get(RecordPageVersions::LAST);
        });

        $this->artisan('app:sitemap:dates')->assertSuccessful();

        $this->assertIsArray($during);
        $this->assertSame('started', $during['state']);
        $this->assertLessThan($during['of'], $during['read']);
        $this->assertSame('finished', Cache::get(RecordPageVersions::LAST)['state']);

        // A run that dies: the page it was on, and the fatal error's first line (a warning isn't what ended it).
        $summary = ['state' => 'started', 'read' => 140, 'of' => 387];
        $oom = ['type' => E_ERROR, 'message' => "Allowed memory size of 268435456 bytes exhausted\nmore", 'file' => 'x.php', 'line' => 1];
        $this->assertSame(['state' => 'died', 'read' => 140, 'of' => 387, 'page' => '/courses/vibrato', 'error' => 'Allowed memory size of 268435456 bytes exhausted'], RecordPageVersions::died($summary, '/courses/vibrato', $oom));
        $this->assertNull(RecordPageVersions::died($summary, '/about', ['type' => E_WARNING, 'message' => 'a warning', 'file' => 'x.php', 'line' => 1])['error']);
        $this->assertNull(RecordPageVersions::died($summary, null, null)['page']);
    }

    public function test_after_a_deploy_the_scheduler_dates_the_new_build_once(): void
    {
        $this->travelTo(Carbon::parse('2026-11-08 05:05:00', 'UTC'));

        // No build to go by (a developer's machine): nothing is read.
        config(['app.build' => null]);
        $this->artisan('app:sitemap:dates', ['--if-new-build' => true])->expectsOutputToContain('dated already')->assertSuccessful();
        $this->assertNull(Cache::get(RecordPageVersions::LAST));

        // A new build is read once; the next five-minute check leaves it.
        config(['app.build' => 'b94416c']);
        $this->artisan('app:sitemap:dates', ['--if-new-build' => true])->expectsOutputToContain('pages read')->assertSuccessful();
        $this->assertSame(['b94416c', 'finished'], [Cache::get(RecordPageVersions::LAST)['build'], Cache::get(RecordPageVersions::LAST)['state']]);
        $this->assertSame('2026-11-08', $this->lastmod('/about'));
        $this->artisan('app:sitemap:dates', ['--if-new-build' => true])->expectsOutputToContain('dated already')->assertSuccessful();

        // The daily run reads it again all the same.
        $this->artisan('app:sitemap:dates')->expectsOutputToContain('pages read')->assertSuccessful();
    }

    public function test_a_run_killed_on_this_build_is_tried_again_once_quiet_and_three_times_at_most(): void
    {
        config(['app.build' => 'c0ffee1']);
        $left = static fn (array $with): bool => Cache::forever(RecordPageVersions::LAST, ['at' => '2026-12-07T04:23:03Z', 'build' => 'c0ffee1', 'state' => 'started', 'tries' => 1, 'read' => 550, 'of' => 1717, ...$with]);

        // Still reading, or only just gone: left alone. Quiet for a quarter hour: killed, so due again.
        $this->travelTo(Carbon::parse('2026-12-07 04:38:02', 'UTC'));
        $left([]);
        $this->assertFalse(RecordPageVersions::due());
        $this->travelTo(Carbon::parse('2026-12-07 04:38:03', 'UTC'));
        $this->assertTrue(RecordPageVersions::due());
        // One that said it died waits as long; a summary from before tries were counted is the first.
        $left(['state' => 'died', 'at' => '2026-12-07T04:30:00Z']);
        $this->assertFalse(RecordPageVersions::due());
        Cache::forever(RecordPageVersions::LAST, ['build' => 'c0ffee1', 'state' => 'died']);
        $this->assertTrue(RecordPageVersions::due());

        // Three runs that never finished: no more, so it can't loop, until the day's run or a new build.
        $left(['tries' => RecordPageVersions::MOST_TRIES - 1]);
        $this->assertTrue(RecordPageVersions::due());
        $left(['tries' => RecordPageVersions::MOST_TRIES]);
        $this->assertFalse(RecordPageVersions::due());
        config(['app.build' => 'd00d1e5']);
        $this->assertTrue(RecordPageVersions::due());
        config(['app.build' => 'c0ffee1']);

        // Each run counts itself while it reads, and one that finishes ends it.
        $left(['tries' => 1]);
        $during = null;
        View::composer('site.about', static function () use (&$during): void {
            $during ??= Cache::get(RecordPageVersions::LAST);
        });
        $this->artisan('app:sitemap:dates', ['--if-new-build' => true])->expectsOutputToContain('pages read')->assertSuccessful();
        $this->assertIsArray($during);
        $this->assertSame(['started', 2], [$during['state'], $during['tries']]);
        $this->assertSame('finished', Cache::get(RecordPageVersions::LAST)['state']);
        $this->travel(1)->days();
        $this->assertFalse(RecordPageVersions::due());
        // After one that finished, the next counts from one again.
        $this->artisan('app:sitemap:dates')->assertSuccessful();
        $this->assertSame(['finished', 1], [Cache::get(RecordPageVersions::LAST)['state'], Cache::get(RecordPageVersions::LAST)['tries']]);
    }

    public function test_both_runs_are_queued_for_the_long_worker_and_never_run_on_the_scheduler(): void
    {
        $events = collect(app(Schedule::class)->events());
        $this->assertSame([], $events->filter(static fn (Event $e): bool => str_contains((string) $e->command, 'app:sitemap:dates'))->all());
        $daily = $events->first(static fn (Event $e): bool => $e->description === 'sitemap-dates');
        $deploy = $events->first(static fn (Event $e): bool => $e->description === 'sitemap-dates-deploy');
        $this->assertInstanceOf(Event::class, $daily);
        $this->assertInstanceOf(Event::class, $deploy);
        $this->assertSame(['22 4 * * *', '4-59/5 * * * *'], [$daily->expression, $deploy->expression]);

        // The five-minute check queues nothing while this build is dated (or there's none).
        config(['app.build' => null]);
        $this->assertFalse($deploy->filtersPass(app()));
        config(['app.build' => 'b94416c']);
        $this->assertTrue($deploy->filtersPass(app()));
        Cache::forever(RecordPageVersions::LAST, ['at' => now()->utc()->toIso8601ZuluString(), 'build' => 'b94416c', 'state' => 'finished']);
        $this->assertFalse($deploy->filtersPass(app()));
        $this->assertTrue($daily->filtersPass(app()));

        // On the long worker, and one at a time, whichever was queued first.
        Queue::fake();
        $deploy->run(app());
        $daily->run(app());
        $this->assertCount(1, Queue::pushed(DateSitemapPages::class));
        Queue::assertPushed(DateSitemapPages::class, static fn (DateSitemapPages $job): bool => $job->ifNewBuild && $job->connection === 'database_long' && $job->queue === 'long');

        // The process is stopped before the job is, the job before the queue would hand it out again, and both before a
        // run counts as killed.
        $job = new DateSitemapPages;
        $this->assertFalse($job->ifNewBuild);
        $this->assertSame(1, $job->tries);
        $this->assertLessThan($job->timeout, DateSitemapPages::PROCESS_SECONDS);
        $this->assertLessThan(config('queue.connections.database_long.retry_after'), $job->timeout);
        $this->assertLessThan(RecordPageVersions::STALE_MINUTES * 60, $job->timeout);
    }

    public function test_the_job_reads_in_a_process_of_its_own_and_a_killed_one_says_so(): void
    {
        Process::fake();
        (new DateSitemapPages)->handle();
        (new DateSitemapPages(ifNewBuild: true))->handle();
        foreach ([[], ['--if-new-build']] as $options) {
            Process::assertRan(static fn (PendingProcess $process): bool => $process->command === [PHP_BINARY, 'artisan', 'app:sitemap:dates', ...$options]
                && $process->path === base_path() && $process->timeout === DateSitemapPages::PROCESS_SECONDS);
        }

        // Killed part way (137 is out of memory): the summary keeps how far it got and says what ended it.
        Cache::forever(RecordPageVersions::LAST, ['build' => 'b94416c', 'state' => 'started', 'read' => 550, 'of' => 1717]);
        Process::fake(static fn () => Process::result(exitCode: 137));
        $job = new DateSitemapPages;
        $thrown = null;

        try {
            $job->handle();
        } catch (ProcessFailedException $e) {
            $thrown = $e;
        }

        $this->assertNotNull($thrown);
        $job->failed($thrown);
        $this->assertSame(['build' => 'b94416c', 'state' => 'died', 'read' => 550, 'of' => 1717, 'page' => null, 'error' => 'exit code 137'], Cache::get(RecordPageVersions::LAST));
        // A run that already said how it died, or finished, keeps its own words.
        $job->failed(null);
        $this->assertSame('exit code 137', Cache::get(RecordPageVersions::LAST)['error']);
        Cache::forever(RecordPageVersions::LAST, ['state' => 'finished']);
        $job->failed(new RuntimeException('late'));
        $this->assertSame(['state' => 'finished'], Cache::get(RecordPageVersions::LAST));
    }

    public function test_a_song_page_is_its_current_versions_day_and_a_gone_page_is_forgotten(): void
    {
        app(SyncOfficialTemplates::class)->handle();
        $template = Template::query()->where('slug', 'amazing-grace')->firstOrFail();
        DB::table('template_versions')->where('id', $template->current_version_id)->update(['created_at' => '2026-10-20 23:30:00']);
        // A song page's day is its current version's, its story's last change, or its shared words' (SONG_WORDS),
        // whichever is latest; its part pages' too, as they aren't read for their words either.
        $this->assertSame(max('2026-10-20', SongStories::updated('amazing-grace') ?? '2026-10-20', SitemapPaths::SONG_WORDS), $this->lastmod('/songs/amazing-grace'));
        $this->assertGreaterThanOrEqual(SitemapPaths::SONG_WORDS, $this->lastmod('/songs/amazing-grace/alto'));

        PageVersion::factory()->create(['path' => '/no-longer-listed']);
        $this->artisan('app:sitemap:dates')->assertSuccessful();
        $this->assertFalse(PageVersion::query()->where('path', '/no-longer-listed')->exists());
        // Songs are dated by their version, never read for a hash.
        $this->assertFalse(PageVersion::query()->where('path', 'like', '/songs/%')->exists());
    }

    public function test_only_what_a_reader_sees_is_hashed(): void
    {
        $page = static fn (string $token, string $asset, string $words): string => '<html><head><title>About</title><meta name="description" content="Who we are">'
            .'<meta name="csrf-token" content="'.$token.'"><link rel="stylesheet" href="/css/app.css?v='.$asset.'"></head>'
            .'<body><header>Menu</header><main><h1>About</h1><p class="x" data-id="'.$token.'">'.$words.'</p><script>var b="'.$asset.'";</script></main></body></html>';

        $this->assertSame(RecordPageVersions::hash($page('aaa', '111', 'Hello there')), RecordPageVersions::hash($page('bbb', '222', "Hello\n  there")));
        $this->assertNotSame(RecordPageVersions::hash($page('aaa', '111', 'Hello there')), RecordPageVersions::hash($page('aaa', '111', 'Hello, there')));
    }
}
