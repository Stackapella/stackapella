<?php

declare(strict_types=1);

namespace Tests\Feature\Sharing;

use App\Actions\Templates\SyncOfficialTemplates;
use App\Jobs\MakeLinkCard;
use App\Models\Template;
use App\Models\User;
use App\Services\Sharing\PaperCard;
use App\Support\Flags;
use App\Support\Pages\SongParts;
use App\Support\Sharing\LinkCard;
use App\Support\Sharing\LinkCards;
use App\Support\Sharing\SongCards;
use App\Support\Site\SiteCards;
use App\Support\Site\SitePages;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

/**
 * The pictures shown when a page's link is shared (LinkCards): the page's own title on a torn sheet of paper over its family's
 * painting, asked for by a visit and drawn once by a job, in the page's language, home's picture meanwhile.
 */
final class LinkCardsTest extends TestCase
{
    use RefreshDatabase;

    protected bool $drawsLinkCards = true;

    private function song(string $slug = 'amazing-grace'): Template
    {
        app(SyncOfficialTemplates::class)->handle();

        return Template::query()->official()->with('currentVersion')->where('slug', $slug)->firstOrFail();
    }

    public function test_a_card_is_a_small_jpeg_anyone_can_load_kept_at_an_address_of_its_words(): void
    {
        $cards = app(LinkCards::class);
        $card = new LinkCard('sunset', 'Learn it by ear', 'Amazing Grace', 'Harmony in 4 parts');

        $this->assertTrue($cards->make($card));
        $this->assertFalse($cards->make($card), 'drawn once');
        $url = $cards->url($card);
        $this->assertMatchesRegularExpression('#/cards/links/[0-9a-f]{24}\.jpg$#', $url);

        $jpeg = (string) Storage::disk('media')->get(LinkCards::key($card));
        $this->assertLessThanOrEqual(PaperCard::MAX_BYTES, strlen($jpeg));
        $size = getimagesizefromstring($jpeg);
        $this->assertNotFalse($size);
        $this->assertSame([1200, 630, 'image/jpeg'], [$size[0], $size[1], $size['mime']]);

        // Other words, or the same on another painting, are another file: nobody's app keeps an old one.
        $keys = [LinkCards::key($card), LinkCards::key(new LinkCard('sunset', 'Learn it by ear', 'Amazing Grace', 'The alto part')), LinkCards::key(new LinkCard('night', 'Learn it by ear', 'Amazing Grace', 'Harmony in 4 parts'))];
        $this->assertCount(3, array_unique($keys));
    }

    public function test_a_visit_only_asks_and_a_crowd_asks_once(): void
    {
        Queue::fake();
        $image = 'og:image" content="'.LinkCards::fallback().'"';

        foreach (range(1, 5) as $_) {
            $this->get('/tools/drone')->assertOk()->assertSee($image, false);
        }

        Queue::assertPushed(MakeLinkCard::class, 1);
        $this->assertSame([], Storage::disk('media')->allFiles('cards'), 'nothing is drawn in a visit');

        // Drawn, the next visit has it.
        $card = SiteCards::card('/tools/drone');
        $this->assertNotNull($card);
        app()->call([new MakeLinkCard($card->place, $card->label, $card->title, $card->line), 'handle']);
        $this->get('/tools/drone')->assertSee('og:image" content="'.app(LinkCards::class)->url($card).'"', false);
        Queue::assertPushed(MakeLinkCard::class, 1);
    }

    public function test_a_crawler_reading_every_page_starts_only_so_many_a_minute(): void
    {
        Queue::fake();
        $cards = app(LinkCards::class);
        $all = array_map(static fn (int $n): LinkCard => new LinkCard('night', 'A free guide', "Guide {$n}"), range(1, LinkCards::PER_MINUTE + 5));

        array_map($cards->url(...), $all);
        Queue::assertPushed(MakeLinkCard::class, LinkCards::PER_MINUTE);

        // The rest are asked for by their next visit, once the minute is over.
        $this->travel(61)->seconds();
        array_map($cards->url(...), $all);
        Queue::assertPushed(MakeLinkCard::class, LinkCards::PER_MINUTE + 5);
    }

    public function test_a_card_that_was_never_drawn_is_asked_for_again(): void
    {
        Queue::fake();
        $cards = app(LinkCards::class);
        $card = new LinkCard('night', 'A free guide', 'Warm up');
        $cards->url($card);
        $this->travel(11)->minutes();
        $cards->url($card);
        Queue::assertPushed(MakeLinkCard::class, 2);
    }

    public function test_with_the_cache_emptied_a_card_already_drawn_is_found_and_not_drawn_again(): void
    {
        $cards = app(LinkCards::class);
        $card = new LinkCard('night', 'A free guide', 'Warm up');
        $cards->make($card);
        Storage::disk('media')->put(LinkCards::key($card), 'the one that was there');
        Cache::flush();

        $cards->url($card); // asks, and the job (run at once here) only looks
        $this->assertStringContainsString('/cards/links/', $cards->url($card));
        $this->assertSame('the one that was there', Storage::disk('media')->get(LinkCards::key($card)));
    }

    public function test_a_title_its_lettering_cant_write_keeps_homes_picture(): void
    {
        Queue::fake();
        $this->assertSame(LinkCards::fallback(), app(LinkCards::class)->url(new LinkCard('sunset', 'Learn it by ear', 'הבה נגילה')));
        Queue::assertNothingPushed();
        $this->assertTrue((new LinkCard('sunset', 'Aprende', '¿Qué es “O Haupt voll Blut und Wunden”? Größe, cœur, señal…'))->writable());
    }

    public function test_a_long_headline_is_a_title_and_a_line_under_it(): void
    {
        $said = static fn (string $headline): array => [LinkCard::from('night', '', $headline)->title, LinkCard::from('night', '', $headline)->line];

        $this->assertSame(['How to sing harmony', 'Seven exercises'], $said('How to sing harmony: seven exercises'));
        $this->assertSame(['What is a descant?', 'The high line'], $said('What is a descant? The high line'));
        $this->assertSame(['Vibrato, freely', ''], $said('Vibrato, freely'));
        $this->assertSame('', LinkCard::from('morning', 'Free tools', 'Free tools for singers')->label);
        $this->assertSame(['Don’t say “no”', ''], $said('Don\'t  say "no"'));
    }

    /** Song and part pages have the song's title over what the page is; an invite says so. */
    public function test_a_songs_pages_name_the_song_and_a_parts_page_its_part(): void
    {
        $song = $this->song();
        $said = static fn (?LinkCard $card): array => [$card?->label, $card?->title, $card?->line];

        $this->assertSame(['Learn it by ear', 'Amazing Grace', 'Harmony in 4 parts'], $said(SongCards::card($song, 'learn')));
        $this->assertSame(['Learn it by ear', 'Amazing Grace', 'The alto part'], $said(SongCards::card($song, 'learn', 'alto')));
        $this->assertSame(['Learn it by ear', 'Amazing Grace', 'The melody (soprano)'], $said(SongCards::card($song, 'learn', 'soprano')));
        $this->assertSame(['Join in', 'Amazing Grace', 'Harmony in 4 parts'], $said(SongCards::card($song, 'join')));

        app()->setLocale('es');
        $this->assertSame(['Apréndela de oído', 'Amazing Grace', 'La voz de contralto'], $said(SongCards::card($song, 'learn', 'alto')));
        app()->setLocale('en');

        Queue::fake();
        $this->get('/songs/amazing-grace/alto')->assertOk();
        Queue::assertPushed(MakeLinkCard::class, static fn (MakeLinkCard $job): bool => $job->line === 'The alto part' && $job->title === 'Amazing Grace');
        $this->get('/songs/amazing-grace')->assertOk();
        Queue::assertPushed(MakeLinkCard::class, static fn (MakeLinkCard $job): bool => $job->line === 'Harmony in 4 parts');
    }

    public function test_a_private_songs_title_never_goes_on_a_public_picture(): void
    {
        Queue::fake();
        $private = Template::factory()->create(['owner_id' => User::factory()->create()->id, 'visibility' => 'private']);
        $this->assertSame(LinkCards::fallback(), app(SongCards::class)->url($private, 'join'));
        Queue::assertNothingPushed();
    }

    #[TestWith(['en'])]
    #[TestWith(['es'])]
    public function test_every_page_of_the_site_has_a_card_in_its_language_that_can_be_read_in_a_chat(string $language): void
    {
        $this->song();
        app()->setLocale($language);
        $paper = app(PaperCard::class);
        $cards = [];

        foreach (SiteCards::paths() as $path) {
            $card = SiteCards::card($path);
            $this->assertNotNull($card, $path);
            $this->assertTrue($card->writable(), "{$path}: {$card->title}");
            $cards[$path] = $card;
        }

        foreach (Template::query()->official()->with('currentVersion')->get() as $one) {
            $cards['/songs/'.$one->slug] = SongCards::card($one, 'learn');

            foreach (array_column(SongParts::parts($one), 'key') as $part) {
                $cards["/songs/{$one->slug}/{$part}"] = SongCards::card($one, 'learn', $part);
            }
        }

        $small = [];

        foreach (array_filter($cards) as $path => $card) {
            if ($card->writable() && $paper->titleSize($card) < 48) {
                $small[] = "{$path}: {$card->title}";
            }
        }

        $this->assertSame([], $small, 'a chat shows the picture about 300 px wide: a shorter title, or a title and a line');
        $this->assertGreaterThan(150, count($cards));
    }

    public function test_a_page_with_no_card_takes_the_nearest_above_it_and_a_spanish_page_its_own_words(): void
    {
        Queue::fake();
        SitePages::image('https://stackapella.test/tools/drone/anything');
        Queue::assertPushed(MakeLinkCard::class, static fn (MakeLinkCard $job): bool => $job->title === SiteCards::card('/tools/drone')?->title);

        $this->assertSame(LinkCards::fallback(), SitePages::image('https://stackapella.test/nothing-here'));
        $this->assertSame(LinkCards::fallback(), SitePages::image('https://stackapella.test/'));

        $this->get('/es/tools/drone')->assertOk();
        Queue::assertPushed(MakeLinkCard::class, static fn (MakeLinkCard $job): bool => $job->label === 'Una herramienta gratis');
    }

    public function test_homes_and_the_games_pictures_are_files_that_are_there_and_light(): void
    {
        $web = dirname(base_path()).'/web/icons/og/';
        $names = ['home', 'es-home', 'fly/fly-the-song', 'fly/es-fly-the-song'];

        foreach (['twinkle-twinkle-little-star', 'row-row-row', 'amazing-grace'] as $song) {
            array_push($names, "fly/{$song}", "fly/{$song}-alto", "fly/{$song}-tenor", "fly/{$song}-bass");
        }

        foreach ($names as $name) {
            $this->assertFileExists("{$web}{$name}.jpg", 'Run: cd server && python3 tool/link_cards.py ready');
            $this->assertSame([1200, 630], array_slice((array) getimagesize("{$web}{$name}.jpg"), 0, 2), $name);
            $this->assertLessThanOrEqual(PaperCard::MAX_BYTES, filesize("{$web}{$name}.jpg"), $name);
        }

        $this->assertStringContainsString('/icons/og/home.jpg?v=', LinkCards::fallback());
        $this->get('/es')->assertSee('/icons/og/es-home.jpg?v=', false);

        app()->setLocale('es');
        $this->assertStringContainsString('/icons/og/fly/es-fly-the-song.jpg?v=', (string) LinkCards::ready('fly/fly-the-song'));
        $this->assertStringContainsString('/icons/og/fly/amazing-grace.jpg?v=', (string) LinkCards::ready('fly/amazing-grace'), 'a picture only in English is shown as it is');
        $this->assertNull(LinkCards::ready('fly/no-such-song'));

        // A post already out names the old PNGs: they stay.
        foreach (['og-landing.png', 'og/tools.png', 'og/fly/fly-the-song.png', 'og/ai-harmony-singing.png'] as $old) {
            $this->assertFileExists(dirname(base_path()).'/web/icons/'.$old);
        }
    }

    public function test_the_command_draws_what_isnt_there_and_a_dry_run_writes_nothing(): void
    {
        $this->song();
        app(Flags::class)->set('lang_es', 'on', null, 'Spanish checked');
        // All but a few are there already: the drawing itself is tested above.
        foreach (['en', 'es'] as $language) {
            app()->setLocale($language);

            foreach (SiteCards::paths() as $path) {
                $card = SiteCards::card($path);

                if ($card !== null && $path !== '/tools/drone') {
                    Storage::disk('media')->put(LinkCards::key($card), 'there');
                }
            }

            foreach (Template::query()->official()->with('currentVersion')->get() as $one) {
                foreach ([null, ...array_column(SongParts::parts($one), 'key')] as $part) {
                    $card = SongCards::card($one, 'learn', $part);
                    $card === null ? null : Storage::disk('media')->put(LinkCards::key($card), 'there');
                }
            }
        }

        app()->setLocale('en');
        $drone = SiteCards::card('/tools/drone');
        $this->assertNotNull($drone);
        $before = count(Storage::disk('media')->allFiles('cards'));

        $this->artisan('app:link-cards --dry-run')->expectsOutputToContain('Nothing was written')->assertSuccessful();
        $this->assertCount($before, Storage::disk('media')->allFiles('cards'));

        $this->artisan('app:link-cards')->expectsOutputToContain('0 failed')->assertSuccessful();
        Storage::disk('media')->assertExists(LinkCards::key($drone));
        app()->setLocale('es');
        Storage::disk('media')->assertExists(LinkCards::key(SiteCards::card('/tools/drone') ?? $drone));
        app()->setLocale('en');
        $this->assertCount($before + 2, Storage::disk('media')->allFiles('cards'));
        $this->assertTrue(Str::startsWith((string) Storage::disk('media')->get(LinkCards::key($drone)), "\xFF\xD8"));
    }
}
