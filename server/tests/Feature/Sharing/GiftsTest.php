<?php

declare(strict_types=1);

namespace Tests\Feature\Sharing;

use App\Models\Harmony;
use App\Models\Template;
use App\Support\Flags;
use App\Support\Gifts\GiftSongs;
use App\Support\Templates\Catalogue;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Tests\Support\Sharing;
use Tests\Support\Wav;
use Tests\TestCase;

/**
 * Send it to someone (the gifts switch): the songs offered, the counts and the ref, and the name that never reaches
 * the server.
 */
final class GiftsTest extends TestCase
{
    use RefreshDatabase;
    use Sharing;

    public function test_off_it_offers_nothing_and_on_only_the_candidates_open_now(): void
    {
        // Silent Night, synced from its real file: live, reviewed and public domain.
        $folder = storage_path('framework/testing/gifts-'.uniqid());
        File::ensureDirectoryExists($folder);
        File::copy(database_path('templates/silent-night.json'), $folder.'/silent-night.json');
        config(['templates.folders' => [$folder]]);
        $this->artisan('app:templates:sync')->assertSuccessful();
        File::deleteDirectory($folder);
        $this->assertTrue(Catalogue::isOpen(Template::query()->where('slug', 'silent-night')->with('currentVersion')->firstOrFail()));

        $this->getJson('/api/auth/config')->assertOk()->assertJsonPath('data.gifts', false)->assertJsonPath('data.giftSongs', []);

        app(Flags::class)->set('gifts', 'on', null, 'test');
        // A candidate that isn't a song, or isn't open, is left out; the rest keep config's order and kind.
        config(['gifts.candidates' => ['not-a-song' => 'birthday', 'silent-night' => 'carol']]);
        $this->getJson('/api/auth/config')->assertOk()->assertJsonPath('data.gifts', true)->assertJsonPath('data.giftSongs', [['id' => 'silent-night', 'kind' => 'carol']]);

        Template::query()->where('slug', 'silent-night')->update(['withdrawn_at' => now()]);
        $this->assertSame([], $this->getJson('/api/auth/config')->json('data.giftSongs'));
    }

    public function test_its_counts_and_ref_are_kept(): void
    {
        config(['counts.enabled' => true]);
        $this->assertEqualsCanonicalizing(GiftSongs::appKinds(), array_values(array_intersect(GiftSongs::appKinds(), (array) config('counts.kinds'))));
        $this->assertContains('gift', (array) config('counts.sources'));

        $this->postJson('/api/counts', ['events' => [['kind' => 'gift_made:hanukkah'], ['kind' => 'gift_sent:copy']], 'signedIn' => false])->assertNoContent();
        $this->assertEqualsCanonicalizing(['gift_made:hanukkah', 'gift_sent:copy'], DB::table('usage_counts')->pluck('kind')->all());

        // Someone arriving from a card's link is counted as the gift's, as any ref is on arrival.
        $this->postJson('/api/counts', ['events' => [['kind' => 'f_arrive']], 'signedIn' => false, 'source' => 'gift'])->assertNoContent();
        $this->assertSame(['gift'], DB::table('usage_counts')->where('kind', 'f_arrive')->pluck('source')->all());
    }

    public function test_a_stray_name_on_a_shared_harmony_is_stored_nowhere(): void
    {
        $this->owner();
        [$project] = $this->recordedProject();
        $wav = Wav::stereo(2.0);

        $id = (string) $this->startHarmony($project, $wav, ['title' => null, 'to' => 'Zebedee Quillfeather', 'recipient' => 'Zebedee Quillfeather', 'gift' => ['name' => 'Zebedee Quillfeather']])->assertCreated()->json('data.id');

        $harmony = Harmony::query()->where('public_id', $id)->firstOrFail();
        $this->assertStringNotContainsString('Zebedee', (string) json_encode($harmony->getAttributes()));
    }
}
