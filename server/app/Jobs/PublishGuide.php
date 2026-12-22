<?php

declare(strict_types=1);

namespace App\Jobs;

use App\Actions\Counts\RecordCounts;
use App\Enums\SubmissionStatus;
use App\Models\BetaSinger;
use App\Models\BetaSubmission;
use App\Models\CourseClip;
use App\Models\TemplateGuide;
use App\Models\TemplateVersion;
use App\Services\Audio\Ffmpeg;
use App\Services\DigitalOcean\CdnPurge;
use App\Support\AiVoices\AiGuides;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/**
 * An accepted take becomes a guide: Hillel's nudge applied (the device already removed its latency,
 * so frame 0 of the take is beat 0), the trims and 10 ms fades, the gain (levelled to about -20 dBFS), as an AAC on the CDN at an immutable key. The
 * guide's frame 0 sits offsetFrames after the template's beat 0 (contract/api.md, "A take's
 * timing"). Safe to run again: a take already published isn't published twice.
 */
final class PublishGuide implements ShouldQueue
{
    use Dispatchable;
    use InteractsWithQueue;
    use Queueable;

    public int $tries = 3;

    /** @var list<int> */
    public array $backoff = [30, 120];

    public int $timeout = 300;

    public function __construct(public readonly int $submissionId, public readonly bool $makeDefault = true)
    {
        $this->onQueue('long');
    }

    public function handle(Ffmpeg $ffmpeg): void
    {
        $submission = BetaSubmission::query()->find($this->submissionId);

        if ($submission === null || $submission->status !== SubmissionStatus::Accepted) {
            return;
        }

        // Sung in another key than the song's: never its voice, however it came here (a song's real voices play in its own
        // key only). Every way to a guide passes through this job.
        if (! $submission->assignment->inSongKey()) {
            return;
        }

        // A course clip, not a song's part: published to its slot instead.
        if ($submission->assignment->course_clip_id !== null) {
            $this->publishClip($ffmpeg, $submission);

            return;
        }

        // Published again (new trims): the take's old guide is replaced, keeping its place as the
        // default if it had it.
        $previous = TemplateGuide::query()->where('beta_submission_id', $submission->id)->first();

        $rate = $submission->sample_rate;
        $out = sys_get_temp_dir().'/guide-'.Str::lower(Str::random(16)).'.m4a';

        try {
            ['from' => $from, 'to' => $to, 'offsetFrames' => $offsetFrames] = $this->encode($ffmpeg, $submission, $out);

            $key = 'guides/'.Str::lower(Str::random(32)).'.m4a';
            Storage::disk('media')->put($key, (string) file_get_contents($out), ['visibility' => 'public', 'ContentType' => 'audio/mp4', 'CacheControl' => 'public, max-age=31536000, immutable']);

            $published = DB::transaction(function () use ($submission, $key, $rate, $from, $to, $offsetFrames, $previous): bool {
                // Forgotten meanwhile (the singer asked to be removed): nothing is published.
                $singer = BetaSinger::query()->whereKey($submission->assignment->beta_singer_id)->lockForUpdate()->first();

                if ($singer === null || $singer->forgotten_at !== null) {
                    return false;
                }

                // A real voice for the part: its AI stand-in goes at once (docs/ai-voices-build-plan.md), first, as a part has
                // one default (template_guides.default_slot) and the AI one holds it.
                if ($submission->template_version_id !== null && $submission->part_key !== null) {
                    AiGuides::retireForPart($submission->template_version_id, $submission->part_key);
                }

                $wasDefault = $previous !== null && $previous->is_default;
                // A republish keeps when Hillel chose this voice; choosing it now is a new choice.
                $defaultedAt = $this->makeDefault ? now() : $previous?->defaulted_at;
                $previous?->delete();

                $hasDefault = TemplateGuide::query()->where('template_version_id', $submission->template_version_id)->where('part_key', $submission->part_key)->where('is_default', true)->lockForUpdate()->exists();
                $isDefault = $this->makeDefault || $wasDefault || ! $hasDefault;

                if ($isDefault) {
                    TemplateGuide::query()->where('template_version_id', $submission->template_version_id)->where('part_key', $submission->part_key)->update(['is_default' => false]);
                }

                $guide = new TemplateGuide(['part_key' => $submission->part_key]);
                $guide->forceFill([
                    'template_version_id' => $submission->template_version_id,
                    'beta_submission_id' => $submission->id,
                    'is_default' => $isDefault,
                    'defaulted_at' => $defaultedAt,
                    'media_key' => $key,
                    'sample_rate' => $rate,
                    'frames' => max(1, $to - $from),
                    'offset_frames' => $offsetFrames,
                    'gain' => 1,
                    'kbps' => (int) config('beta.guide_kbps'),
                    'published_at' => now(),
                ])->save();

                $submission->forceFill(['publish_status' => 'published'])->save();

                return true;
            });

            if (! $published) {
                Storage::disk('media')->delete($key);

                return;
            }

            if ($previous !== null) {
                app(CdnPurge::class)->forget([$previous->media_key]);
                Storage::disk('media')->delete($previous->media_key);
            }
            // A guide published, for the recording ladder (anonymous; a republish with new trims isn't a new one).
            if ($previous === null) {
                app(RecordCounts::class)->server('guide_published', true, null);
            }
        } finally {
            @unlink($out);
        }
    }

    /**
     * The take cut, levelled and encoded as its guide into `$out` (at beta.guide_kbps): Hillel's nudge applied, the trims,
     * the breaths a carried version silences. Also what ReencodeGuide re-encodes a published guide with, so the same take
     * gives the same guide, sample for sample, at another bitrate.
     *
     * @return array{from: int, to: int, offsetFrames: int}
     */
    public function encode(Ffmpeg $ffmpeg, BetaSubmission $submission, string $out): array
    {
        $rate = $submission->sample_rate;
        $ms = static fn (int|float $milliseconds): int => (int) round($milliseconds * $rate / 1000);

        // The song time where the guide starts (after the trimmed start), and the take's sample that
        // sounds then. Frame 0 of the take is beat 0; a positive nudge plays it later.
        $startTime = $ms($submission->trim_start_ms);
        $from = $startTime - $ms($submission->offset_ms);
        $offsetFrames = $startTime;

        if ($from < 0) {
            $offsetFrames += -$from;
            $from = 0;
        }

        $to = $submission->frames - $ms($submission->trim_end_ms);
        $target = (float) config('beta.guide_rms_dbfs');
        $level = $submission->loudness_dbfs !== null ? $target - (float) $submission->loudness_dbfs : 0.0;
        $gain = max(-24.0, min(24.0, $level + (float) $submission->gain_db));

        // Never louder than the take's loudest sample allows: at most -2 dBFS after the gain, which
        // leaves room for the AAC encoder's overshoot (about 0.7 dB on a pure tone).
        if ($submission->peak_dbfs !== null) {
            $gain = min($gain, -2.0 - (float) $submission->peak_dbfs);
        }

        $in = (string) tempnam(sys_get_temp_dir(), 'master');
        file_put_contents($in, Storage::disk('private')->readStream($submission->master_key));

        try {
            $ffmpeg->encodeGuide($in, $out, $rate, $from, max($from + 1, $to), $gain, mutes: $this->mutes($submission, $rate, $offsetFrames, max(1, $to - $from)));
        } finally {
            @unlink($in);
        }

        return ['from' => $from, 'to' => $to, 'offsetFrames' => $offsetFrames];
    }

    /**
     * A course clip (CourseClips): trimmed to the voice and levelled to its loudness (clipSpan), then the slot's
     * recording, replacing any earlier one; the singer is credited from their submission.
     */
    private function publishClip(Ffmpeg $ffmpeg, BetaSubmission $submission): void
    {
        $rate = $submission->sample_rate;
        $in = (string) tempnam(sys_get_temp_dir(), 'master');
        $out = sys_get_temp_dir().'/clip-'.Str::lower(Str::random(16)).'.m4a';
        file_put_contents($in, Storage::disk('private')->readStream($submission->master_key));

        try {
            ['from' => $from, 'to' => $to, 'gain' => $gain] = $this->clipSpan($ffmpeg, $in, $submission, CourseClip::query()->find($submission->assignment->course_clip_id));
            $ffmpeg->encodeGuide($in, $out, $rate, $from, max($from + 1, $to), $gain);
            $key = 'clips/'.Str::lower(Str::random(32)).'.m4a';
            Storage::disk('media')->put($key, (string) file_get_contents($out), ['visibility' => 'public', 'ContentType' => 'audio/mp4', 'CacheControl' => 'public, max-age=31536000, immutable']);

            $previous = DB::transaction(function () use ($submission, $key, $rate, $from, $to): ?string {
                $singer = BetaSinger::query()->whereKey($submission->assignment->beta_singer_id)->lockForUpdate()->first();
                $clip = CourseClip::query()->whereKey($submission->assignment->course_clip_id)->lockForUpdate()->first();

                if ($singer === null || $singer->forgotten_at !== null || $clip === null) {
                    return $key;
                }

                $old = $clip->media_key;
                $clip->forceFill(['beta_submission_id' => $submission->id, 'media_key' => $key, 'sample_rate' => $rate, 'frames' => max(1, $to - $from), 'published_at' => now()])->save();
                $submission->forceFill(['publish_status' => 'published'])->save();

                return $old;
            });

            if ($previous === $key) {
                // Nobody's any more (the singer was forgotten as it was made): gone at once.
                app(CdnPurge::class)->forget([$key]);
                Storage::disk('media')->delete($key);
            } elseif ($previous !== null) {
                // Replaced by a better one: the old stays a day, so a learner whose page has its address still hears a voice.
                DeleteMediaFiles::dispatch([$previous])->delay(now()->addDay());
            }
        } finally {
            @unlink($in);
            @unlink($out);
        }
    }

    /** Silence in a take: 40 dB under its loudest sample (between -60 and -30 dBFS), so a quiet room's hiss counts as silence. */
    public static function silenceDb(BetaSubmission $submission): float
    {
        return max(-60.0, min(-30.0, (float) ($submission->peak_dbfs ?? -20.0) - 40.0));
    }

    /**
     * A course clip's frames and gain (docs/human-voice-plan.md, "Even loudness"). Inside Hillel's own trims, it's cut to
     * the voice: 0.2 s before its first sound and 0.35 s after its last. Then it's levelled by perceived loudness (LUFS,
     * measured on what's kept) to its target: speech a little under a lesson's guide notes, singing level with them, or the
     * slot's own (beta.clip_lufs). Hillel's gain is added on top, and the loudest sample stays at -2 dBFS or under. A
     * clip too short to measure that way is levelled by its RMS, as a guide is.
     *
     * @return array{from: int, to: int, gain: float}
     */
    private function clipSpan(Ffmpeg $ffmpeg, string $in, BetaSubmission $submission, ?CourseClip $clip): array
    {
        $rate = $submission->sample_rate;
        $from = (int) round($submission->trim_start_ms * $rate / 1000);
        $to = max($from + 1, $submission->frames - (int) round($submission->trim_end_ms * $rate / 1000));
        $voice = $ffmpeg->voiceSpan($in, $rate, $from, $to, self::silenceDb($submission));

        if ($voice !== null) {
            $from = max($from, $voice['from'] - (int) round((float) config('beta.clip_lead_seconds') * $rate));
            $to = min($to, $voice['to'] + (int) round((float) config('beta.clip_tail_seconds') * $rate));
        }

        $measured = $ffmpeg->loudness($in, $from, max($from + 1, $to));
        $targets = (array) config('beta.clip_lufs');
        $target = (float) ($targets['slots'][$clip?->slot] ?? (($clip?->brief['style'] ?? null) === 'spoken' ? $targets['spoken'] : $targets['sung']));
        $level = match (true) {
            $measured['lufs'] !== null => $target - $measured['lufs'],
            $submission->loudness_dbfs !== null => (float) config('beta.guide_rms_dbfs') - (float) $submission->loudness_dbfs,
            default => 0.0,
        };
        $gain = max(-24.0, min(24.0, $level + (float) $submission->gain_db));
        $peak = $measured['peak'] ?? ($submission->peak_dbfs !== null ? (float) $submission->peak_dbfs : null);

        if ($peak !== null) {
            $gain = min($gain, -2.0 - $peak);
        }

        return ['from' => $from, 'to' => $to, 'gain' => $gain];
    }

    /**
     * Every try failed: the queue shows it, and Hillel can publish it again.
     */
    public function failed(): void
    {
        BetaSubmission::query()->whereKey($this->submissionId)->update(['publish_status' => 'failed']);
    }

    /**
     * A carried take's rests (song beats) as spans of the guide's own seconds: beat 0 is the take's
     * frame 0, and the guide starts at `$offsetFrames` of song time.
     *
     * @return list<array{0: float, 1: float}>
     */
    private function mutes(BetaSubmission $submission, int $rate, int $offsetFrames, int $frames): array
    {
        $rests = array_values(array_filter((array) $submission->rests, 'is_array'));
        $data = TemplateVersion::query()->whereKey($submission->template_version_id)->value('data');
        $tempo = (float) (is_array($data) ? ($data['tempo'] ?? 0) : 0);

        if ($rests === [] || $tempo <= 0) {
            return [];
        }

        $beat = 60 / $tempo;
        $start = $offsetFrames / $rate;
        $end = $frames / $rate;
        $spans = [];

        foreach ($rests as $rest) {
            $from = max(0.0, (float) $rest[0] * $beat - $start);
            $to = min($end, (float) $rest[1] * $beat - $start);

            if ($to > $from) {
                $spans[] = [round($from, 4), round($to, 4)];
            }
        }

        return $spans;
    }
}
