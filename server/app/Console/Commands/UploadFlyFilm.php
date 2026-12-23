<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Support\Site\FlyFilm;
use App\Support\Site\RenderFiles;
use Illuminate\Console\Command;
use RuntimeException;

/**
 * Puts Fly the Song's film and its cards' loop on the media CDN, beside the showreel's folder: checked against the manifest in
 * git (server/public/videos/fly/manifest.json, written by web/tool/fly_loop.py --site), then uploaded as fly/<version>/.
 */
final class UploadFlyFilm extends Command
{
    protected $signature = 'app:fly-film:upload {--from= : The folder of files (default server/public/videos/fly)} {--check : Only check the files}';

    protected $description = 'Upload Fly the Song\'s film and loop to the media CDN';

    public function handle(): int
    {
        $from = $this->option('from');
        $root = realpath(is_string($from) && $from !== '' ? $from : dirname(FlyFilm::manifest()));

        try {
            if ($root === false || ! is_file(FlyFilm::manifest())) {
                throw new RuntimeException('There is no server/public/videos/fly/manifest.json: cut the film with web/tool/fly_loop.py --site first.');
            }
            $names = RenderFiles::check($root, FlyFilm::manifest());
            if (($missing = array_diff([FlyFilm::LOOP, FlyFilm::WIDE, FlyFilm::TALL], $names)) !== []) {
                throw new RuntimeException('The manifest is missing what the pages use: '.implode(', ', $missing).'.');
            }
            $done = $this->option('check') ? null : RenderFiles::send($root, $names, FlyFilm::PREFIX.'/'.FlyFilm::version());
        } catch (RuntimeException $error) {
            $this->error($error->getMessage());

            return self::FAILURE;
        }

        $this->info($done === null
            ? 'The files are fine: '.count($names).', version '.FlyFilm::version().'.'
            : "Uploaded {$done} files (".(count($names) - $done).' already there), version '.FlyFilm::version().'.');

        return self::SUCCESS;
    }
}
