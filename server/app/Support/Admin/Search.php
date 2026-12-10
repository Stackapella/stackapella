<?php

declare(strict_types=1);

namespace App\Support\Admin;

use App\Models\Setting;
use App\Services\Google\SearchConsoleClient;
use App\Support\Ops\Readiness;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use stdClass;
use Throwable;

/**
 * Admin > Growth > Search (docs/search-console.md): Search Console's last 28 days by page and by
 * query, synced daily into `search_console_rows`, the sitemaps' status, and the pages to improve,
 * which marketing works through (titles, descriptions, content).
 */
final class Search
{
    /** The setting the last sync's range, sitemaps and any error are kept in. */
    public const SETTING = 'search_console';

    /** Days of data, ending this many days ago (Search Console lags about 3 days). */
    public const DAYS = 28;

    public const LAG = 3;

    /** A page to improve: at least this many impressions, and a CTR under this or a position in this range. */
    public const MIN_IMPRESSIONS = 50;

    public const LOW_CTR = 0.02;

    public const NEAR_TOP = [8.0, 20.0];

    /** The weekly list of searches with no good page of ours (app:search-console:gaps), kept here. */
    public const GAPS = 'search_gaps';

    /** A search with no good page: at least this many impressions, and none of our pages on its first page of results. */
    public const GAP_MIN_IMPRESSIONS = 10;

    public const GAP_POSITION = 10.0;

    public const GAP_LIMIT = 30;

    public function __construct(private readonly SearchConsoleClient $client) {}

    /**
     * Replaces the kept rows with the last 28 days. A failure keeps the last good rows and records
     * the error for the doctor and the page.
     */
    public function sync(): ?string
    {
        $to = now()->utc()->subDays(self::LAG)->toDateString();
        $from = now()->utc()->subDays(self::LAG + self::DAYS - 1)->toDateString();

        try {
            $pages = $this->client->rows('page', $from, $to);
            $queries = $this->client->rows('query', $from, $to);
            $sitemaps = $this->client->sitemaps();
        } catch (Throwable $e) {
            $error = Str::limit($e->getMessage(), 300);
            Readiness::stamp(self::SETTING, [...$this->state(), 'failedAt' => now()->utc()->toIso8601ZuluString(), 'error' => $error]);

            return $error;
        }

        DB::transaction(function () use ($pages, $queries): void {
            DB::table('search_console_rows')->delete();

            foreach (['page' => $pages, 'query' => $queries] as $dimension => $rows) {
                foreach (array_chunk($rows, 500) as $chunk) {
                    DB::table('search_console_rows')->insert(array_map(static fn (array $r): array => [
                        'dimension' => $dimension, 'key' => mb_substr($r['key'], 0, 500), 'clicks' => $r['clicks'], 'impressions' => $r['impressions'],
                        'ctr' => round($r['ctr'], 4), 'position' => round($r['position'], 2),
                    ], $chunk));
                }
            }
        });

        Readiness::stamp(self::SETTING, ['at' => now()->utc()->toIso8601ZuluString(), 'from' => $from, 'to' => $to, 'sitemaps' => $sitemaps, 'failedAt' => null, 'error' => null]);

        return null;
    }

    /**
     * Weekly (coordinator, 2026-12-10): the searches people make where Google shows us but none of our pages makes its
     * first page, with the closest page we have and what kind of search it is (a song's part, rehearsal tracks), so the
     * missing page gets written. From the last sync's searches, and Google's searches by page for the same days.
     * Google's own totals only; nothing about anyone.
     */
    public function gaps(): ?string
    {
        $state = $this->state();

        if (! isset($state['from'], $state['to'])) {
            return 'no sync yet';
        }

        $searches = DB::table('search_console_rows')->where('dimension', 'query')->where('impressions', '>=', self::GAP_MIN_IMPRESSIONS)
            ->where('position', '>', self::GAP_POSITION)->orderByDesc('impressions')->orderBy('key')->limit(self::GAP_LIMIT)->get();

        try {
            $byPage = $searches->isEmpty() ? [] : $this->client->query(['query', 'page'], (string) $state['from'], (string) $state['to'], 5000);
        } catch (Throwable $e) {
            return Str::limit($e->getMessage(), 300);
        }

        // Each search's closest page: the best average position, then the most impressions.
        $closest = [];

        foreach ($byPage as $row) {
            [$query, $page] = [$row['keys'][0] ?? '', $row['keys'][1] ?? ''];
            $best = $closest[$query] ?? null;

            if ($best === null || $row['position'] < $best['position'] || ($row['position'] === $best['position'] && $row['impressions'] > $best['impressions'])) {
                $closest[$query] = ['page' => $page, 'position' => $row['position'], 'impressions' => $row['impressions']];
            }
        }

        $items = $searches->map(static fn (stdClass $r): array => [
            'query' => (string) $r->key,
            'kind' => self::kind((string) $r->key),
            'impressions' => (int) $r->impressions,
            'position' => (float) $r->position,
            'page' => $closest[(string) $r->key]['page'] ?? null,
        ])->all();

        Setting::query()->updateOrCreate(['key' => self::GAPS], ['value' => ['at' => now()->utc()->toIso8601ZuluString(), 'from' => $state['from'], 'to' => $state['to'], 'items' => $items]]);

        return null;
    }

    /**
     * What a search asks for: a song's part, rehearsal or learning tracks, or something else.
     */
    public static function kind(string $query): string
    {
        $q = mb_strtolower($query);

        return match (true) {
            (bool) preg_match('/\b(rehearsal|learning|practice|practise|part)[- ]?tracks?\b|\btracks?\b/u', $q) => 'tracks',
            (bool) preg_match('/\b(soprano|alto|tenor|bass|baritone|treble|mezzo|satb|ssa|ssaa|ttbb|harmony|harmonies|part|parts)\b/u', $q) => 'part',
            default => 'other',
        };
    }

    /**
     * admin.search.show.
     *
     * @return array<string, mixed>
     */
    public function show(): array
    {
        $state = $this->state();
        $rows = fn (string $dimension, string $order, int $limit): array => DB::table('search_console_rows')->where('dimension', $dimension)
            ->orderByDesc($order)->orderByDesc('impressions')->orderBy('key')->limit($limit)->get()->map(fn (stdClass $r): array => self::row($r))->all();
        $total = DB::table('search_console_rows')->where('dimension', 'page')->selectRaw('coalesce(sum(clicks), 0) as clicks, coalesce(sum(impressions), 0) as impressions')->first();
        $clicks = (int) ($total->clicks ?? 0);
        $impressions = (int) ($total->impressions ?? 0);

        $improve = DB::table('search_console_rows')->where('dimension', 'page')->where('impressions', '>=', self::MIN_IMPRESSIONS)
            ->where(fn ($q) => $q->where('ctr', '<', self::LOW_CTR)->orWhereBetween('position', self::NEAR_TOP))
            ->orderByDesc('impressions')->orderBy('key')->limit(25)->get()
            ->map(fn (stdClass $r): array => [...self::row($r), 'reasons' => array_values(array_filter([
                (float) $r->ctr < self::LOW_CTR ? 'lowCtr' : null,
                (float) $r->position >= self::NEAR_TOP[0] && (float) $r->position <= self::NEAR_TOP[1] ? 'nearTop' : null,
            ]))])->all();

        return [
            'connected' => $this->client->configured(),
            'syncedAt' => $state['at'] ?? null,
            'from' => $state['from'] ?? null,
            'to' => $state['to'] ?? null,
            'error' => $state['error'] ?? null,
            'totals' => ['clicks' => $clicks, 'impressions' => $impressions, 'ctr' => $impressions > 0 ? round($clicks / $impressions, 4) : 0],
            'pages' => $rows('page', 'clicks', 50),
            'queries' => $rows('query', 'clicks', 50),
            'toImprove' => $improve,
            'sitemaps' => array_values((array) ($state['sitemaps'] ?? [])),
            'gaps' => $this->gapsShown(),
            'rules' => ['minImpressions' => self::MIN_IMPRESSIONS, 'lowCtr' => self::LOW_CTR, 'nearTop' => self::NEAR_TOP, 'gapMinImpressions' => self::GAP_MIN_IMPRESSIONS, 'gapPosition' => self::GAP_POSITION],
        ];
    }

    /**
     * The last weekly list, or null before the first.
     *
     * @return array{at: string, from: string, to: string, items: list<array<string, mixed>>}|null
     */
    private function gapsShown(): ?array
    {
        $value = Setting::query()->where('key', self::GAPS)->value('value');

        return is_array($value) && isset($value['at']) ? ['at' => (string) $value['at'], 'from' => (string) $value['from'], 'to' => (string) $value['to'], 'items' => array_values(array_map(static fn (array $i): array => ['query' => $i['query'], 'kind' => $i['kind'], 'impressions' => $i['impressions'], 'position' => $i['position'], 'page' => $i['page']], array_filter((array) $value['items'], 'is_array')))] : null;
    }

    /**
     * @return array<string, mixed>
     */
    public function state(): array
    {
        $value = Setting::query()->where('key', self::SETTING)->value('value');

        return is_array($value) ? $value : [];
    }

    /**
     * @return array{key: string, clicks: int, impressions: int, ctr: float, position: float}
     */
    private static function row(stdClass $r): array
    {
        return ['key' => (string) $r->key, 'clicks' => (int) $r->clicks, 'impressions' => (int) $r->impressions, 'ctr' => (float) $r->ctr, 'position' => (float) $r->position];
    }
}
