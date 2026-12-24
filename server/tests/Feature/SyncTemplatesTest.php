<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Actions\Templates\SyncOfficialTemplates;
use App\Enums\TemplateAccess;
use App\Models\Template;
use App\Models\TemplateVersion;
use App\Support\Ops\Readiness;
use App\Support\Ops\SyncProblems;
use App\Support\Templates\Catalogue;
use App\Support\Templates\TemplateRules;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use LogicException;
use Tests\TestCase;

final class SyncTemplatesTest extends TestCase
{
    use RefreshDatabase;

    private string $folder;

    protected function setUp(): void
    {
        parent::setUp();

        $this->folder = storage_path('framework/testing/templates-'.uniqid());
        File::ensureDirectoryExists($this->folder);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->folder);

        parent::tearDown();
    }

    public function test_every_official_template_is_loaded_with_its_access(): void
    {
        $this->artisan('app:templates:sync')->assertSuccessful();

        $files = array_filter([...glob(dirname(base_path()).'/web/templates/*.json') ?: [], ...glob(database_path('templates/*.json')) ?: []], static fn (string $f): bool => basename($f) !== 'index.json');
        // A song may be in both folders while it moves from the app's files to the server's, and a staged next version
        // (<id>.next.json) is one more version of a song, not another song.
        $versions = count(array_unique(array_map('basename', $files)));
        $count = count(array_unique(array_map(static fn (string $f): string => (string) preg_replace('/\.next\.json$/', '.json', basename($f)), $files)));
        $this->assertSame($count, Template::query()->count());
        $this->assertSame(TemplateAccess::Free, Template::query()->where('slug', 'amazing-grace')->firstOrFail()->access);
        $this->assertSame(TemplateAccess::Plus, Template::query()->where('slug', 'silent-night')->firstOrFail()->access);
        $this->assertNotNull(Template::query()->where('slug', 'amazing-grace')->firstOrFail()->currentVersion);

        // Again: nothing changes.
        $this->artisan('app:templates:sync')->expectsOutput(count($files).' unchanged.')->assertSuccessful();
        $this->assertSame($versions, TemplateVersion::query()->count());
    }

    public function test_every_song_a_guest_sings_whole_ships_with_the_app_and_opens_for_a_guest(): void
    {
        $free = (array) config('templates.free');
        $web = dirname(base_path()).'/web';
        $this->artisan('app:templates:sync')->assertSuccessful();

        // The same songs in the app's files, in its own list and in what it keeps for offline.
        $this->assertEqualsCanonicalizing($free, json_decode((string) file_get_contents($web.'/templates/index.json'), true)['templates'] ?? null);
        preg_match('/export const FREE_SONGS = \[([^\]]+)\]/', (string) file_get_contents($web.'/js/templates.js'), $list);
        preg_match_all("/'([a-z0-9-]+)'/", $list[1] ?? '', $named);
        $this->assertSame($free, $named[1]);
        $kept = (string) file_get_contents($web.'/sw.js');

        $catalogue = array_column((array) $this->getJson('/api/templates')->assertOk()->json('data'), 'access', 'id');
        foreach ($free as $slug) {
            $this->assertStringContainsString("'/templates/{$slug}.json',", $kept);
            $this->assertSame('free', $catalogue[$slug] ?? null, $slug);
            $this->getJson('/api/templates/'.$slug)->assertOk()->assertJsonPath('data.grant', 'free')->assertJsonPath('data.template.id', $slug);
        }
        $this->assertCount(count($free), array_filter($catalogue, static fn (string $access): bool => $access === 'free'));
    }

    public function test_a_published_version_is_never_overwritten(): void
    {
        config(['templates.folders' => [$this->folder]]);
        $template = [...(array) json_decode((string) file_get_contents(dirname(base_path()).'/web/templates/amazing-grace.json'), true), 'reviewed' => false];
        File::put($this->folder.'/amazing-grace.json', (string) json_encode($template));
        $this->artisan('app:templates:sync')->assertSuccessful();

        $template['parts'][0]['guide']['notes'][0]['pitch'] = 63;
        File::put($this->folder.'/amazing-grace.json', (string) json_encode($template));
        $this->artisan('app:templates:sync')->assertFailed();
        $this->assertSame(62, TemplateVersion::query()->firstOrFail()->data['parts'][0]['guide']['notes'][0]['pitch']);

        $template['version']++;
        File::put($this->folder.'/amazing-grace.json', (string) json_encode($template));
        $this->artisan('app:templates:sync')->assertSuccessful();
        $this->assertSame($template['version'], Template::query()->firstOrFail()->currentVersion?->version);

        $this->expectException(LogicException::class);
        TemplateVersion::query()->firstOrFail()->forceFill(['reviewed' => true])->save();
    }

    public function test_a_catalogue_published_by_the_first_deploy_syncs_and_still_guards_its_music(): void
    {
        $this->artisan('app:templates:sync')->assertSuccessful();

        // The first deploy (ac0789d) stored a hash of the whole file.
        foreach (TemplateVersion::query()->get() as $version) {
            TemplateVersion::query()->whereKey($version->id)->update(['sha256' => hash('sha256', (string) json_encode($version->data))]);
        }

        $this->artisan('app:templates:sync')->assertSuccessful();
        foreach (TemplateVersion::query()->get() as $version) {
            $this->assertSame(SyncOfficialTemplates::musicHash((array) $version->data), $version->sha256);
        }

        config(['templates.folders' => [$this->folder]]);
        $template = (array) json_decode((string) file_get_contents(dirname(base_path()).'/web/templates/amazing-grace.json'), true);
        TemplateVersion::query()->whereHas('template', static fn ($q) => $q->where('slug', 'amazing-grace'))->update(['sha256' => hash('sha256', (string) json_encode($template))]);
        $template['parts'][0]['guide']['notes'][0]['pitch']++;
        File::put($this->folder.'/amazing-grace.json', (string) json_encode($template));
        $this->artisan('app:templates:sync')->assertFailed();
    }

    public function test_the_words_around_the_music_and_the_reviewed_mark_can_change_in_place(): void
    {
        config(['templates.folders' => [$this->folder]]);
        $template = (array) json_decode((string) file_get_contents(dirname(base_path()).'/web/templates/amazing-grace.json'), true);
        File::put($this->folder.'/amazing-grace.json', (string) json_encode($template));
        $this->artisan('app:templates:sync')->assertSuccessful();

        $template['description'] = 'A fixed typo.';
        $template['reviewed'] = true;
        File::put($this->folder.'/amazing-grace.json', (string) json_encode($template));
        $this->artisan('app:templates:sync')->assertSuccessful();

        $version = TemplateVersion::query()->firstOrFail();
        $this->assertTrue($version->reviewed);
        $this->assertSame('A fixed typo.', $version->data['description']);
    }

    public function test_a_hidden_song_opens_on_its_monday_when_only_its_reviewed_mark_flips(): void
    {
        // The arranger's opening: the same version, nothing changed but reviewed (It Is Well, 16 Nov).
        config(['templates.folders' => [$this->folder]]);
        $song = [...(array) json_decode((string) file_get_contents(database_path('templates/silent-night.json')), true), 'reviewed' => false];
        File::put($this->folder.'/silent-night.json', (string) json_encode($song));
        $this->artisan('app:templates:sync')->expectsOutput('0 unchanged.')->assertSuccessful();

        $hidden = Template::query()->where('slug', 'silent-night')->with('currentVersion')->firstOrFail();
        $this->assertFalse($hidden->currentVersion?->reviewed);
        $this->assertFalse(Catalogue::isOpen($hidden));
        $this->assertNull($hidden->opened_at);
        $this->get('/songs/silent-night')->assertNotFound();

        File::put($this->folder.'/silent-night.json', (string) json_encode([...$song, 'reviewed' => true]));
        $this->artisan('app:templates:sync')
            ->expectsOutput("Opened silent-night@{$song['version']}: reviewed now, no longer hidden")
            ->expectsOutput('0 unchanged.')
            ->assertSuccessful();

        $open = Template::query()->where('slug', 'silent-night')->with('currentVersion')->firstOrFail();
        $this->assertSame(1, TemplateVersion::query()->count());
        $this->assertSame($hidden->current_version_id, $open->current_version_id);
        $this->assertTrue($open->currentVersion?->reviewed);
        $this->assertTrue($open->currentVersion->data['reviewed']);
        $this->assertTrue(Catalogue::isOpen($open));
        // The day it opened, for Home's "New and in season", kept from then on.
        $this->assertSame(now()->toDateString(), $open->opened_at?->toDateString());
        $this->assertSame($open->opened_at->utc()->toIso8601ZuluString(), collect((array) $this->getJson('/api/templates')->json('data'))->firstWhere('id', 'silent-night')['openedAt'] ?? null);
        $this->travel(3)->days();
        $this->get('/songs/silent-night')->assertOk();

        // Once open, a sync leaves it so, its opening day too.
        $this->artisan('app:templates:sync')->expectsOutput('1 unchanged.')->assertSuccessful();
        $this->assertTrue(TemplateVersion::query()->firstOrFail()->reviewed);
        $this->assertSame($open->opened_at->toDateString(), Template::query()->where('slug', 'silent-night')->firstOrFail()->opened_at?->toDateString());
    }

    public function test_the_current_version_is_the_newest_reviewed_one(): void
    {
        config(['templates.folders' => [$this->folder]]);
        $template = (array) json_decode((string) file_get_contents(dirname(base_path()).'/web/templates/amazing-grace.json'), true);
        $template['reviewed'] = true;
        File::put($this->folder.'/a.json', (string) json_encode($template));
        $draft = [...$template, 'version' => $template['version'] + 1, 'reviewed' => false, 'tempo' => 90];
        File::put($this->folder.'/b.json', (string) json_encode($draft));

        $this->artisan('app:templates:sync')->assertSuccessful();

        $this->assertSame($template['version'], Template::query()->firstOrFail()->currentVersion?->version);
    }

    public function test_an_open_song_must_name_its_makers_and_its_first_printing_or_making(): void
    {
        // Geo-rights step 2 (docs/geo-rights-plan.md): an open song's rights are worked out from these by country.
        config(['templates.folders' => [$this->folder]]);
        $song = [...(array) json_decode((string) file_get_contents(dirname(base_path()).'/web/templates/amazing-grace.json'), true), 'reviewed' => true];
        $bare = $song;
        unset($bare['makers'], $bare['firstPublished'], $bare['made']);

        File::put($this->folder.'/amazing-grace.json', (string) json_encode($bare));
        $report = app(SyncOfficialTemplates::class)->handle();
        $this->assertStringContainsString('an open song needs makers and firstPublished (or made)', implode("\n", $report['problems']));
        $this->assertSame(0, Template::query()->count());

        // A draft (not reviewed yet) may wait for them.
        File::put($this->folder.'/amazing-grace.json', (string) json_encode([...$bare, 'reviewed' => false]));
        $this->assertSame([], app(SyncOfficialTemplates::class)->handle()['problems']);

        // Never printed: the year it was written stands in (a manuscript; traditional, so no makers).
        File::put($this->folder.'/amazing-grace.json', (string) json_encode([...$bare, 'version' => $song['version'] + 1, 'makers' => [], 'made' => 1847]));
        $this->assertSame([], app(SyncOfficialTemplates::class)->handle()['problems']);

        File::put($this->folder.'/amazing-grace.json', (string) json_encode([...$song, 'version' => $song['version'] + 2]));
        $this->assertSame([], app(SyncOfficialTemplates::class)->handle()['problems']);
    }

    public function test_a_broken_template_is_refused_with_its_problems(): void
    {
        config(['templates.folders' => [$this->folder]]);
        File::put($this->folder.'/broken.json', (string) json_encode(['id' => 'broken', 'version' => 1, 'tempo' => 900]));

        $this->artisan('app:templates:sync')->assertFailed();
        $this->assertSame(0, Template::query()->count());
    }

    public function test_a_song_whose_file_is_gone_leaves_the_library_but_its_projects_keep_it(): void
    {
        $folder = dirname(base_path()).'/web/templates';
        foreach (['amazing-grace', 'happy-birthday', 'are-you-sleeping', 'michael-row'] as $id) {
            File::copy($folder.'/'.$id.'.json', $this->folder.'/'.$id.'.json');
        }
        config(['templates.folders' => [$this->folder]]);
        app(SyncOfficialTemplates::class)->handle();
        $this->get('/songs/happy-birthday')->assertOk();

        // Its file leaves the content (Hillel: "Remove them now"): withdrawn, not deleted.
        File::delete($this->folder.'/happy-birthday.json');
        $report = app(SyncOfficialTemplates::class)->handle();
        $this->assertSame(['happy-birthday'], $report['withdrawn']);
        $this->assertSame([], $report['problems']);
        $this->assertNotNull(Template::query()->where('slug', 'happy-birthday')->value('withdrawn_at'));

        $this->get('/songs/happy-birthday')->assertNotFound();
        $this->assertStringNotContainsString('/songs/happy-birthday', (string) $this->get('/sitemap.xml')->getContent());
        $this->assertNotContains('happy-birthday', array_column((array) $this->getJson('/api/templates')->json('data'), 'id'));
        // A project made from it still loads it.
        $this->getJson('/api/templates/happy-birthday')->assertOk();

        // Back in the content: back in the library.
        File::copy($folder.'/happy-birthday.json', $this->folder.'/happy-birthday.json');
        $this->assertSame([], app(SyncOfficialTemplates::class)->handle()['withdrawn']);
        $this->get('/songs/happy-birthday')->assertOk();
    }

    public function test_a_hidden_song_leaves_the_library_whatever_its_reviewed_versions_and_comes_back_when_the_flag_goes(): void
    {
        $folder = dirname(base_path()).'/web/templates';
        $ids = ['amazing-grace', 'happy-birthday', 'are-you-sleeping', 'michael-row'];
        foreach ($ids as $id) {
            File::copy($folder.'/'.$id.'.json', $this->folder.'/'.$id.'.json');
        }
        config(['templates.folders' => [$this->folder]]);
        app(SyncOfficialTemplates::class)->handle();
        $write = function (string $id, array $with, string $file = ''): void {
            $data = [...(array) json_decode((string) File::get(dirname(base_path()).'/web/templates/'.$id.'.json'), true), ...$with];
            File::put($this->folder.'/'.($file !== '' ? $file : $id.'.json'), (string) json_encode($data));
        };

        // As Red River Valley: a newer version, unreviewed, alone leaves the last reviewed one live...
        $version = (int) Template::query()->where('slug', 'happy-birthday')->firstOrFail()->currentVersion?->version;
        $write('happy-birthday', ['version' => $version + 1, 'reviewed' => false]);
        $this->assertSame([], app(SyncOfficialTemplates::class)->handle()['withdrawn']);
        $this->get('/songs/happy-birthday')->assertOk();

        // ...and "hidden": true takes it off the site and the library at once.
        $write('happy-birthday', ['version' => $version + 1, 'reviewed' => false, 'hidden' => true]);
        $report = app(SyncOfficialTemplates::class)->handle();
        $this->assertSame(['happy-birthday (hidden)'], $report['withdrawn']);
        $this->assertSame([], $report['problems']);
        $this->get('/songs/happy-birthday')->assertNotFound();
        $this->assertNotContains('happy-birthday', array_column((array) $this->getJson('/api/templates')->json('data'), 'id'));
        $this->assertSame([], app(SyncOfficialTemplates::class)->handle()['withdrawn'], 'once');

        // Hiding is on purpose: more at once than a lost content fetch may withdraw (3) is still done.
        foreach ($ids as $id) {
            $write($id, $id === 'happy-birthday' ? ['version' => $version + 1, 'reviewed' => false, 'hidden' => true] : ['hidden' => true]);
        }
        app(SyncOfficialTemplates::class)->handle();
        $this->assertSame(4, Template::query()->whereNotNull('withdrawn_at')->count());

        // The flag gone: back, each on its newest reviewed version.
        foreach ($ids as $id) {
            File::copy($folder.'/'.$id.'.json', $this->folder.'/'.$id.'.json');
        }
        app(SyncOfficialTemplates::class)->handle();
        $this->assertSame(0, Template::query()->whereNotNull('withdrawn_at')->count());
        $this->get('/songs/happy-birthday')->assertOk();

        // Never on a staged next version.
        $write('michael-row', ['version' => 99, 'reviewed' => false, 'hidden' => true], 'michael-row.next.json');
        $this->assertStringContainsString('a staged version is never hidden', implode(' ', app(SyncOfficialTemplates::class)->handle()['problems']));
    }

    public function test_a_content_fetch_that_went_wrong_withdraws_nothing(): void
    {
        $folder = dirname(base_path()).'/web/templates';
        foreach (['amazing-grace', 'happy-birthday', 'are-you-sleeping', 'michael-row'] as $id) {
            File::copy($folder.'/'.$id.'.json', $this->folder.'/'.$id.'.json');
        }
        config(['templates.folders' => [$this->folder]]);
        app(SyncOfficialTemplates::class)->handle();

        File::cleanDirectory($this->folder);
        $report = app(SyncOfficialTemplates::class)->handle();
        $this->assertSame([], $report['withdrawn']);
        $this->assertStringContainsString('not withdrawn', implode(' ', $report['problems']));
        $this->assertSame(0, Template::query()->whereNotNull('withdrawn_at')->count());
    }

    public function test_an_official_template_may_be_barbershop_but_never_a_mix(): void
    {
        $rules = app(TemplateRules::class);
        $part = static fn (string $key, bool $melody = false): array => ['key' => $key, 'kind' => 'voice', ...($melody ? ['melody' => true] : [])];

        $this->assertSame([], $rules->officialProblems(['parts' => [$part('tenor'), $part('lead', true), $part('baritone'), $part('bass')]]));
        $this->assertSame([], $rules->officialProblems(['parts' => [$part('soprano', true), $part('alto'), $part('tenor'), $part('bass')]]));
        $mixed = $rules->officialProblems(['parts' => [$part('soprano'), $part('lead', true), $part('baritone'), $part('bass')]]);
        $this->assertCount(1, $mixed);
        $this->assertStringContainsString('never mixed with soprano or alto', $mixed[0]);
    }

    public function test_every_part_key_enum_in_the_contract_has_both_sets(): void
    {
        foreach (['catalogue.part.json' => 'key', 'beta.part.json' => 'partKey', 'admin.beta.assignment.json' => 'partKey', 'admin.beta.submission.json' => 'partKey'] as $schema => $field) {
            $enum = (array) json_decode((string) file_get_contents(base_path('../contract/schemas/'.$schema)), true)['properties'][$field]['enum'];
            foreach ([...TemplateRules::OFFICIAL_KEYS, ...TemplateRules::BARBERSHOP_KEYS] as $key) {
                $this->assertContains($key, $enum, "{$schema}'s {$field} can't be {$key}");
            }
        }
    }

    public function test_an_official_template_stays_satb_and_all_voices(): void
    {
        config(['templates.folders' => [$this->folder]]);
        $data = (array) json_decode((string) file_get_contents(dirname(base_path()).'/web/templates/amazing-grace.json'), true);
        $data['parts'][3] = [...$data['parts'][3], 'key' => 'piano', 'kind' => 'instrument'];
        $data['voicings'] = ['1' => ['soprano']];
        $data['order'] = array_values(array_filter((array) ($data['order'] ?? []), static fn (string $key): bool => $key !== 'bass'));
        File::put($this->folder.'/amazing-grace.json', (string) json_encode($data));

        $this->artisan('app:templates:sync')->expectsOutputToContain('official templates are soprano, alto, tenor and bass')->assertFailed();
        $this->assertSame(0, Template::query()->count());
    }

    public function test_a_song_that_cant_load_is_skipped_and_said_everywhere_without_failing_the_deploy(): void
    {
        config(['templates.folders' => [$this->folder]]);
        $song = (array) json_decode((string) file_get_contents(dirname(base_path()).'/web/templates/amazing-grace.json'), true);
        $other = [...$song, 'id' => 'another-song', 'title' => 'Another song'];
        File::put($this->folder.'/amazing-grace.json', (string) json_encode($song));
        File::put($this->folder.'/another-song.json', (string) json_encode($other));
        $this->artisan('app:templates:sync')->assertSuccessful();

        // Sakura Sakura's slip (2026-11-09): notes changed under a published version.
        $changed = $song;
        $changed['parts'][0]['guide']['notes'][0]['pitch']++;
        File::put($this->folder.'/amazing-grace.json', (string) json_encode($changed));
        $other['description'] = 'Still loads.';
        File::put($this->folder.'/another-song.json', (string) json_encode($other));

        $this->artisan('app:templates:sync', ['--strict' => true])->assertFailed();
        $this->artisan('app:templates:sync')->expectsOutputToContain('1 not synced')->assertSuccessful();

        // The rest still loaded; the skipped song keeps its live music.
        $this->assertSame('Still loads.', TemplateVersion::query()->whereHas('template', static fn ($q) => $q->where('slug', 'another-song'))->firstOrFail()->data['description']);
        $this->assertSame($song['parts'][0]['guide']['notes'][0]['pitch'], TemplateVersion::query()->whereHas('template', static fn ($q) => $q->where('slug', 'amazing-grace'))->firstOrFail()->data['parts'][0]['guide']['notes'][0]['pitch']);

        $line = "amazing-grace.json: version {$song['version']} of amazing-grace was published with different notes; give the change a new version number";
        $this->assertSame([$line], SyncProblems::latest());
        $check = collect(app(Readiness::class)->run())->firstWhere('key', 'sync');
        $this->assertSame('fail', $check?->status);
        $this->assertStringContainsString('1 song not synced', (string) $check?->message);
        $this->get('/up')->assertOk()->assertJsonPath('status', 'ok')->assertJsonPath('songsNotSynced', [$line]);
        $this->actingAsAdmin();
        $this->assertMatchesContract($this->getJson('/api/admin/overview')->assertJsonPath('data.songsNotSynced', [$line]), 'admin.overview', 200);

        // Fixed with a new version: the next sync is clean and says so everywhere.
        File::put($this->folder.'/amazing-grace.json', (string) json_encode([...$changed, 'version' => $song['version'] + 1]));
        $this->artisan('app:templates:sync', ['--strict' => true])->assertSuccessful();
        $this->assertSame([], SyncProblems::latest());
        $this->assertSame('pass', collect(app(Readiness::class)->run())->firstWhere('key', 'sync')?->status);
        $this->get('/up')->assertJsonPath('songsNotSynced', []);
    }

    public function test_the_sync_still_fails_when_not_one_song_loads(): void
    {
        config(['templates.folders' => [$this->folder]]);
        File::put($this->folder.'/broken.json', (string) json_encode(['id' => 'broken', 'version' => 1, 'tempo' => 900]));

        $this->artisan('app:templates:sync')->assertFailed();
        $this->assertCount(1, SyncProblems::latest());
    }
}
