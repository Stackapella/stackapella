<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Enums\SubmissionStatus;
use App\Jobs\PublishGuide;
use App\Models\AuditLog;
use App\Models\BetaSubmission;
use App\Models\CourseClip;
use App\Services\Audio\Ffmpeg;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Storage;

/**
 * Every published course clip, published again: cut to the voice and levelled by perceived loudness, as PublishGuide now
 * does (docs/human-voice-plan.md, "Even loudness"). A take's own trims and gain were set by hand to do the same, so they
 * go back to none where the voice cut keeps everything they kept (they cut no voice the automatic cut keeps); trims that
 * cut more (a false start, a cough) stay, with their gain. Run once, after the landing; --dry-run says what it would do.
 */
final class RelevelClips extends Command
{
    protected $signature = 'app:clips:relevel {--dry-run : Only say what would change}';

    protected $description = 'Publish the course clips again, cut to the voice and levelled by perceived loudness';

    /** How far inside the automatic cut a hand trim may reach and still count as the same cut, in seconds. */
    private const SLACK = 0.1;

    public function handle(Ffmpeg $ffmpeg): int
    {
        $dry = (bool) $this->option('dry-run');
        $rows = [];

        foreach (CourseClip::query()->whereNotNull('beta_submission_id')->whereNotNull('media_key')->orderBy('slot')->get() as $clip) {
            $submission = BetaSubmission::query()->find($clip->beta_submission_id);

            if ($submission === null || $submission->status !== SubmissionStatus::Accepted) {
                continue;
            }

            $covered = $this->covered($ffmpeg, $submission);
            $rows[] = [$clip->slot, $submission->trim_start_ms, $submission->trim_end_ms, (float) $submission->gain_db, $covered ? 'reset' : 'kept'];

            if ($dry) {
                continue;
            }

            if ($covered) {
                $before = ['trim_start_ms' => $submission->trim_start_ms, 'trim_end_ms' => $submission->trim_end_ms, 'gain_db' => (float) $submission->gain_db];
                $submission->forceFill(['trim_start_ms' => 0, 'trim_end_ms' => 0, 'gain_db' => 0])->save();
                AuditLog::record('beta.adjusted', $submission, null, before: $before, after: ['trim_start_ms' => 0, 'trim_end_ms' => 0, 'gain_db' => 0.0], reason: 'clips relevelled by loudness');
            }

            $submission->forceFill(['publish_status' => 'pending'])->save();
            AuditLog::record('beta.published_again', $submission, null, reason: 'clips relevelled by loudness');
            PublishGuide::dispatch($submission->id, false);
        }

        $this->table(['Slot', 'Trim start ms', 'Trim end ms', 'Gain dB', 'Trims and gain'], $rows);
        $this->info(count($rows).' '.(count($rows) === 1 ? 'clip' : 'clips').($dry ? ' to publish again.' : ' queued to publish again.'));

        return self::SUCCESS;
    }

    /** Whether the take's hand trims cut no voice that the automatic cut keeps. */
    private function covered(Ffmpeg $ffmpeg, BetaSubmission $submission): bool
    {
        $rate = $submission->sample_rate;
        $in = (string) tempnam(sys_get_temp_dir(), 'master');

        try {
            file_put_contents($in, Storage::disk('private')->readStream($submission->master_key));
            $voice = $ffmpeg->voiceSpan($in, $rate, 0, max(1, $submission->frames), PublishGuide::silenceDb($submission));
        } finally {
            @unlink($in);
        }

        if ($voice === null) {
            return false;
        }

        $keepFrom = max(0, $voice['from'] - (int) round((float) config('beta.clip_lead_seconds') * $rate));
        $keepTo = min($submission->frames, $voice['to'] + (int) round((float) config('beta.clip_tail_seconds') * $rate));
        $from = (int) round($submission->trim_start_ms * $rate / 1000);
        $to = $submission->frames - (int) round($submission->trim_end_ms * $rate / 1000);
        $slack = (int) round(self::SLACK * $rate);

        return $from <= $keepFrom + $slack && $to >= $keepTo - $slack;
    }
}
