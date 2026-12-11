<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Actions\Boards\Boards;
use App\Actions\Ideas\Ideas;
use App\Actions\Requests\SongRequests;
use App\Actions\Support\SupportInbox;
use App\Enums\SubmissionStatus;
use App\Models\BetaFeedback;
use App\Models\BetaSubmission;
use App\Models\CoachApplication;
use App\Models\EngagementReport;
use App\Models\EsConnection;
use App\Models\ExercisePack;
use App\Models\InvoiceNinjaRecord;
use App\Models\Notice;
use App\Models\Report;
use App\Models\Setting;
use App\Models\SocialPost;
use App\Models\SupportMessage;
use App\Notifications\Admin\OpsAlert;
use App\Support\Admin\Admins;
use App\Support\Ops\Check;
use App\Support\Ops\Readiness;
use App\Support\Stats\DigestTables;
use App\Support\Stats\LaunchGuards;
use App\Support\Stats\NetworkReadiness;
use App\Support\Stats\ReportDay;
use Illuminate\Console\Command;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;

/**
 * Each morning (docs/trust-and-safety-plan.md, "the daily digest"): yesterday in numbers, what's
 * waiting for Hillel, and anything not working. One email, nothing waiting more than a day.
 */
final class OpsDigest extends Command
{
    protected $signature = 'app:digest {--print : Show it instead of emailing it}';

    protected $description = 'Email the admins the daily digest';

    /** The setting holding the report day last sent: one digest a day, whatever runs. */
    public const SENT = 'ops.digest_sent_for';

    public function handle(Readiness $readiness, Admins $admins): int
    {
        // Yesterday in the report's timezone, as Admin's numbers count it.
        $day = ReportDay::now()->subDay()->toDateString();
        $print = (bool) $this->option('print');

        // Hourly: it goes at the first run from 07:00 (report time), once, so a missed hour is caught.
        if (! $print && (ReportDay::now()->hour < 7 || Setting::query()->where('key', self::SENT)->value('value') === $day)) {
            $this->line('Not due.');

            return self::SUCCESS;
        }

        [$from, $to] = [ReportDay::start($day), ReportDay::end($day)];
        // Yesterday against the same day a week before, and where the new visitors came from: two tables at the top.
        $tables = DigestTables::of($day);
        $lines = [];

        $waiting = array_filter([
            'support' => SupportInbox::overdue(),
            // Maybe spam support messages aren't emailed as they come (SupportReceivedEmail): yesterday's, counted here.
            'support_spam' => SupportMessage::query()->where('maybe_spam', true)->whereBetween('created_at', [$from, $to])->count(),
            // Songs people asked for and ideas, as support messages are: those waiting too long.
            'song_requests' => SongRequests::waiting()['late'],
            'ideas' => Ideas::waiting()['late'],
            'appeals' => Notice::query()->whereNotNull('appealed_at')->whereNull('decided_at')->count(),
            'reports' => Report::query()->where('status', Report::OPEN)->count(),
            'applications' => CoachApplication::query()->where('status', CoachApplication::SUBMITTED)->count(),
            'packs' => ExercisePack::query()->where('status', ExercisePack::SUBMITTED)->count(),
            'coaching_reports' => EngagementReport::query()->whereNull('resolved_at')->count(),
            'submissions' => BetaSubmission::query()->whereIn('status', [SubmissionStatus::Submitted->value, SubmissionStatus::InReview->value])->count(),
            'feedback' => BetaFeedback::query()->whereNull('read_at')->count(),
            'posts' => SocialPost::query()->where('status', SocialPost::AWAITING)->count(),
            'boards' => Boards::waiting()->count(),
        ]);

        foreach ($waiting as $what => $count) {
            $lines[] = __('ops.digest.waiting.'.$what, ['count' => $count]);
        }

        $network = NetworkReadiness::changes();

        foreach ($network as $change) {
            $lines[] = $change;
        }

        $failing = array_filter($readiness->run(), static fn (Check $check): bool => $check->status !== Check::PASS);

        foreach ($failing as $check) {
            $lines[] = __('ops.digest.check', ['status' => strtoupper($check->status), 'label' => $check->label, 'message' => $check->message]);
        }

        $failedJobs = DB::table('failed_jobs')->whereBetween('failed_at', [$from, $to])->count();
        $reconnect = EsConnection::query()->where('status', EsConnection::NEEDS_RECONNECT)->count();
        $books = InvoiceNinjaRecord::query()->where('status', InvoiceNinjaRecord::FAILED)->count();

        foreach (array_filter(['failed_jobs' => $failedJobs, 'reconnect' => $reconnect, 'books' => $books]) as $what => $count) {
            $lines[] = __('ops.digest.trouble.'.$what, ['count' => $count]);
        }

        // A launch guard down a fifth: said at the top of the lines too, as its table can be missed.
        if (LaunchGuards::shownOn($day)) {
            foreach (LaunchGuards::check($day) as $guard) {
                if ($guard['verdict'] === 'down') {
                    array_unshift($lines, __('ops.digest.guards.line', ['guard' => __('ops.digest.guards.names.'.$guard['key']), 'piece' => $guard['piece']]));
                }
            }
        }

        if ($lines === []) {
            $lines[] = __('ops.digest.all_clear');
        }

        if ($this->option('print')) {
            foreach ([...array_merge(...array_map(static fn (array $table): array => [...DigestTables::text($table), ''], $tables)), ...$lines] as $line) {
                $this->line($line);
            }

            return self::SUCCESS;
        }

        Readiness::stamp(self::SENT, $day);

        if (($recipients = $admins->all())->isNotEmpty()) {
            Notification::send($recipients, new OpsAlert(__('ops.digest.subject', ['date' => Carbon::parse($day)->format('j M')]), __('ops.digest.title'), $lines, $tables));
        }

        // Said once: only after it's gone (a --print preview keeps them).
        NetworkReadiness::forgetChanges(count($network));

        $this->info('Digest sent ('.count($lines).' lines).');

        return self::SUCCESS;
    }
}
