<?php

declare(strict_types=1);

namespace Tests\Feature\Ops;

use App\Actions\Templates\SyncOfficialTemplates;
use App\Console\Commands\BackupDrill;
use App\Console\Commands\BackupRun;
use App\Enums\SecurityEventType;
use App\Models\EmailSuppression;
use App\Models\SecurityEvent;
use App\Models\Setting;
use App\Models\Take;
use App\Models\User;
use App\Notifications\Admin\OpsAlert;
use App\Services\EventSchedule\Signature;
use App\Support\Backups\DatabaseDump;
use App\Support\Errors\ScrubEvent;
use App\Support\Ops\Readiness;
use App\Support\Stats\DigestTables;
use App\Support\Stats\ReportDay;
use Illuminate\Console\Scheduling\Event as ScheduledEvent;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Sentry\Event;
use Sentry\ExceptionDataBag;
use Sentry\Frame;
use Sentry\Stacktrace;
use Sentry\UserDataBag;
use Tests\TestCase;

/**
 * Running Stackapella (docs/backend-plan.md A3, L): readiness, the heartbeat, alerts, the digest,
 * backups and the restore drill, Sentry's scrubbing and tunnel, the mail webhook, security.txt
 * and the launch domain's redirects.
 */
final class OpsTest extends TestCase
{
    use RefreshDatabase;

    private function admin(): User
    {
        config(['admin.admin_google_ids' => ['g-hillel']]);

        return User::factory()->admin()->create(['google_id' => 'g-hillel', 'email' => 'hillel@example.com']);
    }

    public function test_readiness_names_each_problem_with_its_fix_and_emails_only_what_changed(): void
    {
        Notification::fake();
        $admin = $this->admin();

        $this->artisan('app:readiness --json')->assertFailed();
        // On the schedule, the email is the alarm: the job itself succeeds.
        $this->artisan('app:readiness --alert')->assertSuccessful();
        Notification::assertSentTo($admin, OpsAlert::class, fn (OpsAlert $alert): bool => str_contains($alert->subject, 'got worse')
            && collect($alert->changes)->contains(fn (array $c): bool => $c['label'] === 'Scheduler' && $c['from'] === null && $c['to'] === 'fail' && ! $c['better'])
            && collect($alert->changes)->contains(fn (array $c): bool => str_contains(OpsAlert::changeText($c), 'worse: Scheduler went from new to fail')));

        // Nothing changed: no email. The scheduler beats: one email, saying so.
        Notification::fake();
        $this->artisan('app:readiness --alert');
        Notification::assertNothingSent();
        $this->artisan('app:heartbeat')->assertSuccessful();
        $this->artisan('app:readiness --alert');
        Notification::assertSentTo($admin, OpsAlert::class, fn (OpsAlert $alert): bool => $alert->subject === 'Stackapella: a readiness check got better'
            && collect($alert->changes)->contains(fn (array $c): bool => $c['better'] && OpsAlert::changeText($c) === 'better: Scheduler went from fail to pass: '.$c['message'].($c['fix'] !== '' ? ' Fix: '.$c['fix'] : '')));
        $this->artisan('app:doctor')->expectsOutputToContain('Environment');
    }

    public function test_readiness_changes_say_better_or_worse_in_colour_with_an_arrow_and_a_word(): void
    {
        $admin = $this->admin();
        $alert = new OpsAlert(__('ops.readiness.subject_both', ['better' => 1, 'worse' => 1]), __('ops.readiness.title'), [], changes: [
            ['label' => 'Backups', 'from' => 'pass', 'to' => 'fail', 'better' => false, 'message' => 'The last backup is 30 hours old.', 'fix' => 'Check the job.'],
            ['label' => 'Choir plan prices', 'from' => 'warn', 'to' => 'pass', 'better' => true, 'message' => 'They match.', 'fix' => ''],
        ]);
        $this->assertSame('Stackapella: readiness checks changed, 1 better, 1 worse', $alert->subject);

        $html = (string) $alert->toMail($admin)->render();
        // Worse: a red badge with a down arrow and the word; pass in green, fail in red.
        $this->assertMatchesRegularExpression('/class="sa-bad"[^>]*color:#b42318;[^>]*>▼ worse</u', $html);
        $this->assertMatchesRegularExpression('/class="sa-good"[^>]*color:#17703f;[^>]*>▲ better</u', $html);
        $this->assertMatchesRegularExpression('/class="sa-good"[^>]*>pass<\/span>\s*&rarr;\s*<span class="sa-bad"[^>]*>fail</u', $html);
        // Warn in amber.
        $this->assertMatchesRegularExpression('/class="sa-warn" style="color:#8a5300;[^>]*>warn</u', $html);

        $text = view('emails.admin.alert-text', ['title' => $alert->title, 'lines' => [], 'tables' => [], 'action' => null, 'changes' => $alert->changes])->render();
        $this->assertStringContainsString('worse: Backups went from pass to fail: The last backup is 30 hours old. Fix: Check the job.', $text);
        $this->assertStringContainsString('better: Choir plan prices went from warn to pass: They match.', $text);
    }

    public function test_readiness_subject_counts_both_ways_when_both_happen(): void
    {
        Notification::fake();
        $admin = $this->admin();
        $this->artisan('app:readiness --alert');
        $state = (array) Setting::query()->where('key', 'ops.readiness_state')->sole()->value;
        $keys = array_keys($state);
        $this->assertGreaterThanOrEqual(2, count($keys));

        // One check was failing and now passes; another was passing and now fails (as stored before this run).
        $now = $state;
        $passing = array_keys(array_filter($now, static fn (string $s): bool => $s === 'pass'));
        $failing = array_keys(array_filter($now, static fn (string $s): bool => $s === 'fail'));
        $this->assertNotSame([], $passing);
        $this->assertNotSame([], $failing);
        Readiness::stamp('ops.readiness_state', [...$now, $passing[0] => 'fail', $failing[0] => 'pass']);

        Notification::fake();
        $this->artisan('app:readiness --alert');
        Notification::assertSentTo($admin, OpsAlert::class, function (OpsAlert $alert): bool {
            $this->assertSame('Stackapella: readiness checks changed, 1 better, 1 worse', $alert->subject);
            // What got worse comes first.
            $this->assertSame([false, true], array_column($alert->changes, 'better'));

            return true;
        });
    }

    public function test_alerts_go_once_past_their_line_and_the_digest_says_whats_waiting(): void
    {
        Notification::fake();
        $this->travelTo(now()->utc()->setTime(8, 30));
        $admin = $this->admin();
        config(['ops.alerts.sign_ups_an_hour' => 2]);

        foreach ([1, 2, 3] as $i) {
            SecurityEvent::factory()->create(['type' => SecurityEventType::SignUp]);
            // The digest's yesterday is the report day before today, whole.
            SecurityEvent::factory()->create(['type' => SecurityEventType::SignUp, 'created_at' => now()->subDay()->setTime(12, 0)]);
        }

        $this->artisan('app:alerts')->assertSuccessful();
        $this->artisan('app:alerts')->assertSuccessful();
        Notification::assertSentToTimes($admin, OpsAlert::class, 1);

        $this->artisan('app:digest --print')->expectsOutputToContain('A week ago')->assertSuccessful();
        // Yesterday's three sign-ups against none a week before.
        $table = DigestTables::yesterday(ReportDay::now()->subDay()->toDateString());
        $this->assertSame(['Sign-ups', '3', '0', '▲ +3 (new)'], $table['rows'][0]);
        // Up is good for sign-ups (green); a measure that didn't move is grey.
        $this->assertSame('good', $table['tones'][0]);
        $this->assertSame('flat', $table['tones'][1]);
        $this->artisan('app:digest')->assertSuccessful();
        // Hourly, but once a day: a second run sends nothing.
        $this->artisan('app:digest')->expectsOutput('Not due.')->assertSuccessful();
        Notification::assertSentToTimes($admin, OpsAlert::class, 2);
    }

    public function test_a_backup_is_kept_pruned_and_restored_in_the_drill(): void
    {
        if (! DatabaseDump::toolsInstalled()) {
            $this->markTestSkipped('mysqldump isn\'t installed here (MYSQL_CLIENT_PATH).');
        }

        // Made inside the test's transaction, so the dump (its own connection) can't see it, as a
        // row made just before a real backup may not be in it. A second on, the backup's name is
        // later than the row: the drill must still pass (it once failed whenever the clock ticked
        // over here).
        User::factory()->create();
        $this->travel(1)->seconds();
        Storage::disk('backup')->put('db/daily/2000-01-01-000000.sql.gz', 'old');

        foreach (range(1, 30) as $day) {
            Storage::disk('backup')->put(sprintf('db/daily/2001-01-%02d-000000.sql.gz', $day), 'old');
        }

        $this->artisan('app:backup:run')->assertSuccessful();
        $files = Storage::disk('backup')->files('db/daily');
        $this->assertCount(30, $files);
        $this->assertNotContains('db/daily/2000-01-01-000000.sql.gz', $files);
        $this->assertNotEmpty(Storage::disk('backup')->files('db/monthly'));

        $this->artisan('app:backup:drill')->expectsOutputToContain('foreign keys')->assertSuccessful();
        $this->assertNotNull((new \ReflectionMethod(Readiness::class, 'time'))->invoke(app(Readiness::class), Readiness::DRILL));

        // Never into the live database, nor one that doesn't say it's for the drill.
        config(['database.restore_drill_database' => strtoupper((string) DB::connection()->getDatabaseName())]);
        $this->artisan('app:backup:drill')->expectsOutputToContain('is the live database')->assertFailed();
        config(['database.restore_drill_database' => 'stackapella_reports']);
        $this->artisan('app:backup:drill')->expectsOutputToContain('must have')->assertFailed();
        $this->assertSame('fail', collect(app(Readiness::class)->run())->firstWhere('key', 'drill_database')?->status);
        $this->assertTrue(User::query()->exists());
        config(['database.restore_drill_database' => '']);
    }

    public function test_a_table_with_generated_columns_dumps_and_loads_back_and_an_older_dump_with_their_values_loads_too(): void
    {
        if (! DatabaseDump::toolsInstalled()) {
            $this->markTestSkipped('mysqldump isn\'t installed here (MYSQL_CLIENT_PATH).');
        }

        // The 2026-12-02 drill: MariaDB's mysqldump wrote template_guides.default_slot's value, which MySQL refuses (3105).
        $live = (string) DB::connection()->getDatabaseName();
        config(['database.connections.gen_check' => config('database.connections.'.config('database.default'))]);
        $ddl = DB::connection('gen_check');
        $this->beforeApplicationDestroyed(function () use ($live): void {
            $c = DB::connection('gen_check');
            $c->statement("drop database if exists `{$live}_gen`");
            $c->statement("drop database if exists `{$live}_old`");
            $c->statement("drop table if exists `{$live}`.`zz_gen`");
            $c->table('cache')->where('key', 'zz-dump-check')->delete();
        });
        // The cache's rows stay out of a backup (they once ran the scheduler out of memory mid-dump); its table stays in.
        $ddl->table('cache')->insert(['key' => 'zz-dump-check', 'value' => 'zz-cached-value', 'expiration' => time() + 600]);
        $ddl->statement("create table `{$live}`.`zz_gen` (id int primary key, a int null, raw varbinary(8) null, made timestamp null default current_timestamp, b int as (a * 2) virtual,
            s varchar(12) as (concat('x', a)) stored, unique key zz_gen_s (s))");
        $ddl->statement("insert into `{$live}`.`zz_gen` (id, a, raw, made) values (1, 5, 0x00ff, null), (2, 7, '', null), (3, null, null, null)");
        $this->assertSame(['zz_gen' => ['stored' => ['id', 'a', 'raw', 'made'], 'binary' => ['raw']]], array_intersect_key(DatabaseDump::generated($live), ['zz_gen' => true]));

        // A DEFAULT CURRENT_TIMESTAMP column (EXTRA "DEFAULT_GENERATED", as prod's created_at columns) is data: kept.
        // A new dump names the stored columns, and loads back with the generated ones worked out again.
        DB::setDefaultConnection('gen_check');
        $file = tempnam(sys_get_temp_dir(), 'gen').'.sql.gz';
        app(DatabaseDump::class)->dump($file);
        $text = (string) gzdecode((string) file_get_contents($file));
        $this->assertStringStartsWith(DatabaseDump::MARK, $text);
        $this->assertStringContainsString('CREATE TABLE `cache`', $text);
        $this->assertStringNotContainsString('zz-cached-value', $text);
        $this->assertStringContainsString("INSERT INTO `zz_gen` (`id`,`a`,`raw`,`made`) VALUES (1,5,0x00ff,NULL),(2,7,'',NULL),(3,NULL,NULL,NULL);", str_replace(["'1'", "'5'", "'2'", "'7'", "'3'"], ['1', '5', '2', '7', '3'], $text));
        $ddl->statement("create database `{$live}_gen`");
        app(DatabaseDump::class)->load($file, $live.'_gen');
        @unlink($file);
        $rows = $ddl->select("select id, a, hex(raw) as raw, b, s from `{$live}_gen`.`zz_gen` order by id");
        $this->assertSame([[1, 5, '00FF', 10, 'x5'], [2, 7, '', 14, 'x7'], [3, null, null, null, null]], array_map(static fn (object $r): array => [(int) $r->id, $r->a === null ? null : (int) $r->a, $r->raw, $r->b === null ? null : (int) $r->b, $r->s], $rows));

        // An older dump (no mark): its CREATE TABLE has the generated column and its INSERT that column's value. It loads,
        // and the table ends as it should be: the column generated again, its own foreign key and unique key kept.
        $old = "SET FOREIGN_KEY_CHECKS=0;\nCREATE TABLE `zz_parent` (\n  `id` int NOT NULL,\n  PRIMARY KEY (`id`)\n) ENGINE=InnoDB;\n"
            ."INSERT INTO `zz_parent` VALUES (1);\n"
            ."CREATE TABLE `zz_old` (\n  `id` int NOT NULL,\n  `parent_id` int DEFAULT NULL,\n  `a` int DEFAULT NULL,\n"
            ."  `b` int GENERATED ALWAYS AS ((`a` * 2)) VIRTUAL,\n  PRIMARY KEY (`id`),\n  UNIQUE KEY `zz_old_b` (`b`),\n"
            ."  CONSTRAINT `zz_old_parent` FOREIGN KEY (`parent_id`) REFERENCES `zz_parent` (`id`)\n) ENGINE=InnoDB;\n"
            ."INSERT INTO `zz_old` VALUES (1,1,5,10),(2,NULL,7,14);\nSET FOREIGN_KEY_CHECKS=1;\n";
        $file = tempnam(sys_get_temp_dir(), 'old').'.sql.gz';
        file_put_contents($file, (string) gzencode($old));
        $ddl->statement("create database `{$live}_old`");
        app(DatabaseDump::class)->load($file, $live.'_old');
        @unlink($file);
        $this->assertSame([[1, 10], [2, 14]], array_map(static fn (object $r): array => [(int) $r->id, (int) $r->b], $ddl->select("select id, b from `{$live}_old`.`zz_old` order by id")));
        $this->assertStringContainsString('GENERATED', (string) $ddl->selectOne("select extra as extra from information_schema.columns where table_schema = ? and table_name = 'zz_old' and column_name = 'b'", [$live.'_old'])->extra);
        $this->assertSame(1, (int) $ddl->selectOne("select count(*) as n from information_schema.referential_constraints where constraint_schema = ? and constraint_name = 'zz_old_parent'", [$live.'_old'])->n);
        $this->assertNull($ddl->selectOne("select 1 as x from information_schema.tables where table_schema = ? and table_name = 'zz_old__generated'", [$live.'_old']));
        DB::setDefaultConnection((string) config('database.default'));
    }

    public function test_the_drill_finds_rows_a_backup_lost_and_keys_that_point_at_nothing(): void
    {
        $live = DB::connection()->getDatabaseName();
        $scratch = $live.'_drill_check';
        // The scratch tables are made on a second connection: DDL on this one would commit the
        // test's transaction. The database goes once the transaction has rolled back.
        config(['database.connections.drill_check' => config('database.connections.'.config('database.default'))]);
        $ddl = DB::connection('drill_check');
        $ddl->statement("drop database if exists `{$scratch}`");
        $ddl->statement("create database `{$scratch}`");
        $this->beforeApplicationDestroyed(fn () => DB::connection('drill_check')->statement("drop database if exists `{$scratch}`"));

        foreach (['users', 'takes', 'parts'] as $table) {
            $ddl->statement("create table `{$scratch}`.`{$table}` like `{$live}`.`{$table}`");
        }

        // A copy without the middle user: the backup "lost" it. Without the newest instead,
        // nothing is lost (it may simply be newer than the backup).
        $users = User::factory()->count(3)->create(['created_at' => now()->subDays(2)]);
        DB::statement("insert into `{$scratch}`.`users` select * from `users` where id <> ?", [$users[1]->id]);
        $lost = new \ReflectionMethod(BackupDrill::class, 'lost');
        $this->assertSame(1, $lost->invoke(null, 'users', $scratch, now()));
        DB::statement("delete from `{$scratch}`.`users` where id = ?", [$users[2]->id]);
        DB::statement("insert into `{$scratch}`.`users` select * from `users` where id = ?", [$users[1]->id]);
        $this->assertSame(0, $lost->invoke(null, 'users', $scratch, now()));

        // A take whose part isn't in the copy points at nothing.
        $take = Take::factory()->create();
        DB::statement("insert into `{$scratch}`.`takes` select * from `takes` where id = ?", [$take->id]);
        [$keys, $problems] = (new \ReflectionMethod(BackupDrill::class, 'dangling'))->invoke(null, $live, $scratch);
        $this->assertGreaterThan(0, $keys);
        $this->assertContains('1 takes.part_id point at no parts', $problems);
    }

    public function test_readiness_fails_in_production_when_cookies_could_travel_over_http(): void
    {
        $secure = fn (): ?string => collect(app(Readiness::class)->run())->firstWhere('key', 'secure-cookies')?->status;
        config(['session.secure' => false]);
        $this->assertSame('pass', $secure());

        $this->app['env'] = 'production';
        $this->assertSame('fail', $secure());
        config(['session.secure' => true]);
        $this->assertSame('pass', $secure());
    }

    public function test_only_the_jobs_listed_get_a_sentry_cron_monitor(): void
    {
        $this->assertSame(['backup-database'], config('sentry.cron_monitors'));
        $before = new \ReflectionProperty(ScheduledEvent::class, 'beforeCallbacks');
        $monitored = collect(app(Schedule::class)->events())->filter(fn (ScheduledEvent $event): bool => $before->getValue($event) !== [])->map(fn (ScheduledEvent $event): ?string => $event->description)->values()->all();
        $this->assertSame(['backup-database'], $monitored);
    }

    public function test_readiness_fails_production_on_the_public_link_alphabet_and_warns_without_turnstile(): void
    {
        $status = fn (string $key): ?string => collect(app(Readiness::class)->run())->firstWhere('key', $key)?->status;
        config(['app.sqids_alphabet_set' => false, 'services.turnstile.site_key' => null, 'services.turnstile.secret' => null]);
        $this->assertSame('pass', $status('sqids'));
        $this->assertSame('pass', $status('turnstile'));

        $this->app['env'] = 'production';
        $this->assertSame('fail', $status('sqids'));
        $this->assertSame('warn', $status('turnstile'));
        config(['app.sqids_alphabet_set' => true, 'services.turnstile.site_key' => 'site', 'services.turnstile.secret' => 'secret']);
        $this->assertSame('pass', $status('sqids'));
        $this->assertSame('pass', $status('turnstile'));
    }

    public function test_a_self_hosted_install_is_checked_only_for_what_it_needs(): void
    {
        $this->app['env'] = 'production';
        $checks = fn (): Collection => collect(app(Readiness::class)->run())->keyBy('key');
        config(['mail.default' => 'smtp']);
        $this->assertSame('fail', $checks()->get('transport')?->status);
        $this->assertTrue($checks()->has('stripe'));

        config(['selfhost.enabled' => true]);
        $mine = $checks();
        // Any real mailer, and none of Stackapella's own services or docs.
        $this->assertSame('pass', $mine->get('transport')?->status);
        foreach (['stripe', 'stripe_webhook', 'connect_webhook', 'invoice_ninja', 'social', 'bounces', 'event_schedule'] as $ours) {
            $this->assertFalse($mine->has($ours), $ours);
        }
        $this->assertStringNotContainsString('docs/', $mine->pluck('fix')->implode(' '));
        $this->assertStringNotContainsString('Hillel', $mine->pluck('fix')->implode(' '));
        config(['mail.default' => 'log']);
        $this->assertSame('fail', $checks()->get('transport')?->status);
    }

    public function test_readiness_says_where_the_songs_come_from_when_the_library_is_empty(): void
    {
        $songs = fn (): ?string => collect(app(Readiness::class)->run())->firstWhere('key', 'songs')?->status;
        $this->assertSame('fail', $songs());
        $this->assertStringContainsString('content.sh fetch', (string) collect(app(Readiness::class)->run())->firstWhere('key', 'songs')?->fix);

        app(SyncOfficialTemplates::class)->handle();
        $this->assertSame('pass', $songs());
    }

    public function test_the_file_backup_copies_new_files_and_lets_deleted_ones_go_after_3_days(): void
    {
        Storage::fake('backup');
        Storage::fake('private');
        Storage::fake('media');
        $backup = Storage::disk('backup');

        // A new file is copied once; an export never is.
        Storage::disk('private')->put('takes/abc.flac', 'take');
        Storage::disk('private')->put('exports/data.zip', 'zip');
        $this->artisan('app:backup:run --files')->expectsOutputToContain('Copied 1')->assertSuccessful();
        $this->artisan('app:backup:run --files')->expectsOutputToContain('Copied 0')->assertSuccessful();
        $this->assertFalse($backup->exists('private/exports/data.zip'));

        // An export copied before the rule goes at once.
        $backup->put('private/exports/old.zip', 'zip');
        // A deleted take's copy stays 3 days, then goes.
        Storage::disk('private')->delete('takes/abc.flac');
        $this->artisan('app:backup:run --files')->expectsOutputToContain('removed 1')->assertSuccessful();
        $this->assertFalse($backup->exists('private/exports/old.zip'));
        $this->assertTrue($backup->exists('private/takes/abc.flac'));

        $this->travel(2)->days();
        $this->artisan('app:backup:run --files')->assertSuccessful();
        $this->assertTrue($backup->exists('private/takes/abc.flac'));
        $this->travel(1)->days();
        $this->artisan('app:backup:run --files')->expectsOutputToContain('removed 1')->assertSuccessful();
        $this->assertFalse($backup->exists('private/takes/abc.flac'));
        $this->assertSame('[]', $backup->get(BackupRun::MISSING));
    }

    public function test_a_deleted_recording_leaves_the_file_backups_within_the_privacy_policys_six_weeks(): void
    {
        Storage::fake('backup');
        Storage::fake('private');
        Storage::fake('media');
        $backup = Storage::disk('backup');
        $event = collect(app(Schedule::class)->events())->first(static fn ($e): bool => $e->description === 'backup-files') ?? throw new \LogicException('no backup-files run');
        $this->assertSame('13 4 * * 0,3', $event->expression);

        // The worst case: deleted just after a run, on each weekday in turn. The removed copy's version then lives 30
        // days in the backup bucket, so the copy itself must go within 12.
        foreach (range(0, 6) as $weekday) {
            $this->travelTo(Carbon::parse('2026-12-06 04:14:00', 'UTC')->addDays($weekday));
            Storage::disk('private')->put('takes/t'.$weekday.'.flac', 'take');
            $this->artisan('app:backup:run --files')->assertSuccessful();
            Storage::disk('private')->delete('takes/t'.$weekday.'.flac');
            $deleted = now()->copy();
            $gone = null;
            for ($day = 1; $day <= 42 && $gone === null; $day++) {
                $this->travelTo($deleted->copy()->addDays($day)->setTime(4, 13));
                if (in_array(now()->dayOfWeek, BackupRun::FILE_RUN_DAYS, true)) {
                    $this->artisan('app:backup:run --files')->assertSuccessful();
                    $gone = $backup->exists('private/takes/t'.$weekday.'.flac') ? null : $day;
                }
            }
            $this->assertNotNull($gone);
            $this->assertLessThanOrEqual(12, $gone, 'deleted on weekday '.$weekday);
        }
    }

    public function test_expired_cache_rows_are_pruned_and_live_ones_kept(): void
    {
        config(['cache.default' => 'database']);
        // The suite's database may be a dev one other processes write to as it runs (the push gate
        // shares the main checkout's): their committed rows are visible here and expire on the real
        // clock. Frozen in 2001, nothing of theirs is expired, so only this test's rows count; its
        // keys are its own.
        $this->travelTo(Carbon::parse('2001-01-01 12:00:00', 'UTC'));
        $own = 'opstest-'.bin2hex(random_bytes(4)).':';
        DB::table('cache')->insert([
            ['key' => $own.'limiter:ip:203.0.113.9', 'value' => 'i:1;', 'expiration' => now()->subMinute()->getTimestamp()],
            ['key' => $own.'limiter:ip:203.0.113.10', 'value' => 'i:1;', 'expiration' => now()->addHour()->getTimestamp()],
        ]);
        DB::table('cache_locks')->insert(['key' => $own.'upload:x', 'owner' => 'o', 'expiration' => now()->subMinute()->getTimestamp()]);

        $this->artisan('app:cache:prune')->expectsOutputToContain('Deleted 2 expired')->assertSuccessful();
        $this->assertSame([$own.'limiter:ip:203.0.113.10'], DB::table('cache')->where('key', 'like', $own.'%')->pluck('key')->all());
        $this->assertSame(0, DB::table('cache_locks')->where('key', 'like', $own.'%')->count());
    }

    public function test_sentry_sees_no_person_and_the_tunnel_forwards_only_our_dsn(): void
    {
        $event = Event::createEvent();
        $event->setRequest(['method' => 'POST', 'url' => 'https://stackapella.test/api/x?token=abc', 'data' => ['password' => 'p'], 'cookies' => ['s' => 'x'], 'headers' => ['User-Agent' => 'UA', 'Cookie' => 'c']]);
        $event->setUser(UserDataBag::createFromUserIdentifier('42')->setEmail('ana@example.com')->setIpAddress('203.0.113.9'));
        $event->setMessage('Failed for ana@example.com from 203.0.113.9 with token=abcdef');
        $clean = ScrubEvent::event($event);

        $this->assertSame(['method' => 'POST', 'url' => 'https://stackapella.test/api/x', 'headers' => ['User-Agent' => 'UA']], $clean?->getRequest());
        // No person at all: no id, no address, no IP.
        $this->assertNull($clean?->getUser());
        $this->assertSame('Failed for [email] from [ip] with token=[secret]', $clean?->getMessage());

        $frame = new Frame('handle', 'app/Actions/Support/SupportInbox.php', 40, null, null, ['email' => 'ana@example.com']);
        $thrown = Event::createEvent();
        $thrown->setRequest(['url' => 'https://stackapella.test/api/notices/'.str_repeat('a1', 20)]);
        $thrown->setExceptions([new ExceptionDataBag(new \RuntimeException('x'), new Stacktrace([$frame]))]);
        $scrubbed = ScrubEvent::event($thrown);
        $this->assertSame([], $scrubbed?->getExceptions()[0]->getStacktrace()?->getFrames()[0]->getVars());
        $this->assertSame('https://stackapella.test/api/notices/[token]', $scrubbed?->getRequest()['url']);

        Http::fake();
        config(['sentry.browser_dsn' => 'https://key@o1.ingest.sentry.io/123']);
        $this->call('POST', '/log/errors', [], [], [], ['CONTENT_TYPE' => 'text/plain'], json_encode(['dsn' => 'https://other@evil.example/1'])."\n{}")->assertStatus(400);
        $this->call('POST', '/log/errors', [], [], [], ['CONTENT_TYPE' => 'text/plain'], json_encode(['dsn' => 'https://key@o1.ingest.sentry.io/123'])."\n{}")->assertOk();
        Http::assertSent(fn (Request $request): bool => $request->url() === 'https://o1.ingest.sentry.io/api/123/envelope/');
        Http::assertSentCount(1);
    }

    public function test_bounces_and_complaints_from_our_worker_are_suppressed_and_only_when_signed(): void
    {
        config(['services.cloudflare_email.webhook_secret' => 'mail-secret']);
        $body = (string) json_encode(['events' => [['type' => 'bounce', 'bounceType' => 'hard', 'recipient' => 'Gone@Example.com'], ['type' => 'bounce', 'bounceType' => 'soft', 'recipient' => 'busy@example.com'], ['type' => 'complaint', 'recipient' => 'angry@example.com']]]);
        $send = fn (string $signature) => $this->call('POST', '/webhooks/mail', [], [], [], ['CONTENT_TYPE' => 'application/json', 'HTTP_STACKAPELLA_SIGNATURE' => $signature], $body);

        $send(Signature::make('wrong', $body, now()->getTimestamp()))->assertStatus(400);
        $send(Signature::make('mail-secret', $body, now()->getTimestamp()))->assertOk();

        $this->assertTrue(EmailSuppression::isSuppressed('gone@example.com'));
        $this->assertTrue(EmailSuppression::isSuppressed('angry@example.com'));
        $this->assertFalse(EmailSuppression::isSuppressed('busy@example.com'));
    }

    public function test_security_txt_and_the_launch_domains_other_names(): void
    {
        $txt = $this->get('/.well-known/security.txt');
        $txt->assertOk()->assertHeader('Content-Type', 'text/plain; charset=utf-8');
        $this->assertStringContainsString('Contact: mailto:contact@stackapella.com', (string) $txt->getContent());
        $this->assertStringContainsString('Canonical: https://stackapella.test/.well-known/security.txt', (string) $txt->getContent());

        // With two hosts, each answers it itself (RFC 9116 scopes it to its host), naming both.
        config(['hosts.public_url' => 'https://site.stackapella.test']);
        $onApp = $this->get('https://stackapella.test/.well-known/security.txt')->assertOk();
        $this->assertStringContainsString("Canonical: https://site.stackapella.test/.well-known/security.txt\nCanonical: https://stackapella.test/.well-known/security.txt\n", (string) $onApp->getContent());
        $this->get('https://site.stackapella.test/.well-known/security.txt')->assertOk();
        config(['hosts.public_url' => null]);

        config(['ops.redirect_hosts' => ['www.stackapella.test']]);
        $this->get('http://www.stackapella.test/h/abc?ref=x')->assertStatus(301)->assertRedirect('https://stackapella.test/h/abc?ref=x');
        $this->post('http://www.stackapella.test/api/auth/sign-in')->assertStatus(308);
        $this->get('https://stackapella.test/up')->assertSuccessful();

        // Before launch: temporary, never cached, to the public site.
        config(['ops.redirect_temporary' => true, 'hosts.public_url' => 'https://beta.stackapella.test']);
        $temporary = $this->get('http://www.stackapella.test/pricing');
        $temporary->assertStatus(302)->assertRedirect('https://beta.stackapella.test/pricing');
        $this->assertStringContainsString('no-store', (string) $temporary->headers->get('Cache-Control'));
        $this->post('http://www.stackapella.test/api/reports')->assertStatus(307);
        // A host that isn't listed is never sent anywhere.
        $this->get('https://unknown.example.test/up')->assertSuccessful();
    }
}
