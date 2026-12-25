<?php

declare(strict_types=1);

namespace Tests\Feature\Templates;

use App\Actions\Templates\SyncOfficialTemplates;
use App\Models\Template;
use App\Models\TemplateVersion;
use App\Models\User;
use App\Support\Flags;
use App\Support\Templates\SongOpening;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Contract\AssertsContract;
use Tests\TestCase;

/**
 * templates.openings: how a few songs open, for the app's song tiles. The rule is the app's too, so both are tested
 * against contract/openings/openings-v1.json; here also who gets which song's, and that no request reads the notes again.
 */
final class SongOpeningsTest extends TestCase
{
    use AssertsContract;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['proxies.behind_app_platform' => true, 'selfhost.behind_cloudflare' => true]);
    }

    /** @return array<string, array{array<string, mixed>, array<string, mixed>|null}> */
    public static function cases(): array
    {
        $doc = (array) json_decode((string) file_get_contents(dirname(__DIR__, 4).'/contract/openings/openings-v1.json'), true);

        return collect((array) $doc['cases'])->mapWithKeys(static fn (array $case): array => [$case['name'] => [$case['song'], $case['opening']]])->all();
    }

    /**
     * @param  array<string, mixed>  $song
     * @param  array<string, mixed>|null  $opening
     */
    #[DataProvider('cases')]
    public function test_the_rule_the_app_shares(array $song, ?array $opening): void
    {
        $this->assertSame($opening, json_decode((string) json_encode(SongOpening::of($song)), true));
    }

    /** @param  array<string, mixed>  $data  over Amazing Grace's */
    private function song(string $slug, array $data = [], bool $reviewed = true): Template
    {
        $template = Template::factory()->create(['slug' => $slug]);
        $this->version($template, $data, $reviewed);

        return $template->refresh();
    }

    /** @param  array<string, mixed>  $data */
    private function version(Template $template, array $data = [], bool $reviewed = true): void
    {
        $data = [...(array) TemplateVersion::factory()->make()->data, ...$data];
        $number = (int) TemplateVersion::query()->where('template_id', $template->id)->max('version') + 1;
        $version = TemplateVersion::factory()->create(['template_id' => $template->id, 'version' => $number, 'reviewed' => $reviewed, 'data' => $data, 'sha256' => hash('sha256', $template->slug.$number)]);
        $template->forceFill(['current_version_id' => $version->id])->save();
    }

    /**
     * @param  array<string, string>  $headers
     * @return array<string, array<string, mixed>> by id, as a new request answers it
     */
    private function openings(string $songs, ?User $user = null, array $headers = []): array
    {
        $this->app->forgetScopedInstances();
        $this->app['auth']->forgetGuards();
        $response = ($user !== null ? $this->actingAs($user) : $this)->withHeaders($headers)->getJson('/api/templates/openings?songs='.$songs)->assertOk();
        $this->assertMatchesContract($response, 'templates.openings', 200);

        return collect((array) $response->json('data'))->keyBy('id')->all();
    }

    /** @return array<string, string> a visitor through the edge, in a country */
    private static function visitor(string $country): array
    {
        return ['do-connecting-ip' => '172.70.1.2', 'cf-connecting-ip' => '198.51.100.7', 'cf-ipcountry' => $country];
    }

    public function test_a_guest_gets_the_open_songs_asked_for_and_nothing_about_the_rest(): void
    {
        $this->song('open-song');
        $this->song('another-song');
        $this->song('waiting-song', reviewed: false);
        $this->song('protected-song', ['licence' => ['words' => 'Copyright', 'tune' => 'Public domain']]);
        $this->song('withdrawn-song')->forceFill(['withdrawn_at' => now()])->save();
        $this->song('own-song')->forceFill(['owner_id' => User::factory()->create()->id])->save();
        $asked = 'open-song,waiting-song,protected-song,withdrawn-song,own-song,no-such-song,open-song';

        $guest = $this->openings($asked);
        $this->assertSame(['open-song'], array_keys($guest));
        $this->assertSame(1, $guest['open-song']['version']);
        $this->assertSame('soprano', $guest['open-song']['tune']);
        $this->assertSame([0, 1, 62, 'A-'], $guest['open-song']['parts'][0]['notes'][0]);
        $this->assertSame(['open-song'], array_keys($this->openings($asked, User::factory()->create())), 'an account changes nothing');

        // Admins and editors see the songs not open yet too, never a withdrawn one or someone's own.
        foreach (['is_admin', 'is_editor'] as $role) {
            $staff = User::factory()->create();
            $staff->forceFill([$role => true])->save();
            $this->assertEqualsCanonicalizing(['open-song', 'waiting-song', 'protected-song'], array_keys($this->openings($asked, $staff)), $role);
        }

        $this->assertSame([], $this->openings('no-such-song'));
    }

    public function test_a_song_withheld_in_the_country_is_left_out_there_and_so_is_its_other_version(): void
    {
        // Its words by someone who died in 1960: protected in Mexico (life + 100), free in the US (printed 1900).
        $rights = ['makers' => [['name' => 'A Poet', 'role' => 'words', 'died' => 1960]], 'firstPublished' => ['year' => 1900, 'country' => 'US']];
        $free = ['makers' => [['name' => 'A Composer', 'role' => 'music', 'died' => 1850]], 'firstPublished' => ['year' => 1900, 'country' => 'US']];
        $this->song('words-song', $rights);
        $this->song('words-song-uk', [...$rights, 'versionOf' => ['song' => 'words-song', 'name' => 'uk']]);
        $this->song('old-song', $free);
        $this->song('old-song-uk', [...$free, 'versionOf' => ['song' => 'old-song', 'name' => 'uk']]);
        $asked = 'words-song,words-song-uk,old-song,old-song-uk';

        $this->assertCount(4, $this->openings($asked, headers: self::visitor('MX')), 'the switch is off');
        app(Flags::class)->set('geo_rights', 'on', null, 'test');
        $this->assertEqualsCanonicalizing(['old-song', 'old-song-uk'], array_keys($this->openings($asked, headers: self::visitor('MX'))));
        $this->assertCount(4, $this->openings($asked, headers: self::visitor('US')));
        $admin = User::factory()->create();
        $admin->forceFill(['is_admin' => true])->save();
        $this->assertCount(4, $this->openings($asked, $admin, self::visitor('MX')));
    }

    public function test_a_new_version_and_a_review_show_at_once(): void
    {
        $song = $this->song('a-song');
        $before = $this->openings('a-song')['a-song'];
        $parts = (array) $song->currentVersion?->data['parts'];

        $this->version($song, ['parts' => array_slice($parts, 0, 2)]);
        $after = $this->openings('a-song')['a-song'];
        $this->assertSame([$before['version'] + 1, 2], [$after['version'], count($after['parts'])]);

        // Whether a version is reviewed is never kept with it: taken back (by hand), it's gone at once.
        DB::table('template_versions')->where('id', $song->refresh()->current_version_id)->update(['reviewed' => false]);
        $this->assertSame([], $this->openings('a-song'));
    }

    public function test_a_request_reads_no_songs_notes_again_and_its_queries_dont_grow(): void
    {
        foreach (range(1, 24) as $n) {
            $this->song("song-{$n}");
        }
        $all = implode(',', array_map(static fn (int $n): string => "song-{$n}", range(1, 24)));
        $first = $this->openings($all);
        $this->assertCount(24, $first);

        $queries = [];
        DB::listen(static function ($query) use (&$queries): void {
            $queries[] = $query->sql;
        });
        $this->assertSame($first, $this->openings($all), 'the same from the cache');
        $many = count($queries);
        $this->assertSame([], array_values(array_filter($queries, static fn (string $sql): bool => str_contains($sql, 'template_versions') && (str_contains($sql, '`data`') || str_contains($sql, 'select *')))));

        // One new song among them: only its own notes are read.
        $this->song('song-25');
        $this->openings('song-1,song-25');
        $queries = [];
        $this->openings('song-1,song-25');
        $this->assertSame(count($queries), $many, 'as many for 2 songs as for 24');
    }

    public function test_the_songs_asked_for_are_checked_and_an_answer_can_be_checked_again(): void
    {
        $this->song('a-song');

        foreach (['', '?songs=', '?songs[]=a-song', '?songs=a-song,', '?songs=a%20song', '?songs='.implode(',', array_fill(0, 25, 'a-song')), '?songs='.str_repeat('a', 81)] as $query) {
            $this->assertMatchesContract($this->getJson('/api/templates/openings'.$query), 'templates.openings', 422);
        }

        $response = $this->getJson('/api/templates/openings?songs=a-song')->assertOk();
        $this->getJson('/api/templates/openings?songs=a-song', ['If-None-Match' => (string) $response->headers->get('ETag')])->assertStatus(304);

        config(['limits.public-pages.ip.max' => 1]);
        $this->withServerVariables(['REMOTE_ADDR' => '198.51.100.9']);
        $this->getJson('/api/templates/openings?songs=a-song');
        $this->assertMatchesContract($this->getJson('/api/templates/openings?songs=a-song'), 'templates.openings', 429);
    }

    public function test_every_library_song_opens_as_the_rule_says(): void
    {
        app(SyncOfficialTemplates::class)->handle();
        $songs = Template::query()->listed()->with('currentVersion')->whereNotNull('current_version_id')->get();
        $this->assertNotEmpty($songs);

        foreach ($songs as $song) {
            $data = (array) $song->currentVersion?->data;
            $opening = SongOpening::of($data);
            $this->assertNotNull($opening, (string) $song->slug);
            $tune = collect($opening['parts'])->firstWhere('key', $opening['tune'])['notes'];
            $in = count(array_filter($opening['parts'], static fn (array $part): bool => $part['notes'] !== []));
            $this->assertSame(count((array) $data['parts']), count($opening['parts']), (string) $song->slug);
            $this->assertEqualsWithDelta(0, $tune[0][0], 0, (string) $song->slug);

            if (in_array('round', (array) ($data['genre'] ?? []), true)) {
                $this->assertGreaterThan(1, $in, $song->slug.': the second voice is in');
            } else {
                $this->assertLessThanOrEqual(12, count($tune), (string) $song->slug);
                $this->assertLessThanOrEqual(16.001, $opening['beats'], (string) $song->slug);
            }
        }

        // Are You Sleeping's second voice comes in two bars on.
        $round = SongOpening::of((array) $songs->firstWhere('slug', 'are-you-sleeping')?->currentVersion?->data);
        $this->assertSame([[8.0, 1.0], []], [array_slice($round['parts'][1]['notes'][0], 0, 2), $round['parts'][2]['notes']]);
    }
}
