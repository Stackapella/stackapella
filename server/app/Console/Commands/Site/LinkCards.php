<?php

declare(strict_types=1);

namespace App\Console\Commands\Site;

use App\Support\Pages\YourChoirStage;
use Illuminate\Console\Command;
use RuntimeException;

/**
 * What tool/link_cards.py draws, as JSON: `ready`, the link pictures that are files in the repo (home's and Fly the Song's,
 * each with its words), and `choir`, "Hear yourself as a choir"'s own two. The server draws every other page's itself (LinkCards).
 */
final class LinkCards extends Command
{
    /** The songs with a Fly the Song card of their own: a first flight's, Row and the next one offered, each tune and its harmony parts. */
    private const FLOWN = ['twinkle-twinkle-little-star', 'row-row-row', 'amazing-grace'];

    protected $signature = 'app:site:link-cards';

    protected $description = 'List the link pictures tool/link_cards.py draws, with their words, as JSON';

    public function handle(): int
    {
        $this->line((string) json_encode(['ready' => $this->ready(), 'choir' => YourChoirStage::cards()], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));

        return self::SUCCESS;
    }

    /**
     * Home and the game in each language the site is in; the game's songs in English, as the app's page says what a link is
     * in English to everyone.
     *
     * @return list<array{name: string, label: string, title: string, em: string, line: string, plane: bool}>
     */
    private function ready(): array
    {
        $before = app()->getLocale();
        $cards = [];

        foreach (['en' => '', 'es' => 'es-'] as $language => $prefix) {
            app()->setLocale($language);
            $cards[] = ['name' => $prefix.'home', 'label' => '', 'title' => (string) __('pages.landing.headline'), 'em' => (string) __('pages.landing.headline_em'), 'line' => (string) __('site.link_card.home'), 'plane' => false];
            $cards[] = ['name' => 'fly/'.$prefix.'fly-the-song', 'label' => (string) __('site.link_card.game'), 'title' => $this->game(), 'em' => '', 'line' => '', 'plane' => true];
        }

        app()->setLocale('en');

        foreach (self::FLOWN as $slug) {
            $song = $this->song($slug);

            foreach (array_filter((array) ($song['parts'] ?? []), 'is_array') as $part) {
                $tune = ($part['melody'] ?? false) === true;
                $cards[] = [
                    'name' => 'fly/'.$slug.($tune ? '' : '-'.$part['key']), 'label' => $this->game(),
                    'title' => trim((string) preg_replace('/\s*\([^)]*\)$/', '', (string) $song['title'])), 'em' => '',
                    'line' => $tune ? '' : (string) __('site.link_card.part', ['part' => mb_strtolower((string) ($part['name'] ?? $part['key']))]), 'plane' => true,
                ];
            }
        }

        app()->setLocale($before);

        return $cards;
    }

    /**
     * A song from its file, so drawing needs no library in the database.
     *
     * @return array<string, mixed>
     */
    private function song(string $slug): array
    {
        foreach ((array) config('templates.folders') as $folder) {
            $file = "{$folder}/{$slug}.json";

            if (is_file($file)) {
                return (array) json_decode((string) file_get_contents($file), true, 512, JSON_THROW_ON_ERROR);
            }
        }

        throw new RuntimeException("No song file for {$slug}: link the content first (tool/content.sh link).");
    }

    private function game(): string
    {
        return (string) __('games.fly.headline');
    }
}
