<?php

declare(strict_types=1);

use App\Console\Commands\BackupRun;
use App\Console\Commands\RecordPageVersions;
use App\Jobs\CheckSitemapSlice;
use App\Jobs\DateSitemapPages;
use App\Jobs\SubmitIndexNowBatch;
use App\Support\Stats\ReportDay;
use Illuminate\Support\Facades\Schedule;

/*
|--------------------------------------------------------------------------
| The schedule (each named, with a bounded withoutOverlapping)
|--------------------------------------------------------------------------
|
| The scheduler worker (.do/app.yaml) runs schedule:work. The jobs SENTRY_CRON_MONITORS names (the
| nightly backup by default) report to Sentry's cron monitors (at the end). The `default` queue (mail, light jobs)
| is drained here every minute, as iaw does; ffmpeg work has its own resident worker on `long`
| (docs/conventions.md, "Two queues"). Slow tasks run in the background, so the minute's quick ones
| (the heartbeat, the queue, coaching deadlines, posts) never wait behind them.
| Every task but the minute's quick ones has a minute of its own (2026-11-25, after restarts in the :35 burst): the
| every-five-minutes ones at :x1 to :x4, each hourly and nightly task on a minute no other heavy one shares. Each is a
| PHP process of 40 to 60 MB on the scheduler's 512 MB instance; ScheduleSpreadTest keeps any minute to 2 of them.
|
*/

// Every task runs on one server only (its per-minute lock is in the shared cache), so a deploy
// that briefly runs the old and the new scheduler together never does anything twice.
Schedule::command('queue:work --queue=default --stop-when-empty --max-time=55 --tries=3')
    ->onOneServer()
    ->name('queue:default')
    ->everyMinute()
    ->withoutOverlapping(5)
    ->runInBackground();

// First every minute, so a slow task before it never makes the scheduler look stopped.
Schedule::command('app:heartbeat')
    ->onOneServer()
    ->name('heartbeat')
    ->everyMinute()
    ->withoutOverlapping(2);

Schedule::command('app:prune-security-events')
    ->onOneServer()
    ->name('prune-security-events')
    ->dailyAt('03:11')
    ->withoutOverlapping(30)
    ->runInBackground();

// Only where requests come through Cloudflare (config/selfhost.php): a self-hosted install makes
// no request of its own.
Schedule::command('app:check-cloudflare-ranges')
    ->onOneServer()
    ->name('check-cloudflare-ranges')
    ->when(static fn (): bool => config('selfhost.behind_cloudflare') === true)
    ->weeklyOn(1, '04:24')
    ->withoutOverlapping(10);

Schedule::command('app:beta:prune-masters')
    ->onOneServer()
    ->name('beta-prune-masters')
    ->hourlyAt(23)
    ->withoutOverlapping(30);

// Hear yourself as a choir: clips never sent, and songs whose render tries ran out (PruneOwnChoir).
Schedule::command('app:own-choir:prune')
    ->onOneServer()
    ->name('own-choir-prune')
    ->hourlyAt(39)
    ->withoutOverlapping(30);

// AI masters nobody needs: uploads never completed, failed ones, and retired AI guides' (PruneAiUploads).
Schedule::command('app:ai-uploads:prune')
    ->onOneServer()
    ->name('ai-uploads-prune')
    ->hourlyAt(33)
    ->withoutOverlapping(30);

// Presigned uploads can't bind their size: anything bigger than declared goes at once, and every version at a
// link's key once it's done (the abuse review, 2026-11-21).
Schedule::command('app:uploads:sweep')
    ->onOneServer()
    ->name('uploads-sweep')
    ->cron('1-59/5 * * * *')
    ->withoutOverlapping(10)
    ->runInBackground();

Schedule::command('app:accounts:prune')
    ->onOneServer()
    ->name('accounts-prune')
    ->dailyAt('03:31')
    ->withoutOverlapping(30)
    ->runInBackground();

// The experiments' one early stop: a guardrail worse at 99% closes a test.
Schedule::command('app:code-watch:search')
    ->onOneServer()
    ->name('code-watch')
    ->weeklyOn(1, '06:11')
    ->withoutOverlapping(30)
    ->runInBackground();

Schedule::command('app:search-console:sync')
    ->onOneServer()
    ->name('search-console')
    ->dailyAt('05:42')
    ->withoutOverlapping(30)
    ->runInBackground();

// Wednesdays, after the morning's sync and before Hillel's search review: the searches with no good page of ours.
Schedule::command('app:search-console:gaps')
    ->onOneServer()
    ->name('search-gaps')
    ->weeklyOn(3, '06:04')
    ->withoutOverlapping(30)
    ->runInBackground();

Schedule::command('app:counts:active-singers')
    ->onOneServer()
    ->name('active-singers')
    ->hourlyAt(35)
    ->withoutOverlapping(30)
    ->runInBackground();

Schedule::command('app:experiments:guard')
    ->onOneServer()
    ->name('experiments-guard')
    ->dailyAt('04:21')
    ->withoutOverlapping(30)
    ->runInBackground();

// Lend your voice: claims that ran out with nothing sent go back on the Wanted list.
Schedule::command('app:voices:release')
    ->onOneServer()
    ->name('voices-release')
    ->dailyAt('04:42')
    ->withoutOverlapping(30)
    ->runInBackground();

// Be the voice: a take shared before its email was confirmed goes on once it is.
Schedule::command('app:voices:release-held')
    ->onOneServer()
    ->name('voices-release-held')
    ->cron('2-59/5 * * * *')
    ->withoutOverlapping(10)
    ->runInBackground();

Schedule::command('app:boards:prune-daily')
    ->onOneServer()
    ->name('boards-prune-daily')
    ->dailyAt('03:42')
    ->withoutOverlapping(30)
    ->runInBackground();

Schedule::command('app:leagues:weekly')
    ->onOneServer()
    ->name('leagues-weekly')
    // Daily, though a week's leagues form once: a missed Monday is caught the next day.
    ->dailyAt('00:11')
    ->withoutOverlapping(60)
    ->runInBackground();

// The choir trial's two emails to the director, each once (docs/director-path-v2.md fix 9).
Schedule::command('app:choir-trials:mail')
    ->onOneServer()
    ->name('choir-trials-mail')
    ->hourlyAt(17)
    ->withoutOverlapping(30);

// "Your next part is ready", to whoever tapped for it, about a day after a part (docs/first-song-plan.md).
Schedule::command('app:part-emails:send')
    ->onOneServer()
    ->name('part-emails')
    ->hourlyAt(50)
    ->withoutOverlapping(30);

Schedule::command('app:choirs:mix')
    ->onOneServer()
    ->name('choirs-mix')
    ->hourlyAt(44)
    ->withoutOverlapping(30);

Schedule::command('app:coaches:refresh')
    ->onOneServer()
    ->name('coaches-refresh')
    ->hourlyAt(37)
    ->withoutOverlapping(30)
    ->runInBackground();

Schedule::command('app:ideas:notify')
    ->onOneServer()
    ->name('ideas-notify')
    ->hourlyAt(26)
    ->withoutOverlapping(30);

Schedule::command('app:mudeo:prune')
    ->onOneServer()
    ->name('mudeo-prune')
    ->dailyAt('03:53')
    ->withoutOverlapping(30);

Schedule::command('app:cache:prune')
    ->onOneServer()
    ->name('cache-prune')
    ->dailyAt('03:51')
    ->withoutOverlapping(30)
    ->runInBackground();

// Laravel's own: reset links past their 60 minutes.
Schedule::command('auth:clear-resets')
    ->onOneServer()
    ->name('clear-password-resets')
    ->dailyAt('03:43')
    ->withoutOverlapping(10);

// Laravel's own: failed jobs (their payloads name people and things) after 30 days, as the privacy
// policy says (docs/privacy-audit.md).
Schedule::command('queue:prune-failed --hours=720')
    ->onOneServer()
    ->name('prune-failed-jobs')
    ->dailyAt('03:49')
    ->withoutOverlapping(10);

Schedule::command('app:bin:purge')
    ->onOneServer()
    ->name('bin-purge')
    ->hourlyAt(38)
    ->withoutOverlapping(60)
    ->runInBackground();

// Hillel's outreach_autosend switch: one first email a turn, weekday mornings in the report's zone,
// until the daily cap (the command checks the switch and the window itself too).
Schedule::command('app:outreach:autosend')
    ->onOneServer()
    ->name('outreach-autosend')
    ->cron('25,55 * * * *')
    ->weekdays()
    ->between('9:00', '11:59')
    ->timezone(ReportDay::zone())
    ->withoutOverlapping(25);

// The weekly drop-off report: just after Friday ends in the report's zone, over the seven whole days to Friday
// (Saturday to Friday), ready for the Saturday review.
Schedule::command('app:dropoffs')
    ->onOneServer()
    ->name('dropoffs')
    ->weeklyOn(6, '00:31')
    ->timezone(ReportDay::zone())
    ->withoutOverlapping(30)
    ->runInBackground();

Schedule::command('app:reminders:send')
    ->onOneServer()
    ->name('practice-reminders')
    ->everyFifteenMinutes()
    ->withoutOverlapping(14);

Schedule::command('app:sharing:prune')
    ->onOneServer()
    ->name('sharing-prune')
    ->hourlyAt(46)
    ->withoutOverlapping(30)
    ->runInBackground();

// Score files sent for a learning tracks request that never came, a day on.
Schedule::command('app:track-scores:prune')
    ->onOneServer()
    ->name('track-scores-prune')
    ->hourlyAt(47)
    ->withoutOverlapping(30)
    ->runInBackground();

Schedule::command('app:coaching:deadlines')
    ->onOneServer()
    ->name('coaching-deadlines')
    ->cron('3-59/5 * * * *')
    ->withoutOverlapping(10)
    ->runInBackground();

Schedule::command('app:event-schedule:reconcile')
    ->onOneServer()
    ->name('event-schedule-reconcile')
    ->hourlyAt(20)
    ->withoutOverlapping(50)
    ->runInBackground();

Schedule::command('app:books:commission')
    ->onOneServer()
    ->name('books-commission')
    ->monthlyOn(1, '06:12')
    ->withoutOverlapping(60)
    ->runInBackground();

Schedule::command('app:store:tokens')
    ->onOneServer()
    ->name('store-tokens')
    ->everyMinute()
    ->withoutOverlapping(5);

// The bell's pushes to the native apps (nothing while APP_PUSH_ENABLED is off).
Schedule::command('app:push:send')
    ->onOneServer()
    ->name('app-push-send')
    ->everyMinute()
    ->withoutOverlapping(5);

Schedule::command('app:store:acknowledge')
    ->onOneServer()
    ->name('store-acknowledge')
    ->hourlyAt(15)
    ->withoutOverlapping(30);

Schedule::command('app:social:send')
    ->onOneServer()
    ->name('social-send')
    ->everyMinute()
    ->withoutOverlapping(5);

Schedule::command('app:books:sweep')
    ->onOneServer()
    ->name('books-sweep')
    ->hourlyAt(41)
    ->withoutOverlapping(50)
    ->runInBackground();

Schedule::command('app:readiness --alert')
    ->onOneServer()
    ->name('readiness')
    ->everyTenMinutes()
    ->withoutOverlapping(9);

Schedule::command('app:alerts')
    ->onOneServer()
    ->name('alerts')
    ->hourlyAt(5)
    ->withoutOverlapping(30);

Schedule::command('app:digest')
    ->onOneServer()
    ->name('digest')
    // Hourly, though it goes once a day, from 07:00 report time: a missed run is caught.
    ->hourlyAt(2)
    ->withoutOverlapping(30);

Schedule::command('app:backup:run')
    ->onOneServer()
    ->name('backup-database')
    ->dailyAt('03:12')
    ->withoutOverlapping(120)
    ->runInBackground();

// Twice a week, so a deleted recording leaves the backups within the privacy policy's six weeks (BackupRun::KEEP_DELETED_DAYS).
Schedule::command('app:backup:run --files')
    ->onOneServer()
    ->name('backup-files')
    ->days(BackupRun::FILE_RUN_DAYS)
    ->at('04:13')
    ->withoutOverlapping(600)
    ->runInBackground();

Schedule::command('app:backup:drill')
    ->onOneServer()
    ->name('backup-drill')
    ->monthlyOn(2, '05:13')
    ->withoutOverlapping(120)
    ->runInBackground();

// The sitemap's lastmod: each page dated by when its words last changed, daily. Queued for the long worker (1 GB): it
// took the scheduler down every morning (2026-12-07). One run at a time (the job is unique).
Schedule::job(new DateSitemapPages)
    ->onOneServer()
    ->name('sitemap-dates')
    ->dailyAt('04:22');

// The sitemap as a search engine reads it, on our own public site: polite (one page at a time,
// 300 ms apart) and read-only, Wednesdays before Hillel's search review; the result shows in
// Readiness and admin's overview (SitemapProblems). About 35 minutes, so queued for the long worker
// in slices of about four (CheckSitemapSlice): run whole, it stacked with the hourly tasks on the
// scheduler's memory and restarted it mid-run (2026-12-16).
Schedule::job(new CheckSitemapSlice)
    ->onOneServer()
    ->name('sitemap-check')
    ->weeklyOn(3, '05:31')
    // Our own public site only: a self-hosted install has no sitemap of ours to check.
    ->when(static fn (): bool => config('selfhost.enabled') !== true);

// And after each deploy, only while the kept result has problems from an earlier build (Hillel, 2026-12-05: "clear now +
// self-heal"): a problem a deploy fixed clears within a quarter hour of the walk instead of lingering until Wednesday. The
// same walk, so queued too; the quarter hour also takes up a walk that died part way. Asking is a read or two.
Schedule::job(new CheckSitemapSlice(ifNewBuild: true))
    ->onOneServer()
    ->name('sitemap-check-deploy')
    // Every quarter hour, in minutes the other tasks leave free (ScheduleSpreadTest).
    ->cron('10-59/15 * * * *')
    ->when(static fn (): bool => config('selfhost.enabled') !== true && CheckSitemapSlice::due());

// IndexNow (Hillel, 2026-11-09): hourly, our pages new to the sitemap or whose words changed, while
// Admin's indexnow switch is on; after the sitemap's dating (04:20 and each deploy's), so a change is
// seen within the hour. Never on a self-hosted install.
// Queued for the long worker (1 GB): the batch reads every public page and takes ~165 MB, too much on the scheduler.
Schedule::job(new SubmitIndexNowBatch)
    ->onOneServer()
    ->name('indexnow')
    ->hourlyAt(52)
    ->when(static fn (): bool => config('selfhost.enabled') !== true);

// And within minutes of a deploy: queued only while this build is still to be dated (the deploy's job may not run it),
// or its run was killed; asking is one read of the cache.
Schedule::job(new DateSitemapPages(ifNewBuild: true))
    ->onOneServer()
    ->name('sitemap-dates-deploy')
    ->cron('4-59/5 * * * *')
    ->when(static fn (): bool => RecordPageVersions::due());

Schedule::command('app:stats:nightly')
    ->onOneServer()
    ->name('stats-nightly')
    ->dailyAt('03:48')
    ->withoutOverlapping(60)
    ->runInBackground();

// The hourly counts past 100 days (docs/growth-compare-plan.md): the daily counts stay.
Schedule::command('app:counts:prune-hours')
    ->onOneServer()
    ->name('counts-prune-hours')
    ->dailyAt('03:54')
    ->withoutOverlapping(30);

// Someone whose birth month and year now make them 18 becomes an adult on their own.
Schedule::command('app:accounts:ages')
    ->onOneServer()
    ->name('accounts-ages')
    ->dailyAt('00:21')
    ->withoutOverlapping(30);

// Sentry's cron monitors, only for the jobs config('sentry.cron_monitors') names (the plan allows
// few): each reports a missed or failed run, a no-op without a DSN.
foreach (Schedule::events() as $event) {
    if (in_array($event->description, (array) config('sentry.cron_monitors'), true)) {
        $event->sentryMonitor();
    }
}
