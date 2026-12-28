<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Actions\Templates\SyncOfficialTemplates;
use App\Enums\TemplateAccess;
use App\Models\FlagUser;
use App\Models\Template;
use App\Models\TemplateVersion;
use App\Models\User;
use App\Support\Flags;
use App\Support\Http\Hosts;
use App\Support\Templates\FlySong;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Contract\AssertsContract;
use Tests\TestCase;

/**
 * The way into Fly the Song (docs/kite-game-plan.md), behind `fly_song`: who the app is told may play, and Fly this song on
 * the song pages, one copy for everyone: only once it's on for everyone, for a song the game can fly that's open there.
 */
final class FlySongTest extends TestCase
{
    use AssertsContract;
    use RefreshDatabase;

    private function on(string $flag = FlySong::FLAG): void
    {
        app(Flags::class)->set($flag, 'on', null, 'test');
    }

    /** What the app is told, read afresh for this visitor. */
    private function told(?User $user = null): bool
    {
        $this->app->forgetInstance(Flags::class);
        $this->app->make('auth')->forgetGuards();
        $response = ($user === null ? $this : $this->actingAs($user))->getJson('/api/auth/config')->assertOk();
        $this->assertMatchesContract($response, 'auth.config', 200);

        return (bool) $response->json('data.flySong');
    }

    private function page(string $slug, string $country = 'US'): string
    {
        $this->app->forgetInstance(Flags::class);
        $edge = ['do-connecting-ip' => '172.70.1.2', 'cf-connecting-ip' => '198.51.100.7', 'cf-ipcountry' => $country];

        return (string) $this->withHeaders($edge)->get('/songs/'.$slug)->assertOk()->getContent();
    }

    /**
     * An open library song in Amazing Grace's shape, with these changes to its notes' data.
     *
     * @param  array<string, mixed>  $with
     */
    private function song(string $slug, array $with = [], bool $reviewed = true): Template
    {
        $template = Template::factory()->create(['slug' => $slug, 'title' => ucfirst($slug), 'access' => TemplateAccess::Free]);
        $data = [...(array) TemplateVersion::factory()->make()->data, ...$with];
        $version = TemplateVersion::factory()->create(['template_id' => $template->id, 'reviewed' => $reviewed, 'data' => $data, 'sha256' => hash('sha256', (string) json_encode($data))]);
        $template->forceFill(['current_version_id' => $version->id])->save();

        return $template->refresh();
    }

    /** @return array<string, mixed> a part of this many notes */
    private static function part(string $key, int $notes, ?string $kind = null): array
    {
        $part = ['key' => $key, 'name' => ucfirst($key), 'guide' => ['notes' => array_map(static fn (int $beat): array => ['beat' => $beat, 'length' => 1, 'pitch' => 60], range(0, $notes - 1))]];

        return $kind === null ? $part : [...$part, 'kind' => $kind];
    }

    public function test_off_the_app_offers_it_to_nobody_staff_neither(): void
    {
        $this->assertFalse($this->told());
        $this->assertFalse($this->told(User::factory()->create()));
        $this->assertFalse($this->told(User::factory()->admin()->create()), 'staff alone is no way in');
    }

    public function test_on_for_one_account_is_theirs_alone_and_never_the_song_pages(): void
    {
        app(SyncOfficialTemplates::class)->handle();
        $chosen = User::factory()->create();
        FlagUser::query()->forceCreate(['flag' => FlySong::FLAG, 'user_id' => $chosen->id]);

        $this->assertTrue($this->told($chosen));
        $this->assertFalse($this->told(User::factory()->create()));
        $this->assertFalse($this->told());
        $this->actingAs($chosen);
        $this->assertStringNotContainsString('data-fly', $this->page('amazing-grace'));
    }

    public function test_on_for_everyone_a_guest_a_member_and_staff_may_play(): void
    {
        $this->on();

        $this->assertTrue($this->told());
        $this->assertTrue($this->told(User::factory()->create()));
        $this->assertTrue($this->told(User::factory()->admin()->create()));
    }

    public function test_the_song_waits_for_a_new_singer_until_the_switch_is_turned_off_for_everybody(): void
    {
        $waits = function (): bool {
            $this->app->forgetInstance(Flags::class);

            return (bool) $this->getJson('/api/auth/config')->assertOk()->json('data.flyWaits');
        };
        $this->assertTrue($waits(), 'on from the start');
        app(Flags::class)->set('fly_waits', 'off', null, 'test');
        $this->assertFalse($waits());
    }

    public function test_the_song_comes_to_a_lost_singer_only_while_the_switch_is_on_for_them(): void
    {
        $comes = function (?User $user = null): bool {
            $this->app->forgetInstance(Flags::class);

            $this->app->make('auth')->forgetGuards();

            return (bool) ($user === null ? $this : $this->actingAs($user))->getJson('/api/auth/config')->assertOk()->json('data.flyKey');
        };
        $this->assertFalse($comes(), 'off from the start');
        app(Flags::class)->set('fly_key', 'on', null, 'test');
        $this->assertTrue($comes(), 'guests too: a first flight is mostly a guest\'s');
        app(Flags::class)->set('fly_key', 'off', null, 'test');
        $this->assertFalse($comes(), 'and off again at once');

        [$one, $other] = [User::factory()->create(), User::factory()->create()];
        FlagUser::query()->forceCreate(['flag' => 'fly_key', 'user_id' => $one->id]);
        $this->assertTrue($comes($one), 'for one account first');
        $this->assertFalse($comes($other));
    }

    public function test_a_songs_page_has_the_way_in_once_its_on_and_is_as_it_was_before(): void
    {
        app(SyncOfficialTemplates::class)->handle();
        $off = $this->page('amazing-grace');
        $this->assertStringNotContainsString('data-fly', $off);
        $this->assertStringNotContainsString('fly-the-song', $off);

        $this->on();
        $page = $this->page('amazing-grace');
        $this->assertStringContainsString('<a href="'.e(Hosts::app('/fly-the-song?song=amazing-grace&ref=song-fly')).'" class="fly-pitch-go" data-fly-pitch-go>', $page);
        $this->assertSame(1, substr_count($page, 'data-fly-pitch='));
        $this->assertStringContainsString('<a href="'.e(Hosts::app('/fly-the-song?song=silent-night&ref=song-fly')).'" class="fly-pitch-go"', $this->page('silent-night'));
        // After the song's player and its Learn: the card never comes before what the page is for.
        $this->assertTrue(strpos($page, 'data-learn') < strpos($page, 'data-fly-pitch') && strpos($page, 'data-fly-pitch') < strpos($page, 'id="parts"'));
    }

    public function test_only_a_song_the_game_can_fly_gets_it(): void
    {
        $least = FlySong::MIN_NOTES;
        $this->assertTrue(FlySong::flies($this->song('long-enough', ['parts' => [self::part('soprano', $least)], 'voicings' => null])));
        $this->assertFalse(FlySong::flies($this->song('too-short', ['parts' => [self::part('soprano', $least - 1)], 'voicings' => null])));
        $this->assertFalse(FlySong::flies($this->song('only-a-piano', ['parts' => [self::part('piano', 40, 'instrument'), self::part('soprano', 4)], 'voicings' => null])));
        // The parts sung by the most singers, as the app opens a song.
        $parts = [self::part('soprano', 4), self::part('extra', 40)];
        $this->assertFalse(FlySong::flies($this->song('extra-unsung', ['parts' => $parts, 'voicings' => ['1' => ['extra'], '2' => ['soprano']]])));
        $this->assertTrue(FlySong::flies($this->song('extra-sung', ['parts' => $parts, 'voicings' => ['1' => ['soprano'], '2' => ['soprano', 'extra']]])));
        $this->assertFalse(FlySong::flies($this->song('a-draft', reviewed: false)));
    }

    public function test_only_the_parts_long_enough_to_fly_are_its_parts(): void
    {
        $least = FlySong::MIN_NOTES;
        $parts = [self::part('soprano', $least), self::part('alto', $least - 1), self::part('tenor', 40), self::part('piano', 40, 'instrument')];
        $song = $this->song('some-fly', ['parts' => $parts, 'voicings' => ['2' => ['soprano', 'tenor'], '3' => ['soprano', 'alto', 'piano']]]);

        // The alto is too short, the tenor isn't among the parts the most singers sing, and nobody sings the piano.
        $this->assertSame(['soprano'], FlySong::parts($song));
        $this->assertSame([], FlySong::parts($this->song('a-draft-too', reviewed: false)));
    }

    public function test_a_song_withheld_where_the_visitor_is_has_no_way_in_there(): void
    {
        config(['proxies.behind_app_platform' => true, 'selfhost.behind_cloudflare' => true]);
        // Its words by someone who died in 1960: protected in Mexico to 2061, free in the US.
        $this->song('words-song', ['makers' => [['name' => 'A Composer', 'role' => 'music', 'died' => 1850], ['name' => 'A Poet', 'role' => 'words', 'died' => 1960]], 'firstPublished' => ['year' => 1900, 'country' => 'US']]);
        $this->on();
        $this->on('geo_rights');

        $this->assertStringContainsString('data-fly-pitch="song"', $this->page('words-song', 'US'));
        $this->assertStringNotContainsString('data-fly', $this->page('words-song', 'MX'));
    }

    public function test_its_rule_is_the_games_own(): void
    {
        $rule = (string) file_get_contents(base_path('../web/js/fly-song.js'));
        $this->assertStringContainsString('export const MIN_NOTES = '.FlySong::MIN_NOTES.';', $rule);
        $this->assertStringContainsString("part.kind !== 'instrument'", $rule);
        $this->assertStringContainsString('.filter(flies)', (string) file_get_contents(base_path('../web/js/flight-songs.js')));
    }

    public function test_its_taps_and_its_source_are_counted(): void
    {
        foreach (['home_fly_shown', 'home_fly_tap', 'sheet_fly_tap', 'fly_news_shown', 'fly_news_tap', 'fly_news_close'] as $kind) {
            $this->assertContains($kind, (array) config('counts.kinds'));
        }
        $this->assertContains(FlySong::SOURCE, (array) config('counts.sources'));
    }
}
