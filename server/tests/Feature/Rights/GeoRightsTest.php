<?php

declare(strict_types=1);

namespace Tests\Feature\Rights;

use App\Enums\TemplateAccess;
use App\Http\Controllers\Public\SongPagesController;
use App\Models\Template;
use App\Models\TemplateVersion;
use App\Models\User;
use App\Support\Flags;
use App\Support\Rights\RightsHere;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\Contract\AssertsContract;
use Tests\TestCase;

/**
 * Songs by country (docs/geo-rights-plan.md, step 3), behind `geo_rights`: a song whose copyright still runs where the
 * visitor is answers 451 in the app and leaves the catalogue there; its page stays, without its player, and without
 * its words where they're the protected part; such a page is never kept by a shared cache. Off, nothing changes.
 */
final class GeoRightsTest extends TestCase
{
    use AssertsContract;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['proxies.behind_app_platform' => true, 'selfhost.behind_cloudflare' => true]);
    }

    /** @return array<string, string> a visitor through the edge, in a country */
    private static function visitor(string $country): array
    {
        return ['do-connecting-ip' => '172.70.1.2', 'cf-connecting-ip' => '198.51.100.7', 'cf-ipcountry' => $country];
    }

    /**
     * An open library song (Amazing Grace's notes) with these makers, printed in 1900 in the US.
     *
     * @param  list<array<string, mixed>>  $makers
     */
    private function song(string $slug, array $makers): Template
    {
        $template = Template::factory()->create(['slug' => $slug, 'title' => ucfirst($slug), 'access' => TemplateAccess::Free]);
        $data = [...(array) TemplateVersion::factory()->make()->data, 'makers' => $makers, 'firstPublished' => ['year' => 1900, 'country' => 'US']];
        $version = TemplateVersion::factory()->create(['template_id' => $template->id, 'reviewed' => true, 'data' => $data, 'sha256' => hash('sha256', (string) json_encode($data))]);
        $template->forceFill(['current_version_id' => $version->id])->save();

        return $template->refresh();
    }

    /** Its words by someone who died in 1960: protected in Mexico (life + 100) to 2061, free in the US (printed 1900). */
    private function wordsSong(): Template
    {
        return $this->song('words-song', [['name' => 'A Composer', 'role' => 'music', 'died' => 1850], ['name' => 'A Poet', 'role' => 'words', 'died' => 1960]]);
    }

    private function on(): void
    {
        app(Flags::class)->set('geo_rights', 'on', null, 'test');
    }

    public function test_off_nothing_changes_anywhere(): void
    {
        $this->wordsSong();

        $this->withHeaders(self::visitor('MX'))->getJson('/api/templates/words-song')->assertOk();
        $this->withHeaders(self::visitor('MX'))->getJson('/api/templates')->assertJsonFragment(['id' => 'words-song']);
        $this->withHeaders(self::visitor('MX'))->getJson('/api/auth/config')->assertJsonPath('data.withheldSongs', []);
        $this->withHeaders(self::visitor('MX'))->getJson('/api/rights/here')->assertExactJson(['data' => ['country' => 'MX', 'withheld' => []]]);
        // The song and part pages keep exactly their shared cache, so the deploy can't slow them (the coordinator's ask).
        // As Symfony writes SongPagesController::headers()'s 'public, max-age=300, stale-while-revalidate=600'.
        $shared = 'max-age=300, public, stale-while-revalidate=600';
        foreach (['/songs/words-song', '/songs/words-song/soprano'] as $path) {
            foreach (['MX', 'US'] as $country) {
                $page = $this->withHeaders(self::visitor($country))->get($path)->assertOk();
                $this->assertSame($shared, $page->headers->get('Cache-Control'), $path.' '.$country);
                // The same for everyone, so Cloudflare's edge may keep it (a Cache Rule that respects the header).
                $this->assertSame('max-age=300, stale-while-revalidate=600', $page->headers->get('Cloudflare-CDN-Cache-Control'), $path.' '.$country);
            }
        }
        $this->assertSame('max-age=300, stale-while-revalidate=600', $this->get('/songs')->assertOk()->headers->get('Cloudflare-CDN-Cache-Control'), '/songs');
        // A page that reads differently by country or cookie never says so (the edge can't keep a copy per country).
        foreach (['/pricing', '/'] as $path) {
            $this->assertNull($this->get($path)->headers->get('Cloudflare-CDN-Cache-Control'), $path);
        }
        $song = $this->withHeaders(self::visitor('MX'))->get('/songs/words-song');
        $this->assertNull($song->viewData('rights'));
        $this->assertNotNull($song->viewData('line'));
        $this->assertNotSame([], $song->viewData('song')['words']);
    }

    public function test_on_a_song_protected_here_answers_451_and_leaves_the_catalogue_here_only(): void
    {
        $this->wordsSong();
        $this->on();

        $refused = $this->withHeaders(self::visitor('MX'))->getJson('/api/templates/words-song')
            ->assertStatus(451)->assertExactJson(['message' => 'Unavailable For Legal Reasons.', 'code' => 'not_available_here', 'freeFrom' => 2061]);
        $this->assertMatchesContract($refused, 'templates.show', 451);
        $this->withHeaders(self::visitor('US'))->getJson('/api/templates/words-song')->assertOk();

        $this->withHeaders(self::visitor('MX'))->getJson('/api/templates')->assertJsonMissing(['id' => 'words-song']);
        $this->withHeaders(self::visitor('US'))->getJson('/api/templates')->assertJsonFragment(['id' => 'words-song']);

        $this->withHeaders(self::visitor('MX'))->getJson('/api/auth/config')->assertJsonPath('data.withheldSongs', ['words-song']);
        $this->withHeaders(self::visitor('US'))->getJson('/api/auth/config')->assertJsonPath('data.withheldSongs', []);
        $here = $this->withHeaders(self::visitor('MX'))->getJson('/api/rights/here')->assertExactJson(['data' => ['country' => 'MX', 'withheld' => ['words-song']]]);
        $this->assertMatchesContract($here, 'rights.here', 200);
        // A visitor we can't place takes every country's rule.
        $this->flushHeaders();
        $this->getJson('/api/rights/here')->assertExactJson(['data' => ['country' => null, 'withheld' => ['words-song']]]);
    }

    public function test_an_admin_still_opens_and_lists_it_and_a_persons_own_song_is_never_withheld(): void
    {
        $this->wordsSong();
        $this->on();
        $admin = User::factory()->create(['is_admin' => true]);

        $this->actingAs($admin)->withHeaders(self::visitor('MX'))->getJson('/api/templates/words-song')->assertOk();
        $this->actingAs($admin)->withHeaders(self::visitor('MX'))->getJson('/api/templates')->assertJsonFragment(['id' => 'words-song']);

        $own = $this->song('own-song', [['name' => 'A Poet', 'role' => 'words', 'died' => 1960]])->forceFill(['owner_id' => $admin->id]);
        $this->assertNull(app(RightsHere::class)->withheld($own, 'MX'));
    }

    public function test_the_page_stays_without_its_player_and_its_words_and_no_shared_cache_keeps_it(): void
    {
        $this->wordsSong();
        $this->on();

        $mexico = $this->withHeaders(self::visitor('MX'))->get('/songs/words-song')->assertOk();
        $this->assertSame(['freeFrom' => 2061, 'words' => true], $mexico->viewData('rights'));
        $this->assertNull($mexico->viewData('line'));
        $this->assertSame([], $mexico->viewData('song')['words']);
        // Nor the template's verses in the words band.
        $this->assertSame([], $mexico->viewData('lines'));
        $this->assertStringNotContainsString('id="song-words"', (string) $mexico->getContent());
        $this->assertStringContainsString('no-store', (string) $mexico->headers->get('Cache-Control'));
        $this->assertStringContainsString('private', (string) $mexico->headers->get('Cache-Control'));
        $this->assertNull($mexico->headers->get('Cloudflare-CDN-Cache-Control'), "never at Cloudflare's edge");

        // Free in the US, but it reads differently elsewhere: still private.
        $us = $this->withHeaders(self::visitor('US'))->get('/songs/words-song')->assertOk();
        $this->assertNull($us->viewData('rights'));
        $this->assertNotNull($us->viewData('line'));
        $this->assertNotSame([], $us->viewData('song')['words']);
        $this->assertStringContainsString('no-store', (string) $us->headers->get('Cache-Control'));
        // Our own nginx may keep it for half a minute, told so by a header only it sees.
        $this->assertSame('country', $us->headers->get(SongPagesController::KEPT_BY_COUNTRY));
    }

    /** nginx's half-minute copies (.do/nginx.conf) hold pages that differ by country: one for each, or a song shows where it may not. */
    public function test_nginx_keeps_a_copy_for_each_country_and_language_and_never_passes_its_header_on(): void
    {
        $nginx = (string) file_get_contents(base_path('../.do/nginx.conf'));

        $this->assertStringContainsString('fastcgi_cache_key "$host $request_uri $http_cf_ipcountry $http_accept_language";', $nginx);
        $this->assertStringContainsString('fastcgi_hide_header '.SongPagesController::KEPT_BY_COUNTRY.';', $nginx);
        $this->assertStringContainsString('$upstream_http_'.strtolower(strtr(SongPagesController::KEPT_BY_COUNTRY, '-', '_')), $nginx);
    }

    /**
     * A chord page (App\Support\Pages\ChordPages): without its words where only they are protected, not found where the music is, and in
     * neither case kept by a cache outside, the "not found" least of all: it would take the page from every other country.
     */
    public function test_a_chord_page_goes_by_country_and_no_shared_cache_keeps_any_answer(): void
    {
        $this->wordsSong();
        $this->song('music-song', [['name' => 'A Composer', 'role' => 'music', 'died' => 1960]]);
        $this->on();
        app(Flags::class)->set('chord_pages', 'on', null, 'test');

        $words = $this->withHeaders(self::visitor('MX'))->get('/songs/words-song/chords')->assertOk();
        $this->assertStringContainsString('only its chords are shown here', (string) $words->getContent());
        $this->assertStringNotContainsString('class="ch-line"', (string) $words->getContent());
        $gone = $this->withHeaders(self::visitor('MX'))->get('/songs/music-song/chords')->assertNotFound();
        $this->assertSame('noindex', $gone->headers->get('X-Robots-Tag'));
        $us = $this->withHeaders(self::visitor('US'))->get('/songs/music-song/chords')->assertOk();
        $this->assertStringContainsString('class="ch-line"', (string) $us->getContent());
        foreach (['words' => $words, 'gone' => $gone, 'us' => $us] as $name => $page) {
            $this->assertStringContainsString('no-store', (string) $page->headers->get('Cache-Control'), $name);
            $this->assertStringContainsString('private', (string) $page->headers->get('Cache-Control'), $name);
            $this->assertNull($page->headers->get('Cloudflare-CDN-Cache-Control'), $name);
            $this->assertSame('country', $page->headers->get(SongPagesController::KEPT_BY_COUNTRY), $name);
        }
        // The song's page has no way to it where there is none, nor to playing it along in the app, which has no notes to give there.
        app(Flags::class)->set('play_along', 'on', null, 'test');
        $this->assertStringNotContainsString('data-play-on', (string) $this->withHeaders(self::visitor('MX'))->get('/songs/music-song')->assertOk()->getContent());
        $this->assertStringContainsString('data-play-on', (string) $this->withHeaders(self::visitor('US'))->get('/songs/music-song')->assertOk()->getContent());
        $this->assertStringNotContainsString('data-chords-link', (string) $this->withHeaders(self::visitor('MX'))->get('/songs/music-song')->assertOk()->getContent());
        $this->assertStringContainsString('data-chords-link', (string) $this->withHeaders(self::visitor('US'))->get('/songs/music-song')->assertOk()->getContent());
    }

    public function test_a_part_page_stays_without_its_player_where_the_song_is_withheld(): void
    {
        $this->wordsSong();
        $this->on();

        $mexico = $this->withHeaders(self::visitor('MX'))->get('/songs/words-song/soprano')->assertOk();
        $this->assertTrue($mexico->viewData('songPart')['withheld']);
        $this->assertFalse($mexico->viewData('songPart')['song']['free']);
        $this->assertStringNotContainsString('data-part-player', (string) $mexico->getContent());
        $this->assertStringContainsString('still in copyright where you are', (string) $mexico->getContent());
        $this->assertStringContainsString('no-store', (string) $mexico->headers->get('Cache-Control'));

        $us = $this->withHeaders(self::visitor('US'))->get('/songs/words-song/soprano')->assertOk();
        $this->assertFalse($us->viewData('songPart')['withheld']);
        $this->assertStringContainsString('data-part-player', (string) $us->getContent());
        $this->assertStringNotContainsString('still in copyright', (string) $us->getContent());
    }

    public function test_off_a_part_page_keeps_its_player_everywhere(): void
    {
        $this->wordsSong();

        $mexico = $this->withHeaders(self::visitor('MX'))->get('/songs/words-song/soprano')->assertOk();
        $this->assertFalse($mexico->viewData('songPart')['withheld']);
        $this->assertStringContainsString('data-part-player', (string) $mexico->getContent());
    }

    public function test_a_plus_stored_song_plays_for_a_guest_except_where_it_is_withheld(): void
    {
        // Every non-bundled song is stored as Plus (2026-11-07), and every open one plays on its page (Hillel, 2026-11-13).
        $this->wordsSong()->forceFill(['access' => TemplateAccess::Plus])->save();
        $this->on();

        $us = $this->withHeaders(self::visitor('US'))->get('/songs/words-song')->assertOk();
        $this->assertSame('words-song', $us->viewData('line')['song'] ?? null);
        $this->assertNull($us->viewData('line')['audio'], 'no render yet');
        $this->assertStringContainsString('id="song-mixer"', (string) $us->getContent());

        $mexico = $this->withHeaders(self::visitor('MX'))->get('/songs/words-song')->assertOk();
        $this->assertNull($mexico->viewData('line'));
        $this->assertNull($mexico->viewData('song')['audio']);
        $this->assertStringNotContainsString('id="song-mixer"', (string) $mexico->getContent());
    }

    public function test_the_dry_run_page_says_what_the_switch_would_withhold_and_what_is_held_everywhere(): void
    {
        // Words by someone who died in 1960: held in Mexico (life + 100), free in the US (printed 1900). And a maker whose
        // death isn't known: held everywhere, which the page names (none should be, at the switch).
        $this->wordsSong();
        // An unknown death, printed in 1900: free in the US (by its printing), held where the term runs from a death.
        $this->song('unknown-song', [['name' => 'Someone', 'role' => 'words', 'died' => 'unknown']]);
        // And one with no printing date either: held everywhere, which the page names (none should be, at the switch).
        $lost = Template::factory()->create(['slug' => 'lost-song', 'title' => 'Lost song', 'access' => TemplateAccess::Free]);
        $data = [...(array) TemplateVersion::factory()->make()->data, 'makers' => [['name' => 'Nobody', 'role' => 'words', 'died' => 'unknown']]];
        unset($data['firstPublished']);
        $lost->forceFill(['current_version_id' => TemplateVersion::factory()->create(['template_id' => $lost->id, 'reviewed' => true, 'data' => $data, 'sha256' => hash('sha256', (string) json_encode($data))])->id])->save();
        $path = storage_path('framework/testing/dry-run-'.getmypid().'.md');

        $this->artisan('app:rights:withheld', ['--markdown' => $path])->assertSuccessful();
        $page = (string) file_get_contents($path);
        @unlink($path);

        $this->assertStringContainsString('- Open songs: 3.', $page);
        $this->assertStringContainsString('- Withheld everywhere (every row at once): 1: lost-song.', $page);
        $this->assertStringContainsString("## US, United States\n\n1 withheld:\n- lost-song: not known yet (unknown)\n\n", $page);
        $this->assertStringContainsString("## MX, Mexico\n\n3 withheld:\n- lost-song: not known yet (unknown)\n- unknown-song: not known yet (unknown)\n- words-song: free from 2061 (term)", $page);
        $this->assertStringContainsString("## Unknown country\n\n3 withheld:", $page);
        $this->assertStringContainsString('### PR (Puerto Rico), US (United States): 1 song', $page);
    }

    public function test_where_only_the_music_is_protected_the_words_stay(): void
    {
        // A tune by someone who died in 1960 on traditional words printed in 1900: the player goes in Mexico, not the words.
        $this->song('tune-song', [['name' => 'A Composer', 'role' => 'music', 'died' => 1960]]);
        $this->on();

        $page = $this->withHeaders(self::visitor('MX'))->get('/songs/tune-song')->assertOk();
        $this->assertSame(['freeFrom' => 2061, 'words' => false], $page->viewData('rights'));
        $this->assertNull($page->viewData('line'));
        $this->assertNotSame([], $page->viewData('song')['words']);
    }

    public function test_a_song_free_everywhere_keeps_its_shared_cache(): void
    {
        $this->song('old-song', [['name' => 'A Composer', 'role' => 'music', 'died' => 1850]]);
        $this->on();

        $page = $this->withHeaders(self::visitor('MX'))->get('/songs/old-song')->assertOk();
        $this->assertNull($page->viewData('rights'));
        $this->assertStringContainsString('public', (string) $page->headers->get('Cache-Control'));
    }

    public function test_the_report_counts_each_countrys_withheld_songs_and_lists_one_countrys(): void
    {
        $this->wordsSong();
        $this->song('open-song', [['name' => 'A Composer', 'role' => 'music', 'died' => 1850]]);

        $this->artisan('app:rights:withheld')->expectsOutput('2 open songs.')->expectsOutputToContain('MX')->doesntExpectOutputToContain('US ')->assertSuccessful();
        $this->artisan('app:rights:withheld', ['country' => 'mx'])->expectsOutput('words-song  free from 2061 (term)')->doesntExpectOutputToContain('open-song')->assertSuccessful();
    }

    public function test_an_app_start_counts_whether_it_had_a_country(): void
    {
        config(['counts.enabled' => true]);
        $this->withHeaders(self::visitor('MX'))->getJson('/api/auth/config')->assertOk();
        $this->withHeaders(self::visitor('XX'))->getJson('/api/auth/config')->assertOk();
        $this->withHeaders(self::visitor('T1'))->getJson('/api/auth/config')->assertOk();

        $this->assertSame(['cfg_country' => 1, 'cfg_no_country' => 2], DB::table('usage_counts')->whereIn('kind', ['cfg_country', 'cfg_no_country'])
            ->selectRaw('kind, sum(count) as n')->groupBy('kind')->orderBy('kind')->pluck('n', 'kind')->map(static fn (mixed $n): int => (int) $n)->all());
        $this->assertSame('MX', DB::table('usage_counts')->where('kind', 'cfg_country')->value('country'));
    }
}
