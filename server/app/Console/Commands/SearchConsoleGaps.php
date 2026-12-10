<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Services\Google\SearchConsoleClient;
use App\Support\Admin\Search;
use Illuminate\Console\Command;

/**
 * Weekly, before Hillel's Wednesday search review: the searches where Google shows us but none of our pages makes the
 * first page, for Admin > Growth > Search (Search::gaps). Quiet until SEARCH_CONSOLE_CREDENTIALS is set.
 */
final class SearchConsoleGaps extends Command
{
    protected $signature = 'app:search-console:gaps';

    protected $description = 'List the searches that find us with no good page of ours';

    public function handle(SearchConsoleClient $client, Search $search): int
    {
        if (! $client->configured()) {
            $this->line('Search Console isn\'t set up (SEARCH_CONSOLE_CREDENTIALS); nothing to do.');

            return self::SUCCESS;
        }

        $error = $search->gaps();
        $this->line($error === null ? 'Searches with no good page listed.' : 'Search Console: '.$error);

        return self::SUCCESS;
    }
}
