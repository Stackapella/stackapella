<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Support\Site\SiteCss;
use Illuminate\Console\Command;

/**
 * What a new release's first public page would make before it could answer, made as the web container starts, before it
 * takes a visitor (.do/start-web.sh): what the site's templates and scripts can show (SiteCss::known), which reads every one
 * of them and is the same for every page and language. It's kept in this container's own file cache, so it's made here and not
 * in the job before a deploy. The start goes on without it: a page makes it then, as before.
 */
final class ReadySite extends Command
{
    protected $signature = 'app:site:ready';

    protected $description = 'Make what the public pages keep for this release, before its first visitor';

    public function handle(): int
    {
        $start = hrtime(true);
        $known = SiteCss::known((string) config('app.web_path'));
        $this->info(sprintf('The public pages are ready: %d classes read in %d ms.', count($known['words']), (hrtime(true) - $start) / 1e6));

        return self::SUCCESS;
    }
}
