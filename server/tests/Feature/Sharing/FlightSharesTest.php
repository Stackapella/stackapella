<?php

declare(strict_types=1);

namespace Tests\Feature\Sharing;

use App\Actions\Sharing\ModerateHarmony;
use App\Actions\Templates\SyncOfficialTemplates;
use App\Actions\Users\DeleteAccount;
use App\Enums\SubmissionStatus;
use App\Jobs\BuildExport;
use App\Models\BetaAssignment;
use App\Models\BetaSinger;
use App\Models\BetaSubmission;
use App\Models\DataExport;
use App\Models\Flag;
use App\Models\FlagUser;
use App\Models\FlightVoice;
use App\Models\Harmony;
use App\Models\Project;
use App\Models\Take;
use App\Models\Template;
use App\Models\TemplateGuide;
use App\Models\TemplateVersion;
use App\Models\User;
use App\Services\Sharing\FlightCard;
use App\Services\Sharing\SongCard;
use App\Support\Flags;
use App\Support\Http\Hosts;
use App\Support\Sharing\Flight;
use App\Support\Sharing\HarmonyFacts;
use App\Support\Sharing\HarmonyFiles;
use App\Support\Sharing\SongSheet;
use App\Support\Templates\FlySong;
use App\Support\Usage\Plans;
use App\Support\Web\AppShell;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Support\Sharing;
use Tests\Support\Wav;
use Tests\TestCase;
use ZipArchive;

/**
 * A flight of Fly the Song shared as a harmony (docs/fly-replay-plan.md, step 2): what's kept, what's refused, and who sees it.
 */
final class FlightSharesTest extends TestCase
{
    use RefreshDatabase;
    use Sharing;

    /**
     * The alto's (the test project's one part), two seconds of A4, a ring caught, one missed.
     *
     * @param  array<string, mixed>  $with
     * @return array<string, mixed>
     */
    private static function flight(array $with = []): array
    {
        return ['v' => 1, 'land' => 4_000_000_000, 'octave' => -12, 'shift' => 3, 'open' => 2.35, 'part' => 'alto', 'fork' => null, 'from' => -1.6, 'line' => self::line(120), 'rings' => 'cm', 'forks' => null, 'moment' => 'comet', ...$with];
    }

    private static function line(int $steps, int $reading = 69 * Flight::PER_SEMITONE): string
    {
        return base64_encode(str_repeat(pack('v', $reading), $steps));
    }

    private function flyer(): User
    {
        app(SyncOfficialTemplates::class)->handle();
        $user = $this->owner();
        FlagUser::query()->forceCreate(['flag' => Flight::FLAG, 'user_id' => $user->id]);

        return $user;
    }

    /** @return array<string, mixed>|null what the page is given to fly */
    private function onThePage(Harmony $harmony): ?array
    {
        // A page is another visit: the switches are read once a request.
        $this->app->forgetInstance(Flags::class);
        $this->app->forgetInstance(Flight::class);

        return app(HarmonyFacts::class)->page($harmony->fresh() ?? $harmony)['flight'];
    }

    public function test_a_singer_heard_behind_a_flight_is_credited_by_name_in_whatever_key_they_sang(): void
    {
        $this->flyer();
        [$project] = $this->recordedProject();
        $song = Template::query()->where('slug', 'amazing-grace')->firstOrFail();
        $sung = static function (BetaSinger $singer, int $transpose) use ($song): BetaSubmission {
            $asked = BetaAssignment::factory()->create(['beta_singer_id' => $singer->id, 'template_id' => $song->id, 'part_key' => 'alto', 'transpose' => $transpose]);

            return BetaSubmission::factory()->create(['beta_assignment_id' => $asked->id, 'template_version_id' => $song->current_version_id, 'part_key' => 'alto', 'status' => SubmissionStatus::Accepted]);
        };
        [$known, $other] = [BetaSinger::factory()->accepted()->consented()->create(), BetaSinger::factory()->accepted()->consented()->create()];
        $guide = TemplateGuide::factory()->create(['template_version_id' => $song->current_version_id, 'part_key' => 'alto', 'beta_submission_id' => $sung($known, 0)->id, 'published_at' => now()]);
        $flown = FlightVoice::factory()->create(['template_version_id' => $song->current_version_id, 'part_key' => 'alto', 'transpose' => 3, 'beta_submission_id' => $sung($known, 3)->id]);
        $theirs = FlightVoice::factory()->create(['template_version_id' => $song->current_version_id, 'part_key' => 'alto', 'transpose' => 6, 'beta_submission_id' => $sung($other, 6)->id]);

        $harmony = $this->shareHarmony($project, with: ['flight' => self::flight(), 'guides' => ['flight-'.$flown->sqid()]]);
        $this->assertSame([$guide->id], $harmony->guide_ids, 'the same singer\'s own recording of the part stands for it');
        $this->assertSame([], $this->shareHarmony($project, with: ['flight' => self::flight(), 'guides' => ['flight-'.$theirs->sqid(), 'flight-nobody']])->guide_ids, 'and nobody else\'s name is ever put to it');
    }

    public function test_a_flight_is_shared_with_its_mix_and_its_page_flies_it(): void
    {
        $this->flyer();
        [$project] = $this->recordedProject();
        $flight = self::flight();

        $harmony = $this->shareHarmony($project, with: ['flight' => $flight]);

        // Kept as sent (a JSON column keeps no order), and never in the API's answer: only that there is one.
        $this->assertEquals($flight, $harmony->flight);
        $shown = $this->getJson('/api/harmonies/'.$harmony->public_id);
        $this->assertMatchesContract($shown, 'harmonies.show', 200);
        $shown->assertJsonPath('data.hasFlight', true)->assertJsonMissingPath('data.flight');

        $page = $this->onThePage($harmony);
        $this->assertSame($flight['line'], $page['line'] ?? null);
        $this->assertSame('cm', $page['rings'] ?? null);
        $this->assertSame(['id' => 'amazing-grace', 'version' => self::amazingGraceVersion()], $page['template'] ?? null);
        // The song as the rules read it, and no more of its template.
        $this->assertSame('amazing-grace', $page['song']['id'] ?? null);
        $this->assertEqualsCanonicalizing(['key', 'name', 'range', 'melody', 'guide'], array_keys((array) ($page['song']['parts'][0] ?? [])));
        $this->assertNotEmpty($page['song']['parts'][0]['guide']['notes'] ?? []);
        $this->assertArrayNotHasKey('licence', (array) ($page['song'] ?? []));
        // Where the song starts in the mix, as sent.
        $this->assertSame(($harmony->beat_zero_ms ?? 0) / 1000, $page['beatZeroSeconds'] ?? null);

        // Its page: one of its two rings caught, the app's own import map, and three.js allowed there and on no other share's page.
        $shown = $this->get('/h/'.$harmony->public_id)->assertOk();
        $shown->assertSee('data-flight', false)->assertSee('1 of 2 rings')->assertSee(app(AppShell::class)->importMap(), false)->assertSee('data-report-open', false);
        // The game's lettering is asked for here, and on no other share's page (Alegreya itself is every painted page's title face; its Sans is the game's).
        $shown->assertSee('/fonts/alegreya-latin-800.woff2', false)->assertSee('/fonts/alegreya-sans-latin-700.woff2', false);
        $scripts = static fn (TestResponse $page): string => (string) collect(explode('; ', (string) $page->headers->get('Content-Security-Policy')))->first(static fn (string $rule): bool => str_starts_with($rule, 'script-src'));
        // Beside what every page may run: three.js and the import map that names it, never Vue nor the app's other scripts.
        $this->assertCount(1, preg_grep('#/npm/three@#', app(AppShell::class)->drawingSources()) ?: []);
        $this->assertCount(2, app(AppShell::class)->drawingSources());
        $this->assertContains(app(AppShell::class)->drawingSources()[1], app(AppShell::class)->scriptHashes(), 'the map as the app has it');
        foreach (app(AppShell::class)->drawingSources() as $source) {
            $this->assertStringContainsString($source, $scripts($shown));
        }
        $this->assertStringNotContainsString('/npm/vue@', $scripts($shown));
        $this->assertStringNotContainsString('unsafe', $scripts($shown));

        FlagUser::query()->where('flag', Flight::FLAG)->delete();
        $this->app->forgetInstance(Flags::class);
        $this->app->forgetInstance(Flight::class);
        $plain = $this->get('/h/'.$harmony->public_id)->assertOk()->assertDontSee('data-flight', false)->assertSee('data-player', false);
        $plain->assertDontSee($flight['line'], false)->assertDontSee('importmap', false)->assertDontSee('alegreya-sans', false);
        $this->assertSame((string) $this->get('/h/'.$this->plainHarmony()->public_id)->assertOk()->headers->get('Content-Security-Policy'), (string) $plain->headers->get('Content-Security-Policy'));
        $this->assertSame(str_replace(' '.implode(' ', app(AppShell::class)->drawingSources()), '', $scripts($shown)), $scripts($plain), 'nothing else differs');
    }

    public function test_its_page_has_the_plus_badge_after_its_singers_name_as_every_song_they_share(): void
    {
        $user = $this->flyer();
        $user->forceFill(['name' => 'Ana Ruiz', 'plan' => 'plus', 'adult_confirmed_at' => now()])->save();
        [$project] = $this->recordedProject();
        $harmony = $this->shareHarmony($project, with: ['flight' => self::flight()]);

        $html = (string) $this->get('/h/'.$harmony->public_id)->assertOk()->assertSee('data-flight', false)->getContent();
        $this->assertMatchesRegularExpression('/Sung by Ana Ruiz <span [^>]*data-plus-badge>/', $html);
        $this->assertStringContainsString('(has Plus)', $html);

        $user->forceFill(['show_plus_badge' => false])->save();
        $this->get('/h/'.$harmony->public_id)->assertOk()->assertSee('Sung by Ana Ruiz')->assertDontSee('data-plus-badge', false);
    }

    public function test_its_page_is_in_the_language_of_whoever_opens_the_link(): void
    {
        $this->flyer();
        [$project] = $this->recordedProject();
        $path = '/h/'.$this->shareHarmony($project, with: ['flight' => self::flight()])->public_id;
        $spanish = ['Ver y escuchar', '1 de 2 aros', 'Cada nota que canta hace volar el avión.', 'Vuela la canción'];
        $see = fn (string $accepts) => $this->withHeaders(['Accept-Language' => $accepts])->get($path)->assertOk();

        // Not before Spanish is open to everyone; then by the browser, and never kept by a shared cache.
        app(Flags::class)->set('lang_es', 'off', null, 'Spanish not open');
        $see('es-MX,es;q=0.9')->assertSee('<html lang="en"', false)->assertSee('Watch and listen');
        app(Flags::class)->set('lang_es', 'on', null, 'Spanish checked');
        $page = $see('es-MX,es;q=0.9,en;q=0.8')->assertSee('<html lang="es"', false)->assertDontSee('Watch and listen')->assertDontSee('Every note they sing');
        foreach ($spanish as $words) {
            $page->assertSee($words);
        }
        $this->assertStringContainsString('private', (string) $page->headers->get('Cache-Control'));
        $this->assertEqualsCanonicalizing(['Accept-Language', 'Cookie'], $page->baseResponse->getVary());
        $this->assertSame('en', app()->getLocale(), 'for this page only');

        // The language picked in the site's menu comes first, and the menu's links stay on this page.
        $page->assertSee('href="'.Hosts::publicUrl().$path.'" hreflang="en"', false);
        $this->withUnencryptedCookie('sa_lang', 'en');
        $see('es')->assertSee('<html lang="en"', false)->assertSee('1 of 2 rings');
        // A link preview's crawler names no language.
        $this->flushHeaders()->withUnencryptedCookies(['sa_lang' => '']);
        $this->get($path, ['Accept-Language' => ''])->assertOk()->assertSee('<html lang="en"', false);
        $this->get('/h/nosuchharmony', ['Accept-Language' => 'es'])->assertNotFound()->assertSee('Esta armonía no está disponible');
    }

    #[DataProvider('versions')]
    public function test_a_flight_by_the_rules_of_today_or_of_before_is_flown_by_its_own(int $version): void
    {
        $this->flyer();
        [$project] = $this->recordedProject();
        $harmony = $this->shareHarmony($project, with: ['flight' => self::flight(['v' => $version])]);

        $this->assertSame($version, $this->onThePage($harmony)['v'] ?? null);

        // And by a friend's app that sings with it.
        $given = $this->getJson('/api/harmonies/'.$harmony->public_id.'/flight');
        $this->assertMatchesContract($given, 'harmonies.flight', 200);
        $given->assertJsonPath('data.flights.0.v', $version);
    }

    /** @return array<string, array{int}> */
    public static function versions(): array
    {
        return ['the first' => [1], 'golds' => [2], 'a richer gold' => [3], 'the key that follows' => [4]];
    }

    /** The switch says whether the game flies new ones so (web/js/flight-key.js), never whether one that was is taken. */
    public function test_a_flight_whose_key_followed_is_taken_when_its_sent_after_the_switch_went_off(): void
    {
        $this->flyer();
        [$project] = $this->recordedProject();
        app(Flags::class)->set('fly_key', 'on', null, 'test');
        app(Flags::class)->set('fly_key', 'off', null, 'test');
        $this->app->forgetInstance(Flags::class);
        $this->assertFalse(app(Flags::class)->on('fly_key'));

        $harmony = $this->shareHarmony($project, with: ['flight' => self::flight(['v' => 4])]);

        $this->assertSame(4, $harmony->flight['v'] ?? null);
    }

    public function test_a_shared_flight_whose_key_followed_is_shown_the_same_with_the_switch_off(): void
    {
        $this->flyer();
        [$project] = $this->recordedProject();
        app(Flags::class)->set('fly_key', 'on', null, 'test');
        $harmony = $this->shareHarmony($project, with: ['flight' => self::flight(['v' => 4])]);
        $shown = function () use ($harmony): array {
            $page = $this->onThePage($harmony);
            $given = $this->getJson('/api/harmonies/'.$harmony->public_id.'/flight');
            $this->assertMatchesContract($given, 'harmonies.flight', 200);
            $this->get('/h/'.$harmony->public_id)->assertOk()->assertSee('1 of 2 rings');

            return [$page, $given->json('data.flights')];
        };
        $on = $shown();
        $this->assertSame([4, 4], [$on[0]['v'] ?? null, $on[1][0]['v'] ?? null]);

        app(Flags::class)->set('fly_key', 'off', null, 'test');

        $this->assertSame($on, $shown());
    }

    public function test_a_moment_the_game_doesnt_have_is_left_out_and_the_flight_still_shared(): void
    {
        $this->flyer();
        [$project] = $this->recordedProject();

        $harmony = $this->shareHarmony($project, with: ['flight' => self::flight(['moment' => '../../nothing'])]);
        $this->assertNotNull($harmony->flight);
        $this->assertNull($harmony->flight['moment'] ?? null);

        [$other] = $this->recordedProject();
        $older = self::flight();
        unset($older['moment']);
        $this->assertNotNull($this->shareHarmony($other, with: ['flight' => $older])->flight, 'an app from before it was sent');
    }

    /** Another share, with no flight: a harmony's page as it has always been. */
    private function plainHarmony(): Harmony
    {
        $harmony = Harmony::factory()->create(['project_id' => null]);
        Storage::disk('private')->put((string) $harmony->audio_key, 'aac');
        Storage::disk('private')->put((string) $harmony->card_key, 'jpg');
        app(HarmonyFiles::class)->sync($harmony);

        return $harmony->refresh();
    }

    public function test_its_stars_are_at_the_heights_they_were_sung(): void
    {
        $version = new TemplateVersion;
        $version->data = ['parts' => [['key' => 'alto', 'guide' => ['notes' => [['pitch' => 60], ['pitch' => 67], ['pitch' => 72]]]]]];

        $this->assertEquals([
            ['x' => 0.0, 'y' => 0.0, 'caught' => true],
            ['x' => 0.5, 'y' => 7 / 12, 'caught' => false],
            ['x' => 1.0, 'y' => 1.0, 'caught' => true],
        ], Flight::stars(self::flight(['rings' => 'cmc']), $version));
        $this->assertSame([], Flight::stars(self::flight(), null));
    }

    public function test_its_card_is_a_picture_of_the_flight(): void
    {
        foreach ([[], [['x' => 0.0, 'y' => 0.5, 'caught' => true]], array_fill(0, 400, ['x' => 0.3, 'y' => 1.0, 'caught' => true])] as $stars) {
            $card = app(FlightCard::class)->render(str_repeat('A long title ', 9), 'Sung by Dana', 'Amazing Grace', $stars, null);
            $size = getimagesizefromstring($card);
            $this->assertIsArray($size);
            $this->assertSame([1200, 630, 'image/jpeg'], [$size[0], $size[1], $size['mime']]);
            $this->assertLessThan(300_000, strlen($card));
        }
    }

    public function test_on_its_songs_own_watercolor_the_card_keeps_every_word_and_the_stars_won(): void
    {
        $stories = storage_path('framework/testing/stories-'.getmypid());
        File::ensureDirectoryExists($stories.'/media/a-song');
        File::put($stories.'/paintings.json', (string) json_encode(['a-song' => ['picture' => '2'], 'no-sheet' => ['picture' => '1'], 'odd' => 'not a painting']));
        $blank = imagecreatetruecolor(1200, 630);
        $this->assertNotFalse($blank);
        imagefill($blank, 0, 0, (int) imagecolorallocate($blank, 251, 245, 232));
        imagejpeg($blank, $stories.'/media/a-song/2-wc-card.jpg', 95);
        config(['content.stories' => $stories]);

        $of = static fn (string $slug): ?string => SongSheet::path((new TemplateVersion)->setRelation('template', new Template(['slug' => $slug])));
        $sheet = $of('a-song');
        $this->assertSame([$stories.'/media/a-song/2-wc-card.jpg', $sheet, null, null, null], [$sheet, $of('a-song-uk'), $of('no-sheet'), $of('odd'), SongSheet::path(null)]);

        // A song with a place painted for the game has that one's.
        copy((string) $sheet, $stories.'/media/a-song/place-wc-card.jpg');
        $this->assertSame($stories.'/media/a-song/place-wc-card.jpg', $of('a-song'));

        foreach (['Joy', 'Twinkle, Twinkle, Little Star', str_repeat('A long title ', 9), str_repeat('W', 80)] as $title) {
            $card = app(SongCard::class)->render((string) $sheet, $title, 'Sung by Dana', 2);
            $this->assertLessThanOrEqual(SongCard::MAX_BYTES, strlen($card));
            $drawn = imagecreatefromstring($card);
            $this->assertNotFalse($drawn);

            // Nothing outside the middle square, where some apps cut it.
            foreach ([200, 280, 284, 916, 1000] as $x) {
                for ($y = 0; $y < 630; $y += 3) {
                    $this->assertGreaterThan(600, array_sum(array_slice(imagecolorsforindex($drawn, (int) imagecolorat($drawn, $x, $y)), 0, 3)), "{$title}: {$x}, {$y}");
                }
            }
            // Two stars, side by side in the middle, and nothing where a third would be.
            $blue = static fn (int $x, int $y): int => imagecolorsforindex($drawn, (int) imagecolorat($drawn, $x, $y))['blue'];
            $this->assertSame([true, true, false], [$blue(551, 356) < 170, $blue(649, 356) < 170, $blue(692, 349) < 170], $title);
        }

        File::deleteDirectory($stories);
    }

    public function test_its_rings_win_the_stars_the_end_card_gives_for_them(): void
    {
        $this->assertSame([3, 3, 2, 2, 1, 1, 0], array_map(static fn (string $rings): int => Flight::won(['rings' => $rings]), ['cccccccccc', 'cccccccccm', 'ccccccccmm', 'cccccmmmmm', 'ccccmmmmmm', 'mm', '']));
    }

    /** The end card adds a little for a voice in tune: the app says what it gave, and it's held to what those rings could have come to. */
    public function test_the_stars_its_end_card_gave_are_kept_as_far_as_its_rings_bear_them_out(): void
    {
        $won = static fn (string $rings, ?int $said, ?string $forks = null): int => Flight::won(['rings' => $rings, 'forks' => $forks, 'won' => $said]);
        $this->assertSame([3, 2, 2], [$won('cccccccmmm', 3), $won('cccccccmmm', null), $won('cccccccmmm', 1)], 'seven of ten: two alone, three in tune');
        $this->assertSame([2, 2, 1], [$won('cccmmmmmmm', 3), $won('cccmmmmmmm', 2), $won('ccmmmmmmmm', 3)], 'fewer rings, never more than they could give');
        $this->assertSame([1, 0, 2], [$won('mmmm', 3), $won('', 3), $won('coomm', 1, 'mccmm')], 'none caught, none to catch, and the second line\'s count');

        $this->flyer();
        [$project] = $this->recordedProject();
        $harmony = $this->shareHarmony($project, with: ['flight' => self::flight(['rings' => 'cm', 'won' => 3])]);
        $this->assertSame(2, $harmony->flight['won'] ?? null);
        $this->assertArrayNotHasKey('won', (array) $this->onThePage($harmony));
        $given = $this->getJson('/api/harmonies/'.$harmony->public_id.'/flight');
        $this->assertMatchesContract($given, 'harmonies.flight', 200);
        $this->assertArrayNotHasKey('won', (array) $this->shareHarmony($project, with: ['flight' => self::flight(['won' => null])])->flight);

        foreach ([4, -1, 'many', 1.5] as $wrong) {
            $this->startHarmony($project, Wav::stereo(2.0), ['flight' => self::flight(['won' => $wrong])])->assertUnprocessable()->assertJsonValidationErrors('flight.won');
        }
    }

    public function test_the_app_is_told_whether_this_account_may_share_one(): void
    {
        $this->getJson('/api/auth/config')->assertOk()->assertJsonPath('data.flightShares', false);
        $this->flyer();
        $told = $this->getJson('/api/auth/config');
        $this->assertMatchesContract($told, 'auth.config', 200);
        $told->assertJsonPath('data.flightShares', true);
    }

    public function test_a_share_that_isnt_a_flight_says_so(): void
    {
        $this->flyer();
        [$project] = $this->recordedProject();

        $harmony = $this->shareHarmony($project);

        $this->assertNull($harmony->flight);
        $this->getJson('/api/harmonies/'.$harmony->public_id)->assertJsonPath('data.hasFlight', false);
        $this->assertNull($this->onThePage($harmony));
    }

    public function test_without_the_switch_the_mix_is_shared_and_the_flight_isnt_kept(): void
    {
        app(SyncOfficialTemplates::class)->handle();
        $this->owner();
        [$project] = $this->recordedProject();

        $harmony = $this->shareHarmony($project, with: ['flight' => self::flight()]);

        $this->assertNull($harmony->flight);
        $this->getJson('/api/harmonies/'.$harmony->public_id)->assertJsonPath('data.status', 'ready')->assertJsonPath('data.hasFlight', false);
    }

    public function test_deleting_the_flight_stops_its_links_and_no_other(): void
    {
        $this->flyer();
        [$project, $part] = $this->recordedProject();
        $take = Take::query()->sole();
        $flown = $this->shareHarmony($project, with: ['flight' => self::flight()]);
        $mix = $this->shareHarmony($project);

        // Out of the kept takes only, as the Studio does: nothing shared changes.
        $this->savePart($part, $project, 2)->assertOk();
        $this->deleteJson('/api/takes/'.$take->uuid)->assertNoContent();
        $this->get('/h/'.$flown->public_id)->assertOk();

        // Delete on the flight itself, asked again once the take is already there (an answer lost on the way).
        $sound = (string) $flown->audio_key;
        Storage::disk('private')->assertExists($sound);
        $this->deleteJson('/api/takes/'.$take->uuid.'?everywhere=1')->assertNoContent();
        $gone = $flown->refresh()->deleted_at;
        $this->assertNotNull($gone);
        $this->assertNull($flown->flight);
        Storage::disk('private')->assertMissing($sound);
        $this->assertNotSame(200, $this->get('/h/'.$flown->public_id)->status());
        $this->assertNull($mix->refresh()->deleted_at);

        // Twice is once.
        $this->deleteJson('/api/takes/'.$take->uuid.'?everywhere=1')->assertNoContent();
        $this->assertEquals($gone, $flown->refresh()->deleted_at);

        // Recently deleted brings back the recording, not its link.
        $this->postJson('/api/takes/'.$take->uuid.'/restore')->assertOk()->assertJsonPath('data.currentTakeId', $take->uuid);
        $this->assertNotNull($flown->refresh()->deleted_at);
        $this->assertNotSame(200, $this->get('/h/'.$flown->public_id)->status());
    }

    /**
     * The alto of the test project, and the tenor and a voice sung freely over it, each its own part with its own take.
     *
     * @return array{string, list<string>, list<Take>}
     */
    private function layered(): array
    {
        [$project, $alto] = $this->recordedProject();
        $parts = [$alto];

        foreach (['tenor', null] as $i => $key) {
            $parts[] = $part = (string) Str::uuid();
            $this->savePart($part, $project, 0, ['order' => $i + 1, 'name' => $key ?? 'Free', 'templatePartKey' => $key])->assertOk();
            $take = $this->recordTake($part, seconds: 2.0);
            $this->savePart($part, $project, 1, ['order' => $i + 1, 'name' => $key ?? 'Free', 'templatePartKey' => $key, 'currentTakeId' => $take->uuid])->assertOk();
        }

        return [$project, $parts, array_values(Take::query()->orderBy('id')->get()->all())];
    }

    /**
     * @param  array<string, mixed>  $with
     * @return array<string, mixed>
     */
    private static function beside(string $part, array $with = []): array
    {
        return ['partId' => $part, 'v' => 2, 'octave' => 0, 'open' => null, 'part' => 'tenor', 'fork' => null, 'from' => -1.5, 'line' => self::line(120, 60 * Flight::PER_SEMITONE), 'rings' => 'cc', 'forks' => null, ...$with];
    }

    public function test_flights_sung_over_each_other_are_shared_as_one(): void
    {
        $this->flyer();
        [$project, [$alto, $tenor, $free], $takes] = $this->layered();
        $with = [self::beside($tenor, ['v' => 4]), self::beside($free, ['part' => null, 'rings' => null, 'line' => self::line(90)])];

        $harmony = $this->shareHarmony($project, with: ['partId' => $alto, 'flight' => self::flight(['with' => $with])]);

        // Every voice in it is known, and each line kept, without its part's id.
        $this->assertSame(array_map(static fn (Take $take): int => $take->id, $takes), $harmony->take_ids);
        $this->assertSame(['tenor', null], array_column($harmony->flight['with'] ?? [], 'part'));
        $this->assertSame(['cc', ''], array_column($harmony->flight['with'] ?? [], 'rings'));
        $this->assertArrayNotHasKey('partId', $harmony->flight['with'][0] ?? []);
        $this->assertSame($with[1]['line'], $this->onThePage($harmony)['with'][1]['line'] ?? null);
        $this->get('/h/'.$harmony->public_id)->assertOk()->assertSee('1 of 2 rings')->assertDontSee($tenor, false);

        // Whoever sings with it is given them all.
        $given = $this->getJson('/api/harmonies/'.$harmony->public_id.'/flight');
        $this->assertMatchesContract($given, 'harmonies.flight', 200);
        $this->assertSame(['alto', 'tenor', null], array_column((array) $given->json('data.flights'), 'part'));
        $this->assertSame([1, 4, 2], array_column((array) $given->json('data.flights'), 'v'), 'each by its own rules');
        $this->assertStringNotContainsString($free, (string) $given->getContent());
    }

    /** The test project made of another of our songs, at its newest version. */
    private function rowing(string $slug = 'row-row-row'): string
    {
        [$project] = $this->recordedProject();
        $version = TemplateVersion::query()->whereHas('template', static fn ($query) => $query->where('slug', $slug))->orderByDesc('version')->firstOrFail();
        Project::query()->where('uuid', $project)->update(['template_slug' => $slug, 'template_version' => $version->version]);

        return $project;
    }

    public function test_a_flight_heard_as_a_round_says_which_part_its_voice_comes_in_as(): void
    {
        $this->flyer();
        $round = $this->shareHarmony($this->rowing(), with: ['flight' => self::flight(['part' => 'soprano', 'round' => 'alto'])]);

        $this->assertSame('alto', $this->onThePage($round)['round'] ?? null);
        $given = $this->getJson('/api/harmonies/'.$round->public_id.'/flight');
        $this->assertMatchesContract($given, 'harmonies.flight', 200);
        $given->assertJsonPath('data.round', 'alto')->assertJsonCount(1, 'data.flights'); // one voice, twice
    }

    /** From an app that doesn't know of rounds, or a flight that isn't heard as one: kept and given as it always was. */
    public function test_a_flight_that_says_nothing_of_a_round_is_as_it_was(): void
    {
        $this->flyer();
        $project = $this->rowing();

        foreach ([[], ['round' => null]] as $with) {
            $harmony = $this->shareHarmony($project, with: ['flight' => self::flight(['part' => 'soprano', ...$with])]);
            $this->assertArrayNotHasKey('round', (array) $harmony->flight);
            $this->assertArrayNotHasKey('round', (array) $this->onThePage($harmony));
            $this->getJson('/api/harmonies/'.$harmony->public_id.'/flight')->assertOk()->assertJsonMissingPath('data.round');
        }
    }

    public function test_only_a_round_is_heard_as_one(): void
    {
        $this->flyer();
        $project = $this->rowing();
        $refused = fn (string $project, array $with): TestResponse => $this->startHarmony($project, Wav::stereo(2.0), ['flight' => self::flight($with)])->assertUnprocessable()->assertJsonValidationErrors('flight.round');

        $refused($project, ['part' => 'soprano', 'round' => 'kazoo']);
        $refused($project, ['part' => 'soprano', 'round' => 'soprano']);
        $refused($project, ['part' => 'alto', 'round' => 'soprano']); // it comes in first
        $refused($project, ['part' => 'soprano', 'round' => ['alto']]);
        $refused($project, ['part' => 'soprano', 'round' => 'alto', 'with' => [self::beside((string) Str::uuid())]]);
        $refused($this->rowing('amazing-grace'), ['part' => 'soprano', 'round' => 'alto']);
        $this->assertSame(0, Harmony::query()->count());
    }

    /** Whichever of its voices is deleted, all of the link goes: the mix holds them together. */
    public function test_deleting_any_voice_of_it_takes_its_line_and_sound_off_the_page(): void
    {
        $this->flyer();
        [$project, [$alto, $tenor], $takes] = $this->layered();
        $both = $this->shareHarmony($project, with: ['partId' => $alto, 'flight' => self::flight(['with' => [self::beside($tenor)]])]);
        $alone = $this->shareHarmony($project, with: ['partId' => $alto, 'flight' => self::flight()]);
        $sound = (string) $both->audio_key;
        $this->assertSame([$takes[0]->id, $takes[1]->id], $both->take_ids);

        // One that isn't in it changes nothing.
        $this->deleteJson('/api/takes/'.$takes[2]->uuid.'?everywhere=1')->assertNoContent();
        $this->assertNull($both->refresh()->deleted_at);

        $this->deleteJson('/api/takes/'.$takes[1]->uuid.'?everywhere=1')->assertNoContent();
        $this->assertNotNull($both->refresh()->deleted_at);
        $this->assertNull($both->flight);
        Storage::disk('private')->assertMissing($sound);
        $this->assertNotSame(200, $this->get('/h/'.$both->public_id)->status());
        $this->getJson('/api/harmonies/'.$both->public_id.'/flight')->assertNotFound();
        $this->assertNull($alone->refresh()->deleted_at, 'The first voice by itself is still shared.');
    }

    /** With the switch off the planes aren't kept, but every take in the mix still is known. */
    public function test_its_voices_are_known_without_the_switch(): void
    {
        $this->flyer();
        FlagUser::query()->where('flag', Flight::FLAG)->delete();
        [$project, [$alto, $tenor], $takes] = $this->layered();

        $harmony = $this->shareHarmony($project, with: ['partId' => $alto, 'flight' => self::flight(['with' => [self::beside($tenor)]])]);

        $this->assertNull($harmony->flight);
        $this->assertSame([$takes[0]->id, $takes[1]->id], $harmony->take_ids);
    }

    public function test_each_voice_beside_it_is_checked_as_strictly_as_the_first(): void
    {
        $this->flyer();
        [$project, [$alto, $tenor, $free], $takes] = $this->layered();
        $share = fn (array $with, ?string $partId = null): TestResponse => $this->startHarmony($project, Wav::stereo(2.0), ['partId' => $partId ?? $alto, 'flight' => self::flight(['with' => $with])]);

        foreach ([
            'flight.with.0.v' => ['v' => 5],
            'flight.with.0.octave' => ['octave' => 6],
            'flight.with.0.open' => ['open' => 2.6],
            'flight.with.0.from' => ['from' => 31],
            'flight.with.0.line' => ['line' => 'not a line!'],
            'flight.with.0.rings' => ['rings' => 'cx'],
            'flight.with.0.partId' => ['partId' => $alto],
            'flight.with.0' => ['land' => 5],
        ] as $field => $wrong) {
            $share([self::beside($tenor, $wrong)])->assertUnprocessable()->assertJsonValidationErrors($field);
        }

        $share([self::beside($tenor), self::beside($tenor)])->assertUnprocessable()->assertJsonValidationErrors('flight.with.0.partId');
        $share(array_map(static fn (): array => self::beside((string) Str::uuid()), range(0, Flight::MOST_WITH)))->assertUnprocessable()->assertJsonValidationErrors('flight.with');
        // Each short enough, and too much together.
        $long = str_repeat('A', Flight::MOST_LINE - Flight::MOST_LINE % 4);
        $share([self::beside($tenor, ['line' => $long]), self::beside($free, ['line' => $long])])->assertUnprocessable()->assertJsonValidationErrors('flight.with');

        $mismatch = static fn (TestResponse $refused, string $code): TestResponse => $refused->assertConflict()->assertJsonPath('code', $code);
        $mismatch($share([self::beside($tenor, ['rings' => str_repeat('c', 500)])]), 'flight_mismatch');
        $mismatch($share([self::beside($tenor, ['line' => self::line(33 * Flight::PER_SECOND)])]), 'flight_mismatch');
        $mismatch($share([self::beside($tenor, ['part' => 'bass'])]), 'flight_mismatch');
        $mismatch($share([self::beside($free, ['part' => null])]), 'flight_mismatch'); // rings, with no part to have them
        $mismatch($share([self::beside((string) Str::uuid())]), 'part_missing');

        // Someone else's voice on the singer's song is theirs to share, not hers.
        $takes[1]->forceFill(['recorded_by' => User::factory()->create()->id])->save();
        $mismatch($share([self::beside($tenor)]), 'flight_mismatch');
        $takes[1]->forceFill(['recorded_by' => null, 'binned_at' => now()])->save();
        $mismatch($share([self::beside($tenor)]), 'no_takes');

        $this->assertSame(0, Harmony::query()->count());
    }

    public function test_a_page_follows_its_sharers_switch_not_the_visitors(): void
    {
        $sharer = $this->flyer();
        [$project] = $this->recordedProject();
        $harmony = $this->shareHarmony($project, with: ['flight' => self::flight()]);

        // Anyone with the link sees it fly while only staff may make one.
        $this->actingAs(User::factory()->create());
        $this->assertNotNull($this->onThePage($harmony));

        // Turned off for the sharer: the harmony's page as it always was, and nothing lost when it comes back.
        FlagUser::query()->where('user_id', $sharer->id)->delete();
        $this->assertNull($this->onThePage($harmony));
        $this->get('/h/'.$harmony->public_id)->assertOk();

        Flag::query()->updateOrCreate(['name' => Flight::FLAG], ['value' => 'on']);
        $this->assertNotNull($this->onThePage($harmony));
    }

    public function test_the_page_leads_into_the_game_only_once_its_open_to_everyone(): void
    {
        $user = $this->flyer();
        [$project] = $this->recordedProject();
        $harmony = $this->shareHarmony($project, with: ['flight' => self::flight()]);
        $page = function () use ($harmony): TestResponse {
            $this->app->forgetInstance(Flags::class);
            $this->app->forgetInstance(Flight::class);
            $this->app->forgetInstance(HarmonyFacts::class);

            return $this->get('/h/'.$harmony->public_id)->assertOk();
        };
        $shut = fn (): TestResponse => $page()->assertDontSee('data-sing', false)->assertDontSee('data-fly>', false)->assertDontSee('/fly-the-song', false)->assertSee('data-learn', false);
        $shut();

        // Sharing and the game are two switches: either alone, in either order, leads nobody to a page they'd be sent Home from.
        foreach ([Flight::FLAG, FlySong::FLAG] as $alone) {
            Flag::query()->updateOrCreate(['name' => $alone], ['value' => 'on']);
            $shut();
            Flag::query()->where('name', $alone)->delete();
        }

        foreach ([Flight::FLAG, FlySong::FLAG] as $both) {
            Flag::query()->updateOrCreate(['name' => $both], ['value' => 'on']);
        }
        // Each says where it came from, as the page's other ways into the app do: counted as a shared song's, never by its id.
        $page()->assertSee('/fly-the-song?with='.$harmony->public_id.'&amp;song=amazing-grace&amp;ref=h-'.$harmony->public_id, false)->assertSee('/fly-the-song?song=', false)
            ->assertSee(__('sharing.page.flight.sing', ['name' => $user->name]))->assertDontSee('data-learn', false);

        // Whoever isn't named on pages isn't named on the button.
        $user->forceFill(['hide_profile' => true])->save();
        $page()->assertSee(__('sharing.page.flight.sing_this'))->assertDontSee(__('sharing.page.flight.sing', ['name' => $user->name]));
    }

    /**
     * Singing along is Plus on the side of whoever shared it (Hillel, 2026-12-23: "you can share a track but if you want to sing with a friend that
     * also would require plus"), by the server and as the link is opened; the friend is a guest throughout, and the page plays whatever the plan.
     */
    public function test_singing_with_a_flight_needs_its_singers_plus_while_teaming_up_does(): void
    {
        $user = $this->flyer();
        [$project] = $this->recordedProject();
        $harmony = $this->shareHarmony($project, with: ['flight' => self::flight()]);

        foreach ([Flight::FLAG, FlySong::FLAG] as $open) {
            Flag::query()->updateOrCreate(['name' => $open], ['value' => 'on']);
        }

        $visit = function (string $path) use ($harmony): TestResponse {
            // A visit each: the switches and the plan are read once a request.
            foreach ([Flags::class, Flight::class, HarmonyFacts::class, Plans::class] as $read) {
                $this->app->forgetInstance($read);
            }
            $this->app['auth']->forgetGuards();

            return $this->get(sprintf($path, $harmony->public_id));
        };
        $with = '/fly-the-song?with='.$harmony->public_id;
        $sings = function (string $when) use ($visit, $with): void {
            $given = $visit('/api/harmonies/%s/flight');
            $this->assertSame(200, $given->status(), $when);
            $this->assertMatchesContract($given, 'harmonies.flight', 200);
            $visit('/h/%s')->assertOk()->assertSee($with, false)->assertSee('data-fly>', false);
        };
        $watches = function (?string $name) use ($visit): void {
            $refused = $visit('/api/harmonies/%s/flight');
            $this->assertMatchesContract($refused, 'harmonies.flight', 403);
            $refused->assertExactJson(['message' => $refused->json('message'), 'code' => 'shared_paused', 'flight' => ['name' => $name, 'song' => 'amazing-grace', 'part' => 'alto']]);
            // It still flies and plays, and the way on is to fly it themselves, with nothing said of what isn't there.
            $visit('/h/%s')->assertOk()->assertSee('data-flown', false)->assertSee('data-play', false)->assertSee('data-fly>', false)
                ->assertDontSee('data-sing', false)->assertDontSee('?with=', false)->assertDontSee('data-learn', false)->assertDontSee('Plus');
        };

        $sings('plus_teams off: free, as before');

        app(Flags::class)->set('plus_teams', 'on', null, 'test');
        $watches($user->name);

        $user->forceFill(['store_plus_until' => now()->addDays(10)])->save();
        $sings('with Plus, by the same link');

        // Ended: the link plays on, and singing along waits for it to come back.
        $this->travel(11)->days();
        $watches($user->name);
        $user->forceFill(['hide_profile' => true])->save();
        $watches(null);
        $user->forceFill(['store_plus_until' => now()->addDays(10)])->save();
        $sings('Plus again');
    }

    /**
     * @return array<string, array{array<string, mixed>, string}>
     */
    public static function malformed(): array
    {
        return [
            'a version no page plays' => [['v' => 5], 'flight.v'],
            'a land past the last book of chances' => [['land' => 281_474_976_710_656], 'flight.land'],
            'half an octave' => [['octave' => 6], 'flight.octave'],
            'rings wider than the game has' => [['open' => 2.6], 'flight.open'],
            'or closer' => [['open' => 1], 'flight.open'],
            'a key too far' => [['shift' => 25], 'flight.shift'],
            'no part' => [['part' => null], 'flight.part'],
            'a start far from the song' => [['from' => -31], 'flight.from'],
            'not base64' => [['line' => 'not a line!'], 'flight.line'],
            'an empty line' => [['line' => ''], 'flight.line'],
            'half a reading' => [['line' => base64_encode('abc')], 'flight.line'],
            'lower than any voice' => [['line' => self::line(10, Flight::LOWEST - 1)], 'flight.line'],
            'higher than any voice' => [['line' => self::line(10, Flight::HIGHEST + 1)], 'flight.line'],
            'a letter that is no ring' => [['rings' => 'cx'], 'flight.rings'],
            'a line past ten and a half minutes' => [['line' => str_repeat('A', Flight::MOST_LINE + 4)], 'flight.line'],
            'more rings than any song' => [['rings' => str_repeat('c', Flight::MOST_RINGS + 1)], 'flight.rings'],
            'more forks than any song' => [['fork' => 'tenor', 'forks' => str_repeat('c', Flight::MOST_RINGS + 1)], 'flight.forks'],
            'no rings' => [['rings' => ''], 'flight.rings'],
            'a field nobody asked for' => [['picture' => 'https://example.com/a.jpg'], 'flight'],
        ];
    }

    /**
     * @param  array<string, mixed>  $with
     */
    #[DataProvider('malformed')]
    public function test_a_malformed_flight_is_refused(array $with, string $field): void
    {
        $this->flyer();
        [$project] = $this->recordedProject();

        $this->startHarmony($project, Wav::stereo(2.0), ['flight' => self::flight($with)])->assertUnprocessable()->assertJsonValidationErrors($field);

        $this->assertSame(0, Harmony::query()->count());
    }

    /**
     * @return array<string, array{array<string, mixed>}>
     */
    public static function misfits(): array
    {
        return [
            'a part the song hasnt got' => [['part' => 'kazoo']],
            'a fork to a part it hasnt got' => [['fork' => 'kazoo', 'forks' => 'c']],
            'a fork to itself' => [['fork' => 'alto', 'forks' => 'c']],
            'forks with no part to fork to' => [['forks' => 'c']],
            'more forks than rings' => [['fork' => 'tenor', 'forks' => 'ccc']],
            'more rings than notes' => [['rings' => str_repeat('c', 500)]],
            // The mix is 2 seconds, and a line may run 30 past it.
            'a line longer than the mix' => [['line' => self::line(33 * Flight::PER_SECOND)]],
        ];
    }

    /**
     * @param  array<string, mixed>  $with
     */
    #[DataProvider('misfits')]
    public function test_a_flight_that_couldnt_be_of_this_song_is_a_mismatch(array $with): void
    {
        $this->flyer();
        [$project] = $this->recordedProject();

        $refused = $this->startHarmony($project, Wav::stereo(2.0), ['flight' => self::flight($with)]);

        $this->assertMatchesContract($refused, 'harmonies.create', 409);
        $refused->assertJsonPath('code', 'flight_mismatch');
        $this->assertSame(0, Harmony::query()->count());
    }

    public function test_the_flight_goes_with_the_share_the_account_and_a_take_down(): void
    {
        Mail::fake();
        $owner = $this->flyer();
        [$project] = $this->recordedProject();
        $kept = static fn (Harmony $harmony): mixed => DB::table('harmonies')->where('id', $harmony->id)->value('flight');

        // Deleted by its singer: the row stays for a while, the voice in it doesn't.
        $deleted = $this->shareHarmony($project, with: ['flight' => self::flight()]);
        $this->assertNotNull($kept($deleted));
        $this->deleteJson('/api/harmonies/'.$deleted->public_id)->assertSuccessful();
        $this->assertNull($kept($deleted));
        $this->assertNothingOfTheFlight('/h/'.$deleted->public_id);

        // Taken down for good by us.
        $removed = $this->shareHarmony($project, with: ['flight' => self::flight()]);
        app(ModerateHarmony::class)->remove($removed, User::factory()->create(), Harmony::HIDDEN_DMCA, 'A test.', '203.0.113.1');
        $this->assertNull($kept($removed));
        $this->assertNothingOfTheFlight('/h/'.$removed->public_id, 410);

        // The account gone: nothing of it at all.
        $last = $this->shareHarmony($project, with: ['flight' => self::flight()]);
        app(DeleteAccount::class)->handle($owner->fresh() ?? $owner, '203.0.113.1');
        $this->assertSame(0, Harmony::query()->whereKey([$deleted->id, $removed->id, $last->id])->count());
    }

    public function test_a_private_or_hidden_flight_has_no_page(): void
    {
        $this->flyer();
        [$project] = $this->recordedProject();
        $harmony = $this->shareHarmony($project, with: ['flight' => self::flight()]);
        $page = '/h/'.$harmony->public_id;
        $this->get($page)->assertOk()->assertSee(self::line(120), false);

        $this->patchJson('/api/harmonies/'.$harmony->public_id, ['visibility' => 'private'])->assertOk();
        $this->assertNothingOfTheFlight($page);
        $this->patchJson('/api/harmonies/'.$harmony->public_id, ['visibility' => 'unlisted'])->assertOk();
        $this->get($page)->assertOk();

        $harmony->refresh()->forceFill(['hidden_at' => now(), 'hidden_reason' => Harmony::HIDDEN_REPORTS])->save();
        $this->assertNothingOfTheFlight($page);
    }

    /** Gone or hidden, its address says so, with no pitch, no song and no script of the flight's. */
    private function assertNothingOfTheFlight(string $page, int $status = 404): void
    {
        $shown = $this->get($page)->assertStatus($status);

        foreach ([self::line(120), 'data-flight', 'data-flown', 'importmap', 'flight-page.js'] as $piece) {
            $shown->assertDontSee($piece, false);
        }
        $this->assertStringNotContainsString('jsdelivr.net/npm/three', (string) preg_replace('/connect-src[^;]*/', '', (string) $shown->headers->get('Content-Security-Policy')));
    }

    public function test_a_friend_is_given_the_flight_to_sing_with_and_nothing_more(): void
    {
        $user = $this->flyer();
        [$project] = $this->recordedProject();
        $harmony = $this->shareHarmony($project, with: ['flight' => self::flight()]);
        $this->app['auth']->forgetGuards();
        $path = '/api/harmonies/'.$harmony->public_id.'/flight';
        $again = function () use ($path): TestResponse {
            // Another visit: the switches are read once a request.
            $this->app->forgetInstance(Flags::class);
            $this->app->forgetInstance(Flight::class);
            $this->app->forgetInstance(HarmonyFacts::class);

            return $this->getJson($path);
        };

        $given = $again();
        $this->assertMatchesContract($given, 'harmonies.flight', 200);
        $given->assertJsonPath('data.flights.0.part', 'alto')->assertJsonPath('data.flights.0.line', self::flight()['line'])
            ->assertJsonPath('data.flights.0.name', $user->name)->assertJsonPath('data.shift', 3)->assertJsonPath('data.addsOpen', false)
            ->assertJsonPath('data.audio.url', Storage::disk('media')->url((string) $harmony->fresh()?->media_audio_key))
            ->assertJsonMissingPath('data.email')->assertJsonMissingPath('data.song.licence');

        // A hidden profile is never named.
        $user->forceFill(['hide_profile' => true])->save();
        $again()->assertOk()->assertJsonPath('data.flights.0.name', null);

        // As its page: gone without the sharer's switch, and once it's private.
        FlagUser::query()->where('flag', Flight::FLAG)->delete();
        $this->assertMatchesContract($again(), 'harmonies.flight', 404);
        FlagUser::query()->forceCreate(['flag' => Flight::FLAG, 'user_id' => $user->id]);
        $again()->assertOk();
        $harmony->forceFill(['visibility' => 'private'])->save();
        $again()->assertNotFound();
    }

    public function test_a_share_with_no_flight_has_none_to_sing_with(): void
    {
        $this->getJson('/api/harmonies/'.$this->plainHarmony()->public_id.'/flight')->assertNotFound()->assertJsonPath('code', 'not_found');
        $this->getJson('/api/harmonies/nosuchshare1/flight')->assertNotFound();
    }

    public function test_an_error_never_holds_the_line(): void
    {
        $harmony = Harmony::factory()->create(['project_id' => null, 'flight' => self::flight()]);

        try {
            $harmony->forceFill(['user_id' => 0, 'flight' => self::flight(['rings' => 'cc'])])->save();
            $this->fail('Nobody owns it, so it could not be saved.');
        } catch (QueryException $e) {
            // JSON keeps a slash as \/, so a stretch without one is looked for.
            $this->assertStringNotContainsString(substr(self::line(120), 0, 8), $e->getMessage());
            $this->assertStringContainsString('update', $e->getMessage());
        }
    }

    public function test_the_pages_flight_cant_leave_its_script_block(): void
    {
        $sharer = $this->flyer();
        $version = TemplateVersion::query()->whereHas('template', static fn ($query) => $query->where('slug', 'amazing-grace'))->firstOrFail();
        // A part's name can't be this (it must be the song's), so it's put there by hand.
        $harmony = Harmony::factory()->create(['project_id' => null, 'user_id' => $sharer->id, 'template_version_id' => $version->id, 'flight' => self::flight(['part' => '</script><script>alert(1)</script>'])]);
        Storage::disk('private')->put((string) $harmony->audio_key, 'aac');
        Storage::disk('private')->put((string) $harmony->card_key, 'jpg');
        app(HarmonyFiles::class)->sync($harmony);

        $page = $this->get('/h/'.$harmony->public_id)->assertOk();

        $page->assertSee('data-flight', false)->assertDontSee('<script>alert(1)', false);
    }

    public function test_a_flight_needs_a_song_of_ours(): void
    {
        $this->flyer();
        [$project, $part] = [(string) Str::uuid(), (string) Str::uuid()];
        $this->saveProject($project, with: ['template' => null])->assertOk();
        $this->savePart($part, $project, with: ['templatePartKey' => null])->assertOk();
        $this->savePart($part, $project, 1, ['templatePartKey' => null, 'currentTakeId' => $this->recordTake($part, seconds: 2.0)->uuid])->assertOk();

        $this->startHarmony($project, Wav::stereo(2.0), ['flight' => self::flight()])->assertConflict()->assertJsonPath('code', 'flight_mismatch');
    }

    public function test_update_that_link_gives_the_page_the_new_flight_or_none(): void
    {
        $this->flyer();
        [$project] = $this->recordedProject();
        $harmony = $this->shareHarmony($project, with: ['flight' => self::flight()]);

        $send = function (array $with) use ($project, $harmony): void {
            $wav = Wav::stereo(1.5, hz: 330);
            $this->startHarmony($project, $wav, ['replaces' => $harmony->public_id, ...$with])->assertCreated();
            $pending = Harmony::query()->where('replaces_id', $harmony->id)->sole();
            Storage::disk('private')->put($pending->upload_key, $wav);
            $this->postJson('/api/harmonies/'.$harmony->public_id.'/complete')->assertOk();
            $harmony->refresh();
        };

        // The voice and the plane are one flight: a new mix never plays under the old line.
        $harmony->forceFill(['sung_by' => 'Captain Kite'])->save();
        $send(['flight' => self::flight(['rings' => 'cc']), 'sungBy' => null]);
        $this->assertSame('cc', $harmony->flight['rings'] ?? null);
        $this->assertNull($harmony->nickname(), 'their own name again');
        // An app that doesn't ask for the name leaves the link's.
        $harmony->forceFill(['sung_by' => 'Captain Kite'])->save();
        $send([]);
        $this->assertNull($harmony->flight);
        $this->assertSame('Captain Kite', $harmony->nickname());
    }

    /** @return array<string, mixed> the words a shared flight's page, card and preview are made of */
    private function shownOn(Harmony $harmony): array
    {
        $this->app->forgetInstance(Flags::class);
        $this->app->forgetInstance(Flight::class);
        $facts = app(HarmonyFacts::class);
        $fresh = Harmony::query()->findOrFail($harmony->id);

        return ['sharer' => $facts->sharerName($fresh), 'line' => $facts->singersLine($fresh), 'preview' => $facts->description($fresh), 'alt' => $facts->imageAlt($fresh), 'avatar' => $facts->singers($fresh)[0]['avatarUrl']];
    }

    public function test_the_name_on_a_shared_flight_is_that_shares_alone(): void
    {
        $user = $this->flyer();
        $user->forceFill(['name' => 'Ada Lovelace', 'avatar_key' => 'avatars/ada.jpg'])->save();
        [$project] = $this->recordedProject();
        $harmony = $this->shareHarmony($project, with: ['flight' => self::flight(), 'sungBy' => '  Captain Kite ']);
        $other = $this->shareHarmony($project, with: ['flight' => self::flight()]);

        $shown = $this->getJson('/api/harmonies/'.$harmony->public_id);
        $this->assertMatchesContract($shown, 'harmonies.show', 200);
        $shown->assertJsonPath('data.sungBy', 'Captain Kite');

        // Its page, its preview and what a friend sings with say it, and none of them the account's name or picture.
        foreach (['/h/', '/embed/h/', '/api/harmonies/'] as $at) {
            $page = (string) $this->get($at.$harmony->public_id.($at === '/api/harmonies/' ? '/flight' : ''))->assertOk()->getContent();
            $this->assertStringContainsString('Captain Kite', $page, $at);
            $this->assertStringNotContainsString('Lovelace', $page, $at);
        }

        $words = $this->shownOn($harmony);
        $this->assertNull($words['avatar']);
        $this->assertStringNotContainsString('Lovelace', (string) json_encode($words));
        $this->assertStringContainsString('Captain Kite', $words['line']);
        $this->assertStringContainsString('Captain Kite', $words['alt']);

        // The account, and a share made without it (an older app's), are as they were.
        $this->assertSame('Ada Lovelace', $user->refresh()->name);
        $this->getJson('/api/harmonies/'.$other->public_id)->assertJsonPath('data.sungBy', null);
        $this->assertSame('Ada Lovelace', $this->shownOn($other)['sharer']);
        $this->assertNotNull($this->shownOn($other)['avatar']);
    }

    public function test_their_own_name_or_none_is_the_accounts_and_follows_it(): void
    {
        $user = $this->flyer();
        $user->forceFill(['name' => 'Ada Lovelace'])->save();
        [$project] = $this->recordedProject();

        $harmony = $this->shareHarmony($project, with: ['flight' => self::flight(), 'sungBy' => 'Ada Lovelace']);
        $this->assertNull($harmony->nickname());

        foreach (['Ada Lovelace', '', null, '   '] as $typed) {
            $harmony->forceFill(['sung_by' => 'Captain Kite'])->save();
            $this->patchJson('/api/harmonies/'.$harmony->public_id, ['sungBy' => $typed])->assertOk()->assertJsonPath('data.sungBy', null);
            $this->assertSame('Ada Lovelace', $this->shownOn($harmony)['sharer']);
        }

        // The field starts as their own name, so leaving it there never undoes Hide profile; a nickname they typed is shown.
        $user->forceFill(['name' => 'Ada King', 'hide_profile' => true])->save();
        $this->assertNull($this->shownOn($harmony)['sharer']);
        $this->assertStringContainsString(__('sharing.anonymous'), $this->shownOn($harmony)['line']);
        $this->patchJson('/api/harmonies/'.$harmony->public_id, ['sungBy' => 'Captain Kite'])->assertOk();
        $this->assertSame('Captain Kite', $this->shownOn($harmony)['sharer']);
        $user->forceFill(['hide_profile' => false])->save();
        $this->patchJson('/api/harmonies/'.$harmony->public_id, ['sungBy' => null])->assertOk()->assertJsonPath('data.sungBy', null);
        $this->assertSame('Ada King', $this->shownOn($harmony)['sharer']);
    }

    public function test_a_new_name_draws_the_card_again_and_the_same_one_doesnt(): void
    {
        $this->flyer();
        [$project] = $this->recordedProject();
        $harmony = $this->shareHarmony($project, with: ['flight' => self::flight()]);
        $card = $harmony->card_key;

        $changed = $this->patchJson('/api/harmonies/'.$harmony->public_id, ['sungBy' => 'Captain Kite']);
        $this->assertMatchesContract($changed, 'harmonies.update', 200);
        $changed->assertJsonPath('data.sungBy', 'Captain Kite');
        $this->assertNotSame($card, $drawn = $harmony->refresh()->card_key);

        $this->patchJson('/api/harmonies/'.$harmony->public_id, ['sungBy' => 'Captain Kite', 'visibility' => 'unlisted'])->assertOk();
        $this->assertSame($drawn, $harmony->refresh()->card_key);
    }

    /** @return array<string, array{0: mixed}> */
    public static function noNames(): array
    {
        return ['a link' => ['see www.example.com'], 'two lines' => ["Captain\nKite"], 'too long' => [str_repeat('a', 81)], 'not words' => [['Captain']]];
    }

    #[DataProvider('noNames')]
    public function test_a_shared_flights_name_has_an_account_names_rules(mixed $name): void
    {
        $this->flyer();
        [$project] = $this->recordedProject();
        $harmony = $this->shareHarmony($project, with: ['flight' => self::flight()]);

        $this->startHarmony($project, Wav::stereo(1.0), ['flight' => self::flight(), 'sungBy' => $name])->assertUnprocessable()->assertJsonValidationErrors('sungBy');
        $this->patchJson('/api/harmonies/'.$harmony->public_id, ['sungBy' => $name])->assertUnprocessable()->assertJsonValidationErrors('sungBy');
    }

    public function test_a_name_the_word_lists_match_is_a_singer_and_never_the_account(): void
    {
        $user = $this->flyer();
        $user->forceFill(['name' => 'Ada Lovelace'])->save();
        [$project] = $this->recordedProject();
        $harmony = $this->shareHarmony($project, with: ['flight' => self::flight(), 'sungBy' => 'Free money']);

        $words = $this->shownOn($harmony);
        $this->assertNull($words['sharer']);
        $this->assertStringContainsString(__('sharing.a_singer'), $words['line']);
        $this->assertStringNotContainsString('Lovelace', (string) json_encode($words));
    }

    public function test_the_export_holds_the_flight(): void
    {
        Mail::fake();
        $owner = $this->flyer();
        [$project] = $this->recordedProject();
        $this->shareHarmony($project, with: ['flight' => self::flight()]);

        $this->postJson('/api/account/export')->assertStatus(202);
        (new BuildExport((int) DataExport::query()->where('user_id', $owner->id)->value('id')))->handle();

        $path = (string) tempnam(sys_get_temp_dir(), 'export');
        file_put_contents($path, (string) Storage::disk('private')->get((string) DataExport::query()->value('file_key')));
        $zip = new ZipArchive;
        $zip->open($path);
        $shared = json_decode((string) $zip->getFromName('shared-harmonies.json'), true);
        $zip->close();
        @unlink($path);

        $this->assertEquals(self::flight(), $shared[0]['flight'] ?? null);
    }

    public function test_a_flight_kept_with_an_older_song_plays_that_songs_version(): void
    {
        $this->flyer();
        $version = TemplateVersion::query()->whereHas('template', static fn ($query) => $query->where('slug', 'amazing-grace'))->firstOrFail();
        $sharer = User::factory()->create();
        FlagUser::query()->forceCreate(['flag' => Flight::FLAG, 'user_id' => $sharer->id]);
        $old = $version->replicate()->forceFill(['version' => 1000]);
        $old->save();

        $harmony = Harmony::factory()->create(['project_id' => null, 'user_id' => $sharer->id, 'template_version_id' => $old->id, 'flight' => self::flight()]);

        $this->assertSame(1000, $this->onThePage($harmony)['template']['version'] ?? null);
    }
}
