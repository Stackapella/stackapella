<?php

declare(strict_types=1);

namespace App\Support\Sharing;

use App\Jobs\MakeLinkCard;
use App\Services\Sharing\PaperCard;
use App\Support\Http\Hosts;
use App\Support\Http\StaticVersions;
use Illuminate\Cache\RateLimiter;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Storage;

/**
 * The pictures shown when a link to a page is shared, each drawn once and kept on the public media bucket by what it says
 * (LinkCard), so new words are a new file. A page only ever asks for an address: a card that isn't there yet is drawn by a
 * queued job, asked for once however many visits come meanwhile and at most PER_MINUTE in all, and until then the page has
 * home's picture. Home's own and the game's are files in the repo (`ready`), so the most shared links never wait.
 */
final class LinkCards
{
    /** Bumped when the cards' look changes, their paintings included: every card is then drawn again, at a new address. */
    private const DESIGN = 1;

    /** The most drawings asked for in a minute, whoever is asking: a crawler reading every page keeps nobody's email waiting. */
    public const PER_MINUTE = 30;

    private const CACHE = 'public, max-age=31536000, immutable';

    private const LIMIT = 'link-cards';

    public function __construct(private readonly PaperCard $paper) {}

    public function url(LinkCard $card): string
    {
        if (! $card->writable()) {
            return self::fallback();
        }

        $key = self::key($card);

        if (Cache::get('link-card:'.$key) === true) {
            return Storage::disk('media')->url($key);
        }

        // One ask for each card while it's being drawn, and only so many a minute: past that, the next visit asks. Counted on
        // this instance, as the public pages' own limit is (Throttle): a page view keeps no counter in the database.
        $limiter = new RateLimiter(Cache::store((string) config('cache.instance_store')));

        if (! $limiter->tooManyAttempts(self::LIMIT, self::PER_MINUTE) && Cache::add('link-card-making:'.$key, true, now()->addMinutes(10))) {
            $limiter->hit(self::LIMIT);
            MakeLinkCard::dispatch($card->place, $card->label, $card->title, $card->line);
        }

        return self::fallback();
    }

    /**
     * Draw the card, unless its file is there already, and remember that it is. Whether it was drawn.
     */
    public function make(LinkCard $card): bool
    {
        if (! $card->writable()) {
            return false;
        }

        $key = self::key($card);
        $new = $this->missing($card);

        if ($new) {
            Storage::disk('media')->put($key, $this->paper->render($card), ['visibility' => 'public', 'ContentType' => 'image/jpeg', 'CacheControl' => self::CACHE]);
        }

        Cache::forever('link-card:'.$key, true);
        Cache::forget('link-card-making:'.$key);

        return $new;
    }

    /** Whether the card's file is still to be drawn, asking the bucket itself. */
    public function missing(LinkCard $card): bool
    {
        return ! Storage::disk('media')->exists(self::key($card));
    }

    /** Home's picture, in the page's language: for home, for a page whose own isn't drawn yet, and for one that gets none. */
    public static function fallback(): string
    {
        return self::ready('home') ?? Hosts::public('/icons/og-landing.png');
    }

    /**
     * A picture that's a file in the repo (web/icons/og/<name>.jpg, or es-<name>.jpg for a Spanish page; drawn by
     * tool/link_cards.py ready), its address with its content's hash; null when there's none.
     */
    public static function ready(string $name): ?string
    {
        $web = dirname(base_path()).'/web';
        $locale = app()->getLocale();
        $files = ["/icons/og/{$name}.jpg"];

        if ($locale !== 'en') {
            array_unshift($files, '/icons/og/'.ltrim(dirname($name).'/', './').$locale.'-'.basename($name).'.jpg');
        }

        foreach ($files as $file) {
            if (is_file($web.$file)) {
                return Hosts::public(StaticVersions::url($web, $file));
            }
        }

        return null;
    }

    /** By what the card shows, so new words or a new look are a new file (no app or CDN keeps a stale one). */
    public static function key(LinkCard $card): string
    {
        return 'cards/links/'.substr(hash('sha256', implode("\n", [self::DESIGN, $card->place, $card->label, $card->title, $card->line])), 0, 24).'.jpg';
    }
}
