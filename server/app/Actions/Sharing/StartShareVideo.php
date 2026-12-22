<?php

declare(strict_types=1);

namespace App\Actions\Sharing;

use App\Exceptions\Refusal;
use App\Jobs\RenderShareVideo;
use App\Models\Harmony;
use App\Models\ShareVideo;
use App\Support\Trust\Limits;
use App\Support\Usage\Plans;
use Illuminate\Validation\ValidationException;

/**
 * videos.create: Share as a video (docs/more-features-plan.md, feature 4). The harmony must be
 * unlisted (its link is on the end card), ready and not moderated. The same choices again answer
 * the video already made or being made, without counting toward the limit.
 *
 * The grid (docs/plus-value-plan.md, feature 4) is free at 720 x 1280 with a small mark and our end card, up to its free
 * length; its HD size and ending without our card are Plus's, the owner's, as every usage rule.
 */
final class StartShareVideo
{
    public function __construct(private readonly Limits $limits, private readonly Plans $plans) {}

    /**
     * @param  array{startSeconds: float|int, endSeconds: float|int, look?: string|null, words?: bool|null, layout?: string|null, quality?: string|null, mark?: bool|null}  $data
     * @return array{video: ShareVideo, created: bool}
     */
    public function handle(Harmony $harmony, array $data, string $ip): array
    {
        if ($harmony->status !== Harmony::READY) {
            throw new Refusal(409, 'harmony_not_ready');
        }

        if ($harmony->moderation() !== null) {
            throw new Refusal(409, 'harmony_unavailable');
        }

        if ($harmony->visibility !== Harmony::UNLISTED) {
            throw new Refusal(409, 'harmony_private');
        }

        $start = (int) round((float) $data['startSeconds'] * 1000);
        $end = (int) round((float) $data['endSeconds'] * 1000);
        $length = ($end - $start) / 1000;
        $min = (int) config('sharing.videos.min_seconds');
        $max = (int) config('sharing.videos.max_seconds');

        if ($length < $min || $length > $max + 0.05 || $end > (int) round($harmony->durationSeconds() * 1000) + 50) {
            throw ValidationException::withMessages(['endSeconds' => __('validation.video_section', ['min' => $min, 'max' => $max])]);
        }

        $end = min($end, (int) round($harmony->durationSeconds() * 1000));
        $look = $data['look'] ?? 'dark';
        $words = $data['words'] ?? true;
        $layout = $data['layout'] ?? ShareVideo::STRIP;
        $quality = $data['quality'] ?? ShareVideo::STANDARD;
        $mark = $data['mark'] ?? true;

        if ($layout === ShareVideo::GRID) {
            $plus = $this->plans->isPlus($harmony->user);

            if ($quality === ShareVideo::HD && ! $plus) {
                throw new Refusal(403, 'plus_required', ['reason' => 'video_hd']);
            }

            if (! $mark && ! $plus) {
                throw new Refusal(403, 'plus_required', ['reason' => 'video_mark']);
            }

            // The render's cap (one vCPU, one video at a time): a longer section is made up to it, and the answer says so.
            $end = min($end, $start + 1000 * (int) config('sharing.videos.grid.max_seconds_'.($plus ? 'plus' : 'free')));
        }

        $same = ShareVideo::query()
            ->where('harmony_id', $harmony->id)
            ->where('start_ms', $start)->where('end_ms', $end)->where('look', $look)->where('words', $words)
            ->where('layout', $layout)->where('quality', $quality)->where('mark', $mark)
            ->whereIn('status', [ShareVideo::QUEUED, ShareVideo::RENDERING, ShareVideo::READY])
            // One past its 7 days is expired, even before the hourly prune: make it again.
            ->where(fn ($query) => $query->whereNull('expires_at')->orWhere('expires_at', '>', now()))
            ->latest('id')
            ->first();

        if ($same !== null) {
            return ['video' => $same, 'created' => false];
        }

        ShareGate::count($this->limits->attempt('share-videos', $harmony->user, $ip));

        $video = new ShareVideo(['start_ms' => $start, 'end_ms' => $end, 'look' => $look, 'words' => $words, 'layout' => $layout, 'quality' => $quality, 'mark' => $mark]);
        $video->forceFill(['harmony_id' => $harmony->id, 'user_id' => $harmony->user_id, 'status' => ShareVideo::QUEUED, 'progress' => 0])->save();

        RenderShareVideo::dispatch($video->id);

        return ['video' => $video, 'created' => true];
    }
}
