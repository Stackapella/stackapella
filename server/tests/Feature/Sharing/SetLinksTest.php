<?php

declare(strict_types=1);

namespace Tests\Feature\Sharing;

use App\Models\SetLink;
use App\Models\User;
use App\Support\Flags;
use App\Support\Sets\SetSongs;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

/**
 * A director's set link (the set_links switch): open songs only, nothing about the choir kept, the same list one code,
 * each language's pages, the counts and the limit, and the public site's cross-host post.
 */
final class SetLinksTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        // Silent Night (open) and It Is Well, synced from their real files.
        $folder = storage_path('framework/testing/sets-'.uniqid());
        File::ensureDirectoryExists($folder);
        File::copy(database_path('templates/silent-night.json'), $folder.'/silent-night.json');
        File::copy(database_path('templates/it-is-well.json'), $folder.'/it-is-well.json');
        config(['templates.folders' => [$folder], 'hosts.public_url' => 'https://stackapella.example.com', 'counts.enabled' => true]);
        $this->artisan('app:templates:sync')->assertSuccessful();
        File::deleteDirectory($folder);
        Cache::forget('sets:songs');
    }

    private function on(): void
    {
        app(Flags::class)->set('set_links', 'on', null, 'test');
    }

    public function test_off_both_are_a_404(): void
    {
        $this->assertMatchesContract($this->postJson('/api/sets', ['items' => [['song' => 'silent-night', 'part' => 'alto']]]), 'sets.create', 404);
        $this->assertMatchesContract($this->getJson('/api/sets/Xk4pQ9tB'), 'sets.show', 404);
    }

    public function test_a_set_made_from_a_part_pages_line_is_counted_by_that_ref_never_stored_with_it(): void
    {
        $this->on();
        config(['counts.enabled' => true]);

        $this->postJson('/api/sets', ['items' => [['song' => 'silent-night', 'part' => 'alto']], 'ref' => 'part-page-set'])->assertCreated();
        // A ref that isn't one of ours is grouped as any other source.
        $this->postJson('/api/sets', ['items' => [['song' => 'it-is-well', 'part' => null]], 'ref' => 'somebody-else'])->assertCreated();
        $this->postJson('/api/sets', ['items' => [['song' => 'silent-night', 'part' => null]]])->assertCreated();
        $this->postJson('/api/sets', ['items' => [['song' => 'silent-night', 'part' => 'tenor']], 'ref' => 'Not A Tag!'])->assertUnprocessable();

        $this->assertSame(['' => 1, 'other' => 1, 'part-page-set' => 1], DB::table('usage_counts')->where('kind', 'set_made')->orderBy('source')->pluck('count', 'source')->map(static fn (mixed $n): int => (int) $n)->all());
        $this->assertStringNotContainsString('part-page-set', (string) json_encode(DB::table('set_links')->get()));
    }

    public function test_a_guest_makes_a_set_of_open_songs_and_the_same_list_is_the_same_code(): void
    {
        $this->on();
        $items = [['song' => 'silent-night', 'part' => 'alto'], ['song' => 'it-is-well', 'part' => null]];

        $made = $this->postJson('/api/sets', ['items' => $items, 'locale' => 'es']);
        $this->assertMatchesContract($made, 'sets.create', 201);
        $code = (string) $made->json('data.code');
        $made->assertJsonPath('data.url', 'https://stackapella.example.com/es/set/'.$code)
            ->assertJsonPath('data.items.0', ['song' => 'silent-night', 'title' => 'Silent Night', 'part' => 'alto', 'partName' => 'Alto', 'songUrl' => 'https://stackapella.example.com/es/songs/silent-night', 'partUrl' => 'https://stackapella.example.com/es/songs/silent-night/alto'])
            ->assertJsonPath('data.items.1.partUrl', null)->assertJsonPath('data.missing', 0);

        // Again: the same code, nothing new kept. The language is never kept.
        $this->postJson('/api/sets', ['items' => $items])->assertCreated()->assertJsonPath('data.code', $code)->assertJsonPath('data.url', 'https://stackapella.example.com/set/'.$code);
        $this->assertSame(1, SetLink::query()->count());
        $this->assertSame(['id', 'code', 'items', 'items_hash', 'created_at', 'opened_on'], array_keys((array) DB::table('set_links')->first()));
        $this->assertSame(1, (int) DB::table('usage_counts')->where('kind', 'set_made')->sum('count'));

        $shown = $this->getJson('/api/sets/'.$code);
        $this->assertMatchesContract($shown, 'sets.show', 200);
        $shown->assertJsonPath('data.items.0.songUrl', 'https://stackapella.example.com/songs/silent-night')->assertJsonCount(2, 'data.items');
        $this->assertSame(1, (int) DB::table('usage_counts')->where('kind', 'set_opened')->sum('count'));
        $this->assertNotNull(SetLink::query()->value('opened_on'));
    }

    public function test_a_song_not_open_here_or_a_part_it_hasnt_is_refused_and_a_song_gone_since_is_missing(): void
    {
        $this->on();

        $refused = $this->postJson('/api/sets', ['items' => [['song' => 'silent-night', 'part' => 'descant'], ['song' => 'not-a-song', 'part' => null]]]);
        $this->assertMatchesContract($refused, 'sets.create', 422);
        $refused->assertJsonValidationErrors(['items.0.part', 'items.1.song']);
        // Twice the same, or more than 20, is refused before any song is looked at.
        $this->postJson('/api/sets', ['items' => [['song' => 'silent-night', 'part' => 'alto'], ['song' => 'silent-night', 'part' => 'alto']]])->assertJsonValidationErrors(['items.1']);
        $this->postJson('/api/sets', ['items' => array_fill(0, 21, ['song' => 'silent-night', 'part' => null])])->assertJsonValidationErrors(['items']);
        // Nothing but songs and parts: a name for the set or the choir is refused, never kept.
        $this->postJson('/api/sets', ['items' => [['song' => 'silent-night', 'part' => null, 'choir' => 'St Mary\'s']]])->assertJsonValidationErrors(['items.0']);
        $this->assertSame(0, SetLink::query()->count());

        $code = (string) $this->postJson('/api/sets', ['items' => [['song' => 'silent-night', 'part' => 'alto'], ['song' => 'it-is-well', 'part' => 'bass']]])->assertCreated()->json('data.code');
        DB::table('templates')->where('slug', 'it-is-well')->update(['withdrawn_at' => now()]);
        Cache::forget('sets:songs');
        $this->getJson('/api/sets/'.$code)->assertOk()->assertJsonCount(1, 'data.items')->assertJsonPath('data.missing', 1);
    }

    public function test_the_picker_and_the_check_are_one_list(): void
    {
        $songs = SetSongs::forCountry('');

        $this->assertSame(['soprano', 'alto', 'tenor', 'bass'], array_column($songs['silent-night']['parts'], 'key'));
        $this->assertSame('Silent Night', $songs['silent-night']['title']);
    }

    public function test_ten_an_hour_from_one_network(): void
    {
        $this->on();

        foreach (range(1, 10) as $n) {
            $this->postJson('/api/sets', ['items' => [['song' => 'silent-night', 'part' => null]]])->assertCreated();
        }

        $this->assertMatchesContract($this->postJson('/api/sets', ['items' => [['song' => 'silent-night', 'part' => null]]]), 'sets.create', 429);
    }

    public function test_the_public_site_may_post_it_cross_host_without_credentials(): void
    {
        $this->on();
        // The public site's origin (PUBLIC_URL in production).
        config(['cors.allowed_origins' => ['https://stackapella.example.com']]);

        $preflight = $this->call('OPTIONS', '/api/sets', [], [], [], ['HTTP_ORIGIN' => 'https://stackapella.example.com', 'HTTP_ACCESS_CONTROL_REQUEST_METHOD' => 'POST', 'HTTP_ACCESS_CONTROL_REQUEST_HEADERS' => 'content-type']);
        $this->assertSame('https://stackapella.example.com', $preflight->headers->get('Access-Control-Allow-Origin'));
        $this->assertNull($preflight->headers->get('Access-Control-Allow-Credentials'));

        $made = $this->withHeaders(['Origin' => 'https://stackapella.example.com'])->postJson('/api/sets', ['items' => [['song' => 'silent-night', 'part' => null]]]);
        $made->assertCreated();
        $this->assertSame('https://stackapella.example.com', $made->headers->get('Access-Control-Allow-Origin'));
        $made->assertCookieMissing((string) config('session.cookie'));
    }

    public function test_run_this_as_a_choir_group_starts_the_group_with_the_sets_songs(): void
    {
        $this->on();
        $code = (string) $this->postJson('/api/sets', ['items' => [['song' => 'silent-night', 'part' => 'alto'], ['song' => 'silent-night', 'part' => null], ['song' => 'it-is-well', 'part' => null]]])->json('data.code');

        // Start a group's sheet reads the set first: not an opening.
        $this->getJson('/api/sets/'.$code.'?for=group')->assertOk()->assertJsonCount(3, 'data.items');
        $this->assertSame(0, (int) DB::table('usage_counts')->where('kind', 'set_opened')->sum('count'));

        // Read back as the app's session would (strict mode: every column loaded, adult_confirmed_at included).
        $this->actingAs(User::factory()->create()->fresh() ?? throw new \RuntimeException('no user'));
        $made = $this->postJson('/api/groups', ['name' => 'Thursday Singers', 'adult' => true, 'set' => $code]);
        $this->assertMatchesContract($made, 'groups.create', 201);
        $this->assertSame(['silent-night', 'it-is-well'], array_column((array) $made->json('data.songs'), 'templateId'));
        $this->assertSame(1, (int) DB::table('usage_counts')->where('kind', 'set_to_group')->sum('count'));

        // A code that isn't a set: the group is still made, empty, and nothing counted.
        $this->postJson('/api/groups', ['name' => 'Sunday Choir', 'adult' => true, 'set' => 'Zz9Zz9Zz'])->assertCreated()->assertJsonPath('data.songs', []);
        $this->assertSame(1, (int) DB::table('usage_counts')->where('kind', 'set_to_group')->sum('count'));
    }
}
