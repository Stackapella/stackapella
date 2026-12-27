<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Support\Pages\SongParts;
use App\Support\Pages\VoiceCollections;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\BetaFixtures;
use Tests\TestCase;

/**
 * The collections by voice (/songs/alto-parts and the rest, VoiceCollections; docs/next-features-2026-11-29.md,
 * feature 3): every open song's part of that name, easiest first, each a row to its part page tagged voice-list; an
 * ItemList and a trail; in the sitemap and linked from /songs and the voice-type pages; never thin.
 */
final class VoiceCollectionsTest extends TestCase
{
    use BetaFixtures;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['app.is_nexus' => true, 'app.coming_soon' => false]);
        $this->catalogue();
    }

    public function test_each_voice_page_lists_every_open_songs_part_of_that_name_easiest_first(): void
    {
        foreach (VoiceCollections::VOICES as $slug => $key) {
            $parts = app(VoiceCollections::class)->parts($slug);
            $this->assertGreaterThanOrEqual(4, count($parts), $slug);

            // Every open song with a part of this name, once, and only those parts.
            $with = [];
            foreach (app(SongParts::class)->songs() as $template) {
                if (in_array($key, array_column(SongParts::parts($template), 'key'), true)) {
                    $with[] = '/songs/'.$template->slug.'/'.$key;
                }
            }
            $this->assertEqualsCanonicalizing($with, array_column($parts, 'url'), $slug);
            $this->assertSame([$key], array_values(array_unique(array_column($parts, 'key'))), $slug);
            // Which pages are open is told by counting them: the same number as the page lists.
            $this->assertSame(count($parts), app(SongParts::class)->songsByPart()[$key] ?? 0, $slug);

            // Easiest first: the levels never go back down the page.
            $levels = array_map(static fn (?string $level): int => $level === null ? count(SongParts::LEVELS) : (int) array_search($level, SongParts::LEVELS, true), array_column($parts, 'level'));
            $sorted = $levels;
            sort($sorted);
            $this->assertSame($sorted, $levels, $slug);

            $page = $this->get(VoiceCollections::path($slug))->assertOk()
                ->assertSee('<title>'.e(__('site.voice_collections.'.$slug.'.title')), false)
                ->assertSee('"@type":"ItemList"', false)
                ->assertSee('"@type":"BreadcrumbList"', false)
                ->assertSee('<link rel="canonical" href="'.e(url(VoiceCollections::path($slug))), false);
            foreach ($parts as $part) {
                $page->assertSee('href="'.$part['url'].'?ref=voice-list"', false);
            }
        }
        $this->assertContains(VoiceCollections::REF, (array) config('counts.sources'));
    }

    public function test_the_pages_are_in_the_sitemap_and_linked_from_songs_and_the_voice_types(): void
    {
        $sitemap = (string) $this->get('/sitemap.xml')->getContent();
        $songs = $this->get('/songs')->assertOk()->assertSee(__('site.voice_collections.line'));
        foreach (VoiceCollections::slugs() as $slug) {
            $this->assertStringContainsString(VoiceCollections::path($slug).'<', $sitemap);
            $songs->assertSee('href="'.VoiceCollections::path($slug).'"', false);
        }

        $this->get('/voice-types/alto')->assertOk()->assertSee('href="/songs/alto-parts"', false)->assertDontSee('href="/songs/tenor-parts"', false);
        // A baritone sings either men's part, so its page links both.
        $this->get('/voice-types/baritone')->assertOk()->assertSee('href="/songs/bass-parts"', false)->assertSee('href="/songs/tenor-parts"', false);
    }

    public function test_spanish_has_its_own_words(): void
    {
        $this->get('/es/songs/alto-parts')->assertOk()->assertSee('Voz de contralto en el coro', false)->assertSee('Voces de contralto');
    }

    public function test_a_voice_without_a_page_is_a_real_404(): void
    {
        $this->get('/songs/baritone-parts')->assertNotFound();
    }
}
