<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Jobs\CheckSitemapSlice;
use App\Support\Ops\SitemapProblems;
use App\Support\Site\SitemapCheck;
use App\Support\Site\SitemapFetch;
use Illuminate\Console\Scheduling\Event;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Sleep;
use Tests\TestCase;

/**
 * The weekly sitemap check on the long worker, a slice at a time (CheckSitemapSlice): the slices together ask each page
 * once and find exactly what the command's one walk finds, the last keeps it, and a walk that died part way is taken up
 * (or, kept too long or taken up too often, started afresh) without wedging the next run.
 */
final class SitemapCheckSliceTest extends TestCase
{
    use RefreshDatabase;

    private const BASE = 'https://example.com';

    /** Every request the fake site has answered. */
    private int $asked = 0;

    protected function setUp(): void
    {
        parent::setUp();

        config(['hosts.public_url' => self::BASE, 'selfhost.enabled' => false]);
        Sleep::fake();
        Queue::fake();
        $this->site();
    }

    public function test_a_walk_in_slices_asks_each_page_once_and_finds_what_one_walk_finds(): void
    {
        $fetch = new SitemapFetch(0);
        $whole = (new SitemapCheck($fetch(...)))->run(self::BASE);
        $once = $this->asked;
        // A page of each kind of problem, and a linked page reached from more than three.
        $this->assertSame(array_keys(SitemapCheck::KINDS), ['sitemap', ...array_keys($whole)]);
        $this->assertSame(self::BASE.'/unlisted', $whole['linked_missing'][0]['url']);
        $this->assertStringEndsWith(' and 11 more', $whole['linked_missing'][0]['detail']);

        $this->asked = 0;
        config(['app.build' => 'build-a']);
        $slices = $this->walk(new CheckSitemapSlice(pages: 3));

        // 17 sitemap addresses and 4 linked pages, three a slice; robots.txt and the sitemap before the first.
        $this->assertSame($once, $this->asked);
        $this->assertSame(7, $slices);
        $this->assertSame(SitemapCheck::lines($whole), SitemapProblems::latest()['problems'] ?? null);
        $this->assertNull(Cache::get(CheckSitemapSlice::KEY));
        // Kept as the command's --save keeps it, for the build that ran it (the deploy's check asks by it).
        $this->assertFalse(SitemapProblems::recheckDue());
        config(['app.build' => 'build-b']);
        $this->assertTrue(SitemapProblems::recheckDue());

        // Every slice on the long worker, one walk's slices each unique by its own token.
        foreach (Queue::pushed(CheckSitemapSlice::class) as $job) {
            $this->assertSame(['database_long', 'long', 3], [$job->connection, $job->queue, $job->pages]);
            $this->assertNotNull($job->token);
        }
    }

    public function test_a_slice_from_before_a_takeover_and_a_start_while_a_walk_goes_do_nothing(): void
    {
        (new CheckSitemapSlice(pages: 3))->handle();
        $next = Queue::pushed(CheckSitemapSlice::class)->sole();
        $kept = Cache::get(CheckSitemapSlice::KEY);
        $this->assertSame(3, $kept['walk']['next']);
        $this->assertSame($next->token, $kept['token']);

        // The weekly or the deploy's start while it goes: nothing asked, nothing changed, and the quarter hour queues none.
        $this->asked = 0;
        (new CheckSitemapSlice)->handle();
        (new CheckSitemapSlice(ifNewBuild: true))->handle();
        $this->assertSame(0, $this->asked);
        $this->assertSame($kept, Cache::get(CheckSitemapSlice::KEY));
        $this->assertFalse(CheckSitemapSlice::due());

        // A slice whose token isn't the walk's (it was taken up after it) asks nothing.
        $stray = new CheckSitemapSlice(token: 'not-this-walk', pages: 3);
        $stray->handle();
        $this->assertSame(0, $this->asked);
        $this->assertSame($kept, Cache::get(CheckSitemapSlice::KEY));
        $this->assertSame('not-this-walk', $stray->uniqueId());
        $this->assertSame('start', (new CheckSitemapSlice)->uniqueId());
    }

    public function test_a_walk_that_died_is_taken_up_where_it_stopped_and_still_finds_the_same(): void
    {
        $fetch = new SitemapFetch(0);
        $whole = SitemapCheck::lines((new SitemapCheck($fetch(...)))->run(self::BASE));

        // Two slices kept, the third's worker killed: its queued slice never runs.
        (new CheckSitemapSlice(pages: 4))->handle();
        Queue::pushed(CheckSitemapSlice::class)->last()->handle();
        $dead = Queue::pushed(CheckSitemapSlice::class)->last();
        $this->assertSame(8, Cache::get(CheckSitemapSlice::KEY)['walk']['next']);

        // Not yet stale: a slice and a busy queue's wait take less.
        $this->travel(CheckSitemapSlice::STALE_SECONDS - 60)->seconds();
        $this->assertFalse(CheckSitemapSlice::due());
        $this->travel(120)->seconds();
        $this->assertTrue(CheckSitemapSlice::due());

        // The quarter hour's start takes it up from the eighth page, even with a clean result kept.
        SitemapProblems::save(self::BASE, []);
        $this->asked = 0;
        (new CheckSitemapSlice(ifNewBuild: true, pages: 4))->handle();
        $this->assertSame(4, $this->asked);
        $kept = Cache::get(CheckSitemapSlice::KEY);
        $this->assertSame([12, 1], [$kept['walk']['next'], $kept['resumes']]);

        // The slice queued before it died, run late, asks nothing; the walk's own goes on to the same result.
        $this->asked = 0;
        $dead->handle();
        $this->assertSame(0, $this->asked);
        $this->walk(Queue::pushed(CheckSitemapSlice::class)->last());
        $this->assertSame($whole, SitemapProblems::latest()['problems'] ?? null);
        $this->assertFalse(CheckSitemapSlice::due());
    }

    public function test_a_walk_taken_up_too_often_kept_too_long_or_unreadable_starts_afresh(): void
    {
        (new CheckSitemapSlice(pages: 3))->handle();
        $kept = Cache::get(CheckSitemapSlice::KEY);

        // Taken up as often as it may be: the weekly start begins a new walk.
        $this->travel(CheckSitemapSlice::STALE_SECONDS + 60)->seconds();
        Cache::put(CheckSitemapSlice::KEY, ['resumes' => CheckSitemapSlice::RESUMES] + $kept, now()->addHour());
        (new CheckSitemapSlice(pages: 3))->handle();
        $fresh = Cache::get(CheckSitemapSlice::KEY);
        $this->assertSame([3, 0], [$fresh['walk']['next'], $fresh['resumes']]);
        $this->assertNotSame($kept['token'], $fresh['token']);

        // The deploy's start drops it too, and with nothing to look at again begins none.
        $this->travel(CheckSitemapSlice::STALE_SECONDS + 60)->seconds();
        Cache::put(CheckSitemapSlice::KEY, ['resumes' => CheckSitemapSlice::RESUMES] + $fresh, now()->addHour());
        $this->asked = 0;
        (new CheckSitemapSlice(ifNewBuild: true, pages: 3))->handle();
        $this->assertSame(0, $this->asked);
        $this->assertNull(Cache::get(CheckSitemapSlice::KEY));

        // One from another version, or broken: a new walk.
        Cache::put(CheckSitemapSlice::KEY, ['token' => 'x', 'at' => now()->subHour()->getTimestamp(), 'walk' => ['next' => 'nine']], now()->addHour());
        (new CheckSitemapSlice(pages: 3))->handle();
        $this->assertSame(3, Cache::get(CheckSitemapSlice::KEY)['walk']['next']);

        // Left longer than it's kept: gone, and next Wednesday's begins afresh.
        $this->travel(CheckSitemapSlice::KEEP_HOURS * 60 + 1)->minutes();
        $this->assertNull(Cache::get(CheckSitemapSlice::KEY));
        $this->assertFalse(CheckSitemapSlice::due());
        $this->walk(new CheckSitemapSlice(pages: 50));
        $this->assertNotNull(SitemapProblems::latest());
    }

    public function test_the_scheduler_only_queues_the_weekly_and_the_deploys_walk_for_the_long_worker(): void
    {
        $events = collect(app(Schedule::class)->events());
        $this->assertSame([], $events->filter(static fn (Event $e): bool => str_contains((string) $e->command, 'app:sitemap:check'))->all());
        $weekly = $events->first(static fn (Event $e): bool => $e->description === 'sitemap-check');
        $deploy = $events->first(static fn (Event $e): bool => $e->description === 'sitemap-check-deploy');
        $this->assertInstanceOf(Event::class, $weekly);
        $this->assertInstanceOf(Event::class, $deploy);
        $this->assertSame(['31 5 * * 3', '10-59/15 * * * *'], [$weekly->expression, $deploy->expression]);
        $this->assertTrue($weekly->onOneServer);
        $this->assertTrue($deploy->onOneServer);

        // The quarter hour queues one only while the kept result has problems from another build (or a walk died).
        config(['app.build' => 'build-a']);
        $this->assertTrue($weekly->filtersPass(app()));
        $this->assertFalse($deploy->filtersPass(app()));
        SitemapProblems::save(self::BASE, ['In the sitemap, but says noindex: '.self::BASE.'/quiet']);
        $this->assertFalse($deploy->filtersPass(app()));
        config(['app.build' => 'build-b']);
        $this->assertTrue($deploy->filtersPass(app()));

        $weekly->run(app());
        $deploy->run(app());
        Queue::assertPushed(CheckSitemapSlice::class, static fn (CheckSitemapSlice $job): bool => ! $job->ifNewBuild && $job->token === null
            && $job->connection === 'database_long' && $job->queue === 'long');
        // The weekly start was still queued, so the deploy's (the same start) wasn't queued beside it.
        $this->assertCount(1, Queue::pushed(CheckSitemapSlice::class));

        // Never on a self-hosted install.
        config(['selfhost.enabled' => true]);
        $this->assertFalse($weekly->filtersPass(app()));
        $this->assertFalse($deploy->filtersPass(app()));

        // A slice ends before the job may, the job before the queue would hand it out again, and a walk counts as dead
        // only after a slice could have ended.
        $job = new CheckSitemapSlice;
        $this->assertSame([1, CheckSitemapSlice::PAGES], [$job->tries, $job->pages]);
        $this->assertLessThan($job->timeout, CheckSitemapSlice::SECONDS + 3 * 30 + 4);
        $this->assertLessThan(config('queue.connections.database_long.retry_after'), $job->timeout);
        $this->assertGreaterThanOrEqual($job->timeout, $job->uniqueFor);
        $this->assertGreaterThan(config('queue.connections.database_long.retry_after'), CheckSitemapSlice::STALE_SECONDS);
    }

    /** Runs a walk's slices as the long worker would, each the one the last queued, and says how many ran. */
    private function walk(CheckSitemapSlice $first): int
    {
        $ran = 0;
        $job = $first;

        while ($job !== null) {
            $before = Queue::pushed(CheckSitemapSlice::class)->count();
            $job->handle();
            $ran++;
            $pushed = Queue::pushed(CheckSitemapSlice::class);
            $job = $pushed->count() > $before ? $pushed->last() : null;
        }

        return $ran;
    }

    /**
     * Our site, with a page of every kind of problem: in the sitemap and gone, redirected, off site, with no canonical,
     * another's, a shared one, noindex or disallowed; and linked from the pages but not in the sitemap, indexable (from
     * every page), redirected, gone, noindex on purpose or disallowed.
     */
    private function site(): void
    {
        $listed = ['/', '/a', '/b', '/c', '/d', '/e', '/f', '/g', '/gone', '/moved', '/bare', '/slash', '/twin-a', '/twin-b', '/quiet', '/admin/listed', 'https://elsewhere.example.org/page'];
        $locs = implode('', array_map(static fn (string $p): string => '<url><loc>'.(str_starts_with($p, 'https:') ? $p : self::BASE.$p).'</loc></url>', $listed));
        $footer = '<a href="/unlisted">u</a><a href="/hidden">h</a><a href="/old#top">o</a><a href="/lost">l</a><a href="/admin/secret">s</a><a href="/a">a</a><a href="/b?x=1">q</a>';
        $page = static fn (string $canonical, string $head = ''): string => '<html><head>'.($canonical !== '' ? '<link rel="canonical" href="'.$canonical.'">' : '').$head."</head><body>{$footer}</body></html>";

        Http::fake(function (Request $request) use ($locs, $page) {
            $this->asked++;
            $path = (string) (parse_url($request->url(), PHP_URL_PATH) ?? '/');

            return match ($path) {
                '/robots.txt' => Http::response("User-agent: *\nDisallow: /admin\n"),
                '/sitemap.xml' => Http::response("<urlset>{$locs}</urlset>"),
                '/gone', '/lost' => Http::response('', $path === '/gone' ? 404 : 410),
                '/moved', '/old' => Http::response('', 301, ['Location' => self::BASE.'/']),
                '/bare' => Http::response($page('')),
                '/slash' => Http::response($page(self::BASE.'/slash/')),
                '/twin-a', '/twin-b' => Http::response($page(self::BASE.'/twin')),
                '/quiet', '/hidden' => Http::response($page(self::BASE.$path, '<meta name="robots" content="noindex">')),
                default => Http::response($page(self::BASE.$path)),
            };
        });
    }
}
