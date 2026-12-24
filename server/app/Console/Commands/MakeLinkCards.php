<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Models\Template;
use App\Support\Languages\Languages;
use App\Support\Languages\SiteLanguages;
use App\Support\Pages\SongParts;
use App\Support\Sharing\LinkCard;
use App\Support\Sharing\LinkCards;
use App\Support\Sharing\SongCards;
use App\Support\Site\SiteCards;
use Illuminate\Console\Command;
use Throwable;

/**
 * Draws every link picture ahead of its page's first visit (LinkCards): the site's pages, the open songs and their parts, in
 * each language that's open. Never needed, as a page asks for its own; run once after the cards' look changes, so no link
 * shows home's picture meanwhile. It writes to the public media bucket. Run again, it draws only what isn't there.
 */
final class MakeLinkCards extends Command
{
    protected $signature = 'app:link-cards {--dry-run : Say how many there are and how many are left, and write nothing}';

    protected $description = 'Draw the pictures shown when a link is shared, ahead of their pages\' first visits';

    public function handle(LinkCards $links, Languages $languages, SongParts $parts): int
    {
        $before = app()->getLocale();
        $cards = [];

        foreach ($languages->offered() as $language) {
            app()->setLocale($language);

            $pages = array_filter(SiteCards::paths(), static fn (string $path): bool => $language === 'en' || SiteLanguages::serves($language, $path));

            foreach ([...array_map(SiteCards::card(...), array_values($pages)), ...$this->songs($parts)] as $card) {
                if ($card !== null && $card->writable()) {
                    $cards[LinkCards::key($card)] = $card;
                }
            }
        }

        app()->setLocale($before);

        if ($this->option('dry-run')) {
            $left = count(array_filter($cards, $links->missing(...)));
            $this->info(count($cards)." link pictures, {$left} of them still to draw. Nothing was written.");

            return self::SUCCESS;
        }

        [$drawn, $failed] = [0, 0];

        foreach ($cards as $card) {
            try {
                $drawn += $links->make($card) ? 1 : 0;
            } catch (Throwable $e) {
                report($e);
                $failed++;
                $this->error("{$card->title}: {$e->getMessage()}");
            }
        }

        $this->info(count($cards)." link pictures: {$drawn} drawn, ".(count($cards) - $drawn - $failed)." there already, {$failed} failed.");

        return $failed === 0 ? self::SUCCESS : self::FAILURE;
    }

    /**
     * Each open song's card, and one for each of its parts that has a page.
     *
     * @return iterable<LinkCard|null>
     */
    private function songs(SongParts $parts): iterable
    {
        $pages = [];

        foreach ($parts->paths() as $path) {
            [, , $slug, $part] = explode('/', $path);
            $pages[$slug][] = $part;
        }

        // A few songs at a time: a song's version carries all its notes.
        foreach (array_chunk(array_map('strval', array_keys($pages)), 25) as $slugs) {
            foreach (Template::query()->listed()->with('currentVersion')->whereIn('slug', $slugs)->get() as $song) {
                yield SongCards::card($song, 'learn');

                foreach ($pages[(string) $song->slug] as $part) {
                    yield SongCards::card($song, 'learn', $part);
                }
            }
        }
    }
}
