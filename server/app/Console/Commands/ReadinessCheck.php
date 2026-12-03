<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Models\Setting;
use App\Notifications\Admin\OpsAlert;
use App\Support\Admin\Admins;
use App\Support\Ops\Check;
use App\Support\Ops\Readiness;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Notification;

/**
 * php artisan app:readiness [--json] [--alert]: every check, pass, warn or fail with its fix.
 * --alert (every 10 minutes) emails the admins only when a check changes (a new failure counts).
 */
final class ReadinessCheck extends Command
{
    private const STATE = 'ops.readiness_state';

    /** Worse to better. A new check ranks above all, so arriving is worse (only a new failure is emailed). */
    private const RANK = [Check::FAIL => 0, Check::WARN => 1, Check::PASS => 2];

    private const NEW = 3;

    protected $signature = 'app:readiness {--json} {--alert : Email the admins about checks that changed}';

    protected $description = 'Check that everything Stackapella needs is in place';

    public function handle(Readiness $readiness, Admins $admins): int
    {
        $checks = $readiness->run();

        if ($this->option('alert')) {
            $this->emailChanges($checks, $admins);
        }

        if ($this->option('json')) {
            $this->line((string) json_encode(array_map(static fn (Check $c): array => $c->toArray(), $checks), JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));
        } else {
            $this->table(['Group', 'Check', 'Result', 'Details', 'Fix'], array_map(static fn (Check $c): array => [$c->group, $c->label, strtoupper($c->status), mb_strimwidth($c->message, 0, 90, '...'), $c->fix], $checks));
            $summary = Readiness::summary($checks);
            $this->line("{$summary['pass']} passed, {$summary['warn']} warnings, {$summary['fail']} failed.");
        }

        // On the schedule (--alert) the email is the alarm: a failing check isn't the job failing,
        // so the scheduler and Sentry don't raise it again every ten minutes.
        return Readiness::summary($checks)['fail'] === 0 || $this->option('alert') ? self::SUCCESS : self::FAILURE;
    }

    /**
     * @param  list<Check>  $checks
     */
    private function emailChanges(array $checks, Admins $admins): void
    {
        $before = (array) (Setting::query()->where('key', self::STATE)->first()->value ?? []);
        $state = [];
        $changes = [];

        foreach ($checks as $check) {
            $key = $check->group.'.'.$check->key;
            $state[$key] = $check->status;
            $was = $before[$key] ?? null;

            if ($was !== $check->status && ($was !== null || $check->status === Check::FAIL)) {
                $changes[] = ['label' => $check->label, 'from' => is_string($was) ? $was : null, 'to' => $check->status,
                    'better' => self::RANK[$check->status] > (is_string($was) ? self::RANK[$was] ?? self::NEW : self::NEW), 'message' => $check->message, 'fix' => $check->fix];
            }
        }

        Readiness::stamp(self::STATE, $state);

        if ($changes !== [] && ($to = $admins->all())->isNotEmpty()) {
            // What got worse first: it's what to act on.
            usort($changes, static fn (array $a, array $b): int => $a['better'] <=> $b['better']);
            Notification::send($to, new OpsAlert(self::subject($changes), __('ops.readiness.title'), [], changes: $changes));
            $this->info(count($changes).' changes emailed.');
        }
    }

    /**
     * "Stackapella: a readiness check got worse", "... 2 readiness checks got better", or both counts when both happened.
     *
     * @param  non-empty-list<array{better: bool}>  $changes
     */
    private static function subject(array $changes): string
    {
        $better = count(array_filter($changes, static fn (array $c): bool => $c['better']));
        $worse = count($changes) - $better;

        if ($better > 0 && $worse > 0) {
            return __('ops.readiness.subject_both', ['better' => $better, 'worse' => $worse]);
        }

        return $better > 0 ? trans_choice('ops.readiness.subject_better', $better) : trans_choice('ops.readiness.subject_worse', $worse);
    }
}
