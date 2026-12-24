<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Support\Flags;
use App\Support\Site\PlusFeatures;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Plus's features, once (Hillel's approved marketing review): marketing's order, keyed on the switches, numbers from
 * config, as a list and as one line.
 */
final class PlusFeaturesTest extends TestCase
{
    use RefreshDatabase;

    /** The parts limit ships on (its default): these read the list without it, as it was before. */
    private function partsOff(): void
    {
        app(Flags::class)->set('part_limit', 'off', null, 'test');
    }

    public function test_unlimited_parts_lead_while_the_parts_limit_is_on(): void
    {
        $this->assertSame(['parts', 'video', 'mixes', 'storage', 'stems', 'private', 'badge'], PlusFeatures::keys());
        $this->assertSame(['Unlimited parts.', 'Stack every harmony on your own songs. Two are free on each song of your own. Library songs and lessons are never limited.'], PlusFeatures::items()[0]);
        $this->assertSame('Plus adds unlimited parts on your own songs, grid videos in HD, every mix to download, more storage, each part as its own file and private arrangements.', PlusFeatures::sentence());

        $pricing = html_entity_decode((string) $this->get('/pricing')->assertOk()->getContent(), ENT_QUOTES | ENT_HTML5);
        $this->assertStringContainsString('Parts on each song of your own', $pricing);
        $this->assertStringContainsString('Stack every harmony on your own songs.', $pricing);

        $this->partsOff();
        $this->assertNotContains('parts', PlusFeatures::keys());
        $this->assertStringNotContainsString('Parts on each song of your own', html_entity_decode((string) $this->get('/pricing')->assertOk()->getContent(), ENT_QUOTES | ENT_HTML5));
    }

    public function test_with_nothing_switched_on_plus_is_storage_stems_and_private_arrangements(): void
    {
        $this->partsOff();
        $this->assertSame(['video', 'mixes', 'storage', 'stems', 'private', 'badge'], PlusFeatures::keys());
        $this->assertSame('Plus adds grid videos in HD, every mix to download, more storage, each part as its own file and private arrangements.', PlusFeatures::sentence());
        $this->assertSame(['Storage.', '50 GB for all your takes. Your recordings, saved to your account.'], PlusFeatures::items()[2]);
    }

    public function test_the_choir_and_singing_together_join_with_their_switches_in_order(): void
    {
        $this->partsOff();
        app(Flags::class)->set('own_choir', 'on', null, 'test');
        app(Flags::class)->set('plus_teams', 'on', null, 'test');
        config(['own_choir.plus_minutes' => 60]);

        $this->assertSame(['video', 'choir', 'together', 'mixes', 'storage', 'stems', 'private', 'badge'], PlusFeatures::keys());
        $this->assertSame('Plus adds grid videos in HD, about 15 songs a month in a voice like yours, singing together, every mix to download, more storage, each part as its own file and private arrangements.', PlusFeatures::sentence());
        $this->assertSame('Every part, in a voice like yours. 60 minutes a month, about 15 songs, yours to download.', PlusFeatures::items()[1][1]);

        // With choir seats on, a group starts free: Plus leads with a singer's own work and singing together comes last.
        app(Flags::class)->set('choir_seats', 'on', null, 'test');
        $this->assertSame(['video', 'choir', 'mixes', 'storage', 'stems', 'private', 'together', 'badge'], PlusFeatures::keys());
        $last = PlusFeatures::items()[6];
        $this->assertSame('Friends.', $last[0]);
        $this->assertSame('Sing together, free for them. Invite friends to sing on your songs.', $last[1]);
        $this->assertStringNotContainsString(e('give each singer in a group a part'), (string) $this->get('/pricing')->assertOk()->getContent());
    }

    /** Fly the Song's things are named only while the game is open and its flights are shared, and never in the one-line form. */
    public function test_a_flights_video_and_friends_are_listed_while_the_game_is_open(): void
    {
        $page = fn (): string => html_entity_decode((string) $this->get('/pricing')->assertOk()->getContent(), ENT_QUOTES | ENT_HTML5);
        // Asked for afresh each time: a request starts a new one.
        $set = static fn (string $flag, string $value) => app(Flags::class)->set($flag, $value, null, 'test');
        $line = PlusFeatures::sentence();
        $set('plus_teams', 'on');
        $teams = PlusFeatures::sentence();
        $set('fly_song', 'on');
        $set('flight_shares', 'off');
        $this->assertNotContains('flights', PlusFeatures::keys());
        $this->assertStringNotContainsString('A video of your flight', $page());

        $set('flight_shares', 'on');
        $keys = PlusFeatures::keys();
        $this->assertSame((int) array_search('video', $keys, true) + 1, array_search('flights', $keys, true));
        $shown = $page();
        foreach (['Fly the Song.', 'Every flight as a video, to post anywhere. Your first one is free. Friends can sing with your flights too, free for them.', 'A video of your flight in Fly the Song', 'Your first one', 'Every flight', 'Friends singing with your flight, free for them', 'Grid videos of your songs, every part on screen'] as $said) {
            $this->assertStringContainsString($said, $shown);
        }
        $this->assertSame($teams, PlusFeatures::sentence());

        // While anyone may sing with friends, only the video is Plus's.
        $set('plus_teams', 'off');
        $this->assertStringNotContainsString('Friends singing with your flight, free for them', $page());
        $this->assertSame($line, PlusFeatures::sentence());
    }

    public function test_the_apps_plus_page_lists_the_points_in_the_sites_order(): void
    {
        $page = (string) file_get_contents(dirname(base_path()).'/web/js/views/plus.js');
        $this->assertSame(1, preg_match('/const POINT_ORDER = \\[([^\\]]+)\\];/', $page, $found), 'web/js/views/plus.js has no POINT_ORDER');
        preg_match_all("/'([a-z]+)'/", $found[1], $keys);

        $this->assertSame(array_keys((array) __('plus.items', [], 'en')), $keys[1]);
    }

    /** The app's tiles say the site's words, in both languages: its plus.page in web/locales, {name} for :name. */
    public function test_the_apps_plus_tiles_say_the_sites_words(): void
    {
        $tiles = ['parts' => 'parts', 'tracks' => 'tracks', 'video' => 'video', 'flights' => 'flights', 'choir' => 'choir', 'together' => 'groups', 'mixes' => 'mixes', 'storage' => 'storage', 'stems' => 'stems', 'private' => 'private', 'badge' => 'badge', 'early' => 'early'];
        foreach (['en', 'es'] as $locale) {
            app()->setLocale($locale);
            $app = json_decode((string) file_get_contents(dirname(base_path())."/web/locales/{$locale}.json"), true, flags: JSON_THROW_ON_ERROR)['plus']['page'];
            $said = static fn (array $item): array => array_map(static fn (string $words): string => (string) preg_replace('/:(storage|minutes|songs)\b/', '{$1}', $words), array_values($item));
            foreach ($tiles as $key => $label) {
                $this->assertSame($said((array) __('plus.items.'.$key)), [$app[$label.'Label'], $app[$key], $app[$key.'Fact']], "{$key} in {$locale}");
            }
            $this->assertSame($said((array) __('plus.together_seats')), [$app['friendsLabel'], $app['together'], $app['togetherSeats']], "friends in {$locale}");
            $this->assertSame([__('pages.landing.plans_title'), __('pages.landing.plans_title_more')], [$app['headline'], $app['headlineMore']], "the headline in {$locale}");
        }
    }

    public function test_in_spanish(): void
    {
        $this->partsOff();
        app()->setLocale('es');

        $this->assertSame('Plus añade videos en cuadrícula en HD, todas las mezclas para descargar, más almacenamiento, cada voz en su propio archivo y arreglos privados.', PlusFeatures::sentence());
    }

    public function test_the_plan_cards_read_the_one_list(): void
    {
        $off = (string) $this->get('/pricing')->assertOk()->getContent();
        $this->assertStringContainsString(e('50 GB for all your takes.'), $off);
        $this->assertStringNotContainsString(e('Every part, in a voice like yours.'), $off);

        app(Flags::class)->set('own_choir', 'on', null, 'test');
        $on = (string) $this->get('/pricing')->assertOk()->getContent();
        $this->assertStringContainsString(e('Every part, in a voice like yours.'), $on);
        $this->assertSame(1, substr_count($on, e('Every part, in a voice like yours.')), 'Once, never twice.');
        $this->assertLessThan(strpos($on, e('50 GB for all your takes.')), strpos($on, e('Every part, in a voice like yours.')), 'In marketing\'s order.');
    }

    public function test_a_surfaces_own_words_fill_from_the_list(): void
    {
        $this->partsOff();
        $this->assertSame(
            ['Plus adds grid videos in HD, every mix to download, more storage, each part as its own file and private arrangements.', 'grid videos in HD, every mix to download, more storage, each part as its own file and private arrangements', '15', '60'],
            array_values(PlusFeatures::replacements()),
        );
    }

    public function test_the_app_reads_the_same_plus_numbers_as_the_sites_words(): void
    {
        config(['own_choir.plus_minutes' => 60, 'usage.plans.plus.storage_bytes' => 50 * 1024 ** 3]);
        $this->assertSame(['choirMinutes' => 60, 'choirSongs' => 15, 'storageBytes' => 53687091200], PlusFeatures::limits());

        $shown = $this->getJson('/api/auth/config');
        $this->assertMatchesContract($shown, 'auth.config', 200);
        $shown->assertJsonPath('data.plusLimits', ['choirMinutes' => 60, 'choirSongs' => 15, 'storageBytes' => 53687091200]);

        // A month too short for a song still says one.
        config(['own_choir.plus_minutes' => 3]);
        $this->assertSame(1, PlusFeatures::limits()['choirSongs']);
    }
}
