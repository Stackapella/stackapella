<?php

declare(strict_types=1);

namespace Tests\Feature\Ops;

use App\Models\User;
use App\Support\Ops\Check;
use App\Support\Ops\Readiness;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * Search Console (docs/search-console.md): off and quiet until its key is set, then a daily sync of
 * the last 28 days by page and by query, and the pages to improve. Google is faked.
 */
final class SearchConsoleTest extends TestCase
{
    use RefreshDatabase;

    private string $publicKey = '';

    /** What Google's search analytics answers with (a fake is set once per test). */
    private int $status = 200;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(Carbon::parse('2026-11-01 05:40:00', 'UTC'));
    }

    private function connect(): void
    {
        $key = openssl_pkey_new(['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA]);
        $this->assertNotFalse($key);
        openssl_pkey_export($key, $private);
        $this->publicKey = (string) (openssl_pkey_get_details($key)['key'] ?? '');
        config(['services.search_console.credentials' => base64_encode((string) json_encode(['client_email' => 'reader@stackapella.iam.gserviceaccount.com', 'private_key' => $private]))]);
    }

    /**
     * @param  array<string, list<array<string, mixed>>>  $rows  by dimension
     */
    private function fakeGoogle(array $rows): void
    {
        Http::fake(function (Request $request) use ($rows) {
            if (str_starts_with($request->url(), 'https://oauth2.googleapis.com/token')) {
                return Http::response(['access_token' => 'ya29.token', 'expires_in' => 3600]);
            }

            if (str_ends_with($request->url(), '/searchAnalytics/query')) {
                return $this->status === 200 ? Http::response(['rows' => $rows[implode(',', $request['dimensions'])] ?? []]) : Http::response(['error' => ['message' => 'User does not have sufficient permission for site']], $this->status);
            }

            return Http::response(['sitemap' => [['path' => 'https://stackapella.com/sitemap.xml', 'errors' => '0', 'warnings' => '1', 'lastDownloaded' => '2026-10-31T22:14:03.000Z']]]);
        });
    }

    private function doctor(): Check
    {
        $check = collect(app(Readiness::class)->run())->first(fn (Check $c): bool => $c->key === 'search_console');
        $this->assertInstanceOf(Check::class, $check);

        return $check;
    }

    public function test_it_stays_off_and_quiet_until_its_key_is_set(): void
    {
        Http::preventStrayRequests();
        $this->artisan('app:search-console:sync')->expectsOutputToContain('nothing to do')->assertSuccessful();
        $this->assertSame([Check::WARN, 'Not set up: Admin > Growth > Search stays empty.'], [$this->doctor()->status, $this->doctor()->message]);

        $this->actingAsAdmin();
        $search = $this->getJson('/api/admin/search');
        $this->assertMatchesContract($search, 'admin.search.show', 200);
        $search->assertJsonPath('data.connected', false)->assertJsonPath('data.syncedAt', null)->assertJsonPath('data.pages', [])->assertJsonPath('data.toImprove', []);
    }

    public function test_a_sync_keeps_the_last_28_days_and_names_the_pages_to_improve(): void
    {
        $this->connect();
        $page = fn (string $path, int $clicks, int $impressions, float $ctr, float $position): array => ['keys' => ['https://stackapella.com'.$path], 'clicks' => $clicks, 'impressions' => $impressions, 'ctr' => $ctr, 'position' => $position];
        $this->fakeGoogle([
            'page' => [
                $page('/', 220, 5000, 0.044, 6.2),                         // doing well
                $page('/courses/perfect-your-pitch', 61, 2900, 0.021, 9.4), // near the top of page one
                $page('/songs/amazing-grace', 18, 2400, 0.0075, 14.8),      // both
                $page('/warmup', 6, 600, 0.01, 3.0),                        // seen high up, rarely clicked
                $page('/blog/one', 0, 40, 0.0, 12.0),                       // too few impressions to say
            ],
            'query' => [['keys' => ['stackapella'], 'clicks' => 150, 'impressions' => 420, 'ctr' => 0.357, 'position' => 1.1]],
        ]);

        $this->artisan('app:search-console:sync')->expectsOutput('Search Console synced.')->assertSuccessful();
        // The last 28 days, ending 3 days ago; a service account's own signed JWT.
        Http::assertSent(fn (Request $r): bool => str_ends_with($r->url(), '/sites/sc-domain%3Astackapella.com/searchAnalytics/query') && $r['startDate'] === '2026-10-02' && $r['endDate'] === '2026-10-29' && $r['dimensions'] === ['page']);
        Http::assertSent(function (Request $r): bool {
            if (! str_starts_with($r->url(), 'https://oauth2.googleapis.com/token')) {
                return false;
            }
            [$head, $claims, $signature] = explode('.', (string) $r['assertion']);
            $decode = fn (string $part): string => (string) base64_decode(strtr($part, '-_', '+/'), true);
            $payload = json_decode($decode($claims), true);

            return openssl_verify($head.'.'.$claims, $decode($signature), $this->publicKey, OPENSSL_ALGO_SHA256) === 1
                && $payload['iss'] === 'reader@stackapella.iam.gserviceaccount.com' && $payload['scope'] === 'https://www.googleapis.com/auth/webmasters.readonly';
        });
        $this->assertSame(6, DB::table('search_console_rows')->count());
        $this->assertSame([Check::PASS, 'Synced 2026-11-01T05:40:00Z.'], [$this->doctor()->status, $this->doctor()->message]);

        $admin = $this->actingAsAdmin();
        $search = $this->getJson('/api/admin/search');
        $this->assertMatchesContract($search, 'admin.search.show', 200);
        $search->assertJsonPath('data.connected', true)->assertJsonPath('data.from', '2026-10-02')->assertJsonPath('data.to', '2026-10-29')->assertJsonPath('data.error', null)
            ->assertJsonPath('data.totals', ['clicks' => 305, 'impressions' => 10940, 'ctr' => 0.0279])
            ->assertJsonPath('data.pages.0.key', 'https://stackapella.com/')
            ->assertJsonPath('data.queries', [['key' => 'stackapella', 'clicks' => 150, 'impressions' => 420, 'ctr' => 0.357, 'position' => 1.1]])
            ->assertJsonPath('data.toImprove', [
                ['key' => 'https://stackapella.com/courses/perfect-your-pitch', 'clicks' => 61, 'impressions' => 2900, 'ctr' => 0.021, 'position' => 9.4, 'reasons' => ['nearTop']],
                ['key' => 'https://stackapella.com/songs/amazing-grace', 'clicks' => 18, 'impressions' => 2400, 'ctr' => 0.0075, 'position' => 14.8, 'reasons' => ['lowCtr', 'nearTop']],
                ['key' => 'https://stackapella.com/warmup', 'clicks' => 6, 'impressions' => 600, 'ctr' => 0.01, 'position' => 3, 'reasons' => ['lowCtr']],
            ])
            ->assertJsonPath('data.sitemaps', [['path' => 'https://stackapella.com/sitemap.xml', 'errors' => 0, 'warnings' => 1, 'lastDownloaded' => '2026-10-31T22:14:03.000Z']]);

        // A failed sync keeps the last good numbers and says why, on the page and in the doctor.
        $this->travel(1)->days();
        $this->status = 403;
        $this->artisan('app:search-console:sync')->expectsOutputToContain('Search Console:')->assertSuccessful();
        $this->assertSame(6, DB::table('search_console_rows')->count());
        $this->assertSame(Check::WARN, $this->doctor()->status);
        $this->assertStringStartsWith('The last sync failed:', $this->doctor()->message);
        $this->actingAsAdmin($admin); // a day on: a fresh second-factor check
        $this->getJson('/api/admin/search')->assertJsonPath('data.syncedAt', '2026-11-01T05:40:00Z')->assertJsonPath('data.toImprove.0.reasons', ['nearTop'])
            ->assertJson(fn ($json) => $json->where('data.error', fn (mixed $e): bool => is_string($e) && $e !== '')->etc());
    }

    public function test_the_local_pull_saves_json_and_compares_the_window_with_the_one_before(): void
    {
        $this->artisan('app:pull-search-console')->expectsOutputToContain('SEARCH_CONSOLE_CREDENTIALS is not set')->assertFailed();

        $this->connect();
        $row = fn (array $keys, int $clicks, int $impressions, float $ctr = 0.02, float $position = 9.0): array => ['keys' => $keys, 'clicks' => $clicks, 'impressions' => $impressions, 'ctr' => $ctr, 'position' => $position];
        Http::fake(function (Request $request) use ($row) {
            $url = $request->url();

            if (str_starts_with($url, 'https://oauth2.googleapis.com/token')) {
                return Http::response(['access_token' => 'ya29.token']);
            }

            if (str_ends_with($url, '/index:inspect')) {
                return Http::response(['inspectionResult' => ['indexStatusResult' => ['verdict' => 'PASS', 'coverageState' => 'Submitted and indexed', 'lastCrawlTime' => '2026-10-30T08:00:00Z', 'googleCanonical' => $request['inspectionUrl']]]]);
            }

            if (str_ends_with($url, '/searchAnalytics/query')) {
                $now = $request['startDate'] === '2026-10-02';
                $rows = match ($request['dimensions'][0] ?? 'totals') {
                    'totals' => [$now ? $row([], 300, 10000, 0.03, 8.5) : $row([], 200, 8000, 0.025, 9.5)],
                    'page' => $now
                        ? [$row(['https://stackapella.com/'], 220, 5000), $row(['https://stackapella.com/songs/amazing-grace'], 10, 2000)]
                        : [$row(['https://stackapella.com/'], 150, 4000), $row(['https://stackapella.com/old'], 0, 900)],
                    default => [$row(['stackapella'], 150, 420, 0.357, 1.1)],
                };

                return Http::response(['rows' => $rows]);
            }

            return Http::response(['sitemap' => [['path' => 'https://stackapella.com/sitemap.xml', 'errors' => 0, 'warnings' => 0]]]);
        });
        $dir = storage_path('framework/testing/search-console-'.uniqid());

        $this->artisan('app:pull-search-console', ['--dir' => $dir, '--inspect' => ['/warmup']])
            ->expectsOutputToContain('2026-10-02 to 2026-10-29, against the 28 days before')
            ->expectsOutputToContain('Biggest impression losses')
            ->expectsOutputToContain('Index status of https://stackapella.com/warmup')
            ->assertSuccessful();
        // The window before is the 28 days just ahead of it.
        Http::assertSent(fn (Request $r): bool => str_ends_with($r->url(), '/searchAnalytics/query') && $r['startDate'] === '2026-09-04' && $r['endDate'] === '2026-10-01' && $r['dimensions'] === ['page']);

        $pull = json_decode((string) file_get_contents($dir.'/latest.json'), true);
        $this->assertCount(2, glob($dir.'/*.json') ?: []);
        $this->assertSame(['2026-10-02', '2026-10-29'], $pull['window']);
        $this->assertSame(['clicks' => 300, 'impressions' => 10000, 'ctr' => 0.03, 'position' => 8.5], $pull['totals']);
        $this->assertSame(200, $pull['previousTotals']['clicks']);
        $this->assertSame('https://stackapella.com/old', $pull['previousPages'][1]['keys'][0]);
        $this->assertSame(['verdict' => 'PASS', 'coverage' => 'Submitted and indexed', 'indexing' => null, 'fetch' => null, 'lastCrawl' => '2026-10-30T08:00:00Z', 'googleCanonical' => 'https://stackapella.com/warmup', 'userCanonical' => null], $pull['inspections']['https://stackapella.com/warmup']);
        // Never written to the database: the pull is this machine's.
        $this->assertSame(0, DB::table('search_console_rows')->count());

        array_map('unlink', glob($dir.'/*') ?: []);
        rmdir($dir);
    }

    public function test_the_local_pull_can_read_one_page_alone(): void
    {
        $this->connect();
        $url = 'https://stackapella.com/songs/example';
        $row = fn (array $keys, int $clicks, int $impressions): array => ['keys' => $keys, 'clicks' => $clicks, 'impressions' => $impressions, 'ctr' => 0.0, 'position' => 9.0];
        $this->fakeGoogle([
            '' => [$row([], 2, 500)],
            'query' => [$row(['example alto'], 0, 40), $row(['example song'], 2, 300)],
            'country' => [$row(['usa'], 2, 500)],
            'device' => [$row(['MOBILE'], 2, 500)],
            'searchAppearance' => [$row(['VIDEO'], 0, 12)],
            'date' => [$row(['2026-10-29'], 1, 480), $row(['2026-10-02'], 1, 20)],
        ]);
        $dir = storage_path('framework/testing/search-console-'.uniqid());

        $this->artisan('app:pull-search-console', ['--dir' => $dir, '--page' => ['/songs/example', $url]])
            ->expectsOutputToContain('/songs/example: 2 clicks, 500 impressions, position 9.0. Searches Google names: 340 of those impressions.')
            ->assertSuccessful();

        // Every read is of that page only, asked once each, and the whole site's latest.json is left alone.
        $asked = Http::recorded(fn (Request $r): bool => str_ends_with($r->url(), '/searchAnalytics/query'))->map(fn (array $pair): array => $pair[0]->data());
        $this->assertSame([[], ['query'], ['country'], ['device'], ['searchAppearance'], ['date']], $asked->pluck('dimensions')->all());
        $this->assertSame([[['filters' => [['dimension' => 'page', 'operator' => 'equals', 'expression' => $url]]]]], $asked->pluck('dimensionFilterGroups')->unique()->values()->all());
        $files = glob($dir.'/*.json') ?: [];
        $this->assertCount(1, $files);
        $this->assertStringStartsWith('pages-', basename($files[0]));
        $read = json_decode((string) file_get_contents($files[0]), true)['pages'][$url];
        $this->assertSame(['clicks' => 2, 'impressions' => 500, 'ctr' => 0, 'position' => 9], $read['totals']);
        $this->assertSame(['totals', 'queries', 'countries', 'devices', 'appearances', 'days'], array_keys($read));

        array_map('unlink', $files);
        rmdir($dir);
    }

    public function test_only_an_admin_reads_it(): void
    {
        $this->actingAs(User::factory()->create());
        $this->getJson('/api/admin/search')->assertForbidden();
    }

    public function test_each_week_the_searches_with_no_good_page_are_listed_with_our_closest_page(): void
    {
        Http::preventStrayRequests();
        $this->artisan('app:search-console:gaps')->expectsOutputToContain('nothing to do')->assertSuccessful();

        $this->connect();
        $search = fn (string $q, int $impressions, float $position): array => ['keys' => [$q], 'clicks' => 0, 'impressions' => $impressions, 'ctr' => 0.0, 'position' => $position];
        $pair = fn (string $q, string $path, int $impressions, float $position): array => ['keys' => [$q, 'https://stackapella.com'.$path], 'clicks' => 0, 'impressions' => $impressions, 'ctr' => 0.0, 'position' => $position];
        $this->fakeGoogle([
            'page' => [],
            'query' => [
                $search('amazing grace alto part', 140, 18.4),
                $search('choir rehearsal tracks', 60, 31.2),
                $search('stackapella', 420, 1.1),             // a good page already
                $search('how to sing harmony', 9, 40.0),      // too few to say
                $search('vocal warm up for choir', 30, 12.5),
            ],
            'query,page' => [
                $pair('amazing grace alto part', '/songs/amazing-grace', 120, 18.0),
                $pair('amazing grace alto part', '/', 20, 45.0),
                $pair('choir rehearsal tracks', '/', 60, 31.2),
            ],
        ]);
        $this->artisan('app:search-console:sync')->assertSuccessful();
        $this->artisan('app:search-console:gaps')->expectsOutput('Searches with no good page listed.')->assertSuccessful();
        Http::assertSent(fn (Request $r): bool => str_ends_with($r->url(), '/searchAnalytics/query') && $r['dimensions'] === ['query', 'page'] && $r['startDate'] === '2026-10-02' && $r['endDate'] === '2026-10-29');

        $this->actingAsAdmin();
        $shown = $this->getJson('/api/admin/search');
        $this->assertMatchesContract($shown, 'admin.search.show', 200);
        $shown->assertJsonPath('data.gaps.at', '2026-11-01T05:40:00Z')->assertJsonPath('data.gaps.items', [
            ['query' => 'amazing grace alto part', 'kind' => 'part', 'impressions' => 140, 'position' => 18.4, 'page' => 'https://stackapella.com/songs/amazing-grace'],
            ['query' => 'choir rehearsal tracks', 'kind' => 'tracks', 'impressions' => 60, 'position' => 31.2, 'page' => 'https://stackapella.com/'],
            ['query' => 'vocal warm up for choir', 'kind' => 'other', 'impressions' => 30, 'position' => 12.5, 'page' => null],
        ]);

        // Its own run, Wednesdays after the morning's sync.
        $event = collect(app(Schedule::class)->events())->first(static fn ($e): bool => $e->description === 'search-gaps');
        $this->assertSame('4 6 * * 3', $event?->expression);
    }
}
