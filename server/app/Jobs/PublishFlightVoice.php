<?php

declare(strict_types=1);

namespace App\Jobs;

use App\Enums\SubmissionStatus;
use App\Models\BetaSinger;
use App\Models\BetaSubmission;
use App\Models\FlightVoice;
use App\Models\TemplateVersion;
use App\Services\Audio\Ffmpeg;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * An accepted take in another key than its song's becomes that key's voice in Fly the Song: the file a guide's take gets
 * (PublishGuide::encode), on the CDN at an address of its own, in place of the one the key had. Safe to run again.
 */
final class PublishFlightVoice implements ShouldQueue
{
    use Dispatchable;
    use InteractsWithQueue;
    use Queueable;

    public int $tries = 3;

    /** @var list<int> */
    public array $backoff = [30, 120];

    public int $timeout = 300;

    public function __construct(public readonly int $submissionId)
    {
        $this->onQueue('long');
    }

    public function handle(Ffmpeg $ffmpeg): void
    {
        $submission = BetaSubmission::query()->with('assignment')->find($this->submissionId);

        // Taken back while it waited (publish is none again), or never one for the game.
        if ($submission === null || $submission->status !== SubmissionStatus::Accepted || $submission->publish_status !== 'pending' || $submission->assignment->inSongKey()) {
            return;
        }

        $out = sys_get_temp_dir().'/flight-'.Str::lower(Str::random(16)).'.m4a';

        try {
            $cut = (new PublishGuide($submission->id))->encode($ffmpeg, $submission, $out);
            $key = 'flight-voices/'.Str::lower(Str::random(32)).'.m4a';
            Storage::disk('media')->put($key, (string) file_get_contents($out), ['visibility' => 'public', 'ContentType' => 'audio/mp4', 'CacheControl' => 'public, max-age=31536000, immutable']);
            $gone = $this->keep($submission, $key, $cut);

            if ($gone !== []) {
                DeleteMediaFiles::dispatch($gone);
            }
        } finally {
            @unlink($out);
        }
    }

    /**
     * Every try failed: the review page says so, and the button is there again.
     */
    public function failed(): void
    {
        BetaSubmission::query()->whereKey($this->submissionId)->where('publish_status', 'pending')->update(['publish_status' => 'failed']);
    }

    /**
     * The voice in its place; what's replaced (or this one, when it's nobody's any more) comes back to be deleted.
     *
     * @param  array{from: int, to: int, offsetFrames: int}  $cut
     * @return list<string>
     */
    private function keep(BetaSubmission $submission, string $key, array $cut): array
    {
        return DB::transaction(function () use ($submission, $key, $cut): array {
            // Under the singer's lock, as a guide is: forgotten meanwhile, nothing is published.
            $singer = BetaSinger::query()->whereKey($submission->assignment->beta_singer_id)->lockForUpdate()->first();
            // One at a time for a version, so two takes of the same key don't both take its place.
            TemplateVersion::query()->whereKey($submission->template_version_id)->lockForUpdate()->first(['id']);
            $waiting = BetaSubmission::query()->whereKey($submission->id)->where('publish_status', 'pending')->lockForUpdate()->exists();

            if ($singer === null || $singer->forgotten_at !== null || ! $waiting) {
                return [$key];
            }

            $transpose = $submission->assignment->transpose;
            $before = FlightVoice::query()
                ->where(fn ($query) => $query->where('template_version_id', $submission->template_version_id)->where('part_key', $submission->part_key)->where('transpose', $transpose))
                ->orWhere('beta_submission_id', $submission->id)
                ->get();
            FlightVoice::query()->whereKey($before->modelKeys())->delete();
            BetaSubmission::query()->whereKey($before->pluck('beta_submission_id'))->whereKeyNot($submission->id)->update(['publish_status' => 'none']);

            $voice = new FlightVoice(['part_key' => $submission->part_key, 'transpose' => $transpose]);
            $voice->forceFill([
                'template_version_id' => $submission->template_version_id,
                'beta_submission_id' => $submission->id,
                'media_key' => $key,
                'sample_rate' => $submission->sample_rate,
                'frames' => max(1, $cut['to'] - $cut['from']),
                'offset_frames' => $cut['offsetFrames'],
                'published_at' => now(),
            ])->save();
            $submission->forceFill(['publish_status' => 'published'])->save();

            return array_values(array_map(strval(...), $before->pluck('media_key')->all()));
        });
    }
}
