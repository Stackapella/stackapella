<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Beta;

use App\Actions\Courses\CourseClips;
use App\Http\Controllers\Controller;
use App\Http\Middleware\EnsureBetaSinger;
use App\Http\Resources\Beta\BetaPartResource;
use App\Models\BetaAssignment;
use App\Models\TemplateGuide;
use App\Support\Beta\OthersTakes;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;

/**
 * beta.parts.list: My parts.
 */
final class PartsController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $singer = EnsureBetaSinger::singer($request);

        $assignments = BetaAssignment::query()
            ->with(['template.currentVersion', 'template.stagedVersion', 'latestSubmission.templateVersion', 'clip.submission'])
            ->where('beta_singer_id', $singer->id)
            ->orderByDesc('id')
            ->get()
            ->each(static fn (BetaAssignment $a) => $a->setRelation('singer', $singer))
            // Only what's needed now: not an old request whose part was since asked for in another key.
            ->pipe(static fn (Collection $all): Collection => $all->reject(static fn (BetaAssignment $a): bool => $a->replacedBy($all)))
            // Clips first, as they're best recorded: each session in its own order (the beginner course's first), however
            // they were asked for, then any in no session; then the songs' parts, newest first.
            ->pipe(static function (Collection $all): Collection {
                $place = $all->contains(static fn (BetaAssignment $a): bool => $a->clip !== null) ? array_flip(array_merge(...array_column(CourseClips::sessions(), 'clips'))) : [];

                return $all->sortBy(static fn (BetaAssignment $a): array => $a->clip !== null ? [0, $place[$a->clip->slot] ?? PHP_INT_MAX, $a->clip->slot] : [1, 0, '']);
            })
            ->values();

        $guides = TemplateGuide::query()
            ->with(['submission.assignment.singer.user', 'creditUser'])
            ->whereIn('template_version_id', $assignments->map(static fn (BetaAssignment $a): ?int => $a->template?->recordingVersion()?->id)->filter()->unique()->values())
            ->where('is_default', true)
            ->get()
            ->groupBy('template_version_id');

        $others = OthersTakes::for($singer, $assignments);

        return response()->json([
            // A song's real voices sing in its own key: a part asked for in another has none to sing with.
            'data' => $assignments->map(fn (BetaAssignment $assignment): array => (new BetaPartResource($assignment, $assignment->inSongKey() ? $guides->get((int) $assignment->template?->recordingVersion()?->id, collect()) : collect(), $others->with($assignment)))->toArray($request))->values(),
        ]);
    }
}
