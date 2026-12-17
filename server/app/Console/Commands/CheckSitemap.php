<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Support\Http\Hosts;
use App\Support\Ops\SitemapProblems;
use App\Support\Site\SitemapCheck;
use App\Support\Site\SitemapFetch;
use Illuminate\Console\Command;

/**
 * Walks our sitemap as a search engine would and names every page that can't be indexed, grouped
 * by why (SitemapCheck). Read-only and polite: one request at a time, a pause between them, our
 * own User-Agent and nothing about anyone in any header (SitemapFetch). Exits 1 when it finds a problem.
 *
 *   php artisan app:sitemap:check --base=https://stackapella.com
 *
 * The whole walk in this one process, for a person. Production's weekly run (Wednesdays early, before
 * Hillel's weekly search review) and its check after a deploy while the kept result has problems are
 * the same walk in slices on the long worker (CheckSitemapSlice): it takes about 35 minutes, too long
 * for the scheduler's memory and for one queued job. What either finds shows in Readiness and admin's overview.
 */
final class CheckSitemap extends Command
{
    /** Who we are to the server we ask: no person, no address. */
    public const USER_AGENT = SitemapFetch::USER_AGENT;

    protected $signature = 'app:sitemap:check
        {--base= : The site to check (default: our public site)}
        {--delay=300 : Milliseconds between requests}
        {--all : List every address, not the first 5 of each kind}
        {--save : Keep the result for Readiness and admin}
        {--if-new-build : Only when the last kept result has problems and came from another build (implies --save)}';

    protected $description = 'Check every sitemap page can be indexed (200, its own canonical, no noindex, allowed) and every hub-linked page is in it';

    public function handle(): int
    {
        if ($this->option('if-new-build') && ! SitemapProblems::recheckDue()) {
            $this->info('Nothing to check again: the last kept result is clean or from this build.');

            return self::SUCCESS;
        }

        $base = rtrim((string) ($this->option('base') ?: Hosts::publicUrl()), '/');
        $fetch = new SitemapFetch(max(0, (int) $this->option('delay')), fn (string $warning) => $this->warn($warning));

        $this->line("Checking {$base}/sitemap.xml...");
        $problems = (new SitemapCheck($fetch(...)))->run($base);
        $this->line("{$fetch->asked} pages asked.");

        if ($this->option('save') || $this->option('if-new-build')) {
            SitemapProblems::save($base, SitemapCheck::lines($problems));
        }

        if ($problems === []) {
            $this->info('Every sitemap page can be indexed, and every page they link to is in the sitemap or says noindex.');

            return self::SUCCESS;
        }

        foreach ($problems as $kind => $found) {
            $this->newLine();
            $this->error(SitemapCheck::KINDS[$kind].': '.count($found));

            foreach ($this->option('all') ? $found : array_slice($found, 0, 5) as $problem) {
                $this->line('  '.$problem['url'].($problem['detail'] !== '' ? ' ('.$problem['detail'].')' : ''));
            }
        }

        return self::FAILURE;
    }
}
