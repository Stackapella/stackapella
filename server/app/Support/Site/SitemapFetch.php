<?php

declare(strict_types=1);

namespace App\Support\Site;

use Closure;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Sleep;
use Throwable;

/**
 * The sitemap check's one GET (SitemapCheck's $fetch), for the command and the long worker's slices alike: polite (one
 * request at a time, a pause between them), our own User-Agent and nothing about anyone in any header, never following
 * a redirect. Only HTTP out: nothing of a request of ours (locale, session, who's signed in) is touched, so it can run
 * inside a queue worker.
 */
final class SitemapFetch
{
    /** Who we are to the server we ask: no person, no address. */
    public const USER_AGENT = 'StackapellaSitemapCheck/1.0';

    /** Milliseconds between requests: under the 120 pages a minute one visitor may ask for (.do/nginx.conf). */
    public const DELAY = 800;

    /** How many requests it has made. */
    public int $asked = 0;

    /**
     * @param  (Closure(string): void)|null  $warn  told when a page couldn't be reached at all
     */
    public function __construct(private readonly int $delay = self::DELAY, private readonly ?Closure $warn = null) {}

    /**
     * @return array{status: int, headers: array<string, string>, body: string}
     */
    public function __invoke(string $url): array
    {
        if ($this->asked++ > 0 && $this->delay > 0) {
            Sleep::usleep($this->delay * 1000);
        }

        try {
            $response = Http::withHeaders(['User-Agent' => self::USER_AGENT, 'Accept' => 'text/html,application/xml;q=0.9,*/*;q=0.8'])
                ->withoutRedirecting()->timeout(30)
                // Again only when the connection failed: an answer, even an error, is the answer.
                ->retry(2, 2000, static fn (?Throwable $e): bool => $e instanceof ConnectionException, throw: false)->get($url);
        } catch (ConnectionException $e) {
            if ($this->warn !== null) {
                ($this->warn)("{$url}: {$e->getMessage()}");
            }

            return ['status' => 0, 'headers' => [], 'body' => ''];
        }

        return [
            'status' => $response->status(),
            'headers' => array_change_key_case(array_map(static fn (array $values): string => implode(', ', $values), $response->headers())),
            'body' => $response->body(),
        ];
    }
}
