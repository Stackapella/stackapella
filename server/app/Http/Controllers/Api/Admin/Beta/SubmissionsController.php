<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Admin\Beta;

use App\Actions\Beta\ManageFlightVoices;
use App\Actions\Beta\ReviewSubmission;
use App\Enums\SubmissionStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\Beta\AdjustSubmissionRequest;
use App\Http\Requests\Admin\Beta\DecideSubmissionRequest;
use App\Http\Requests\Admin\Beta\ListSubmissionsRequest;
use App\Http\Resources\Admin\BetaSubmissionResource;
use App\Http\Resources\GuideRecording;
use App\Models\BetaSubmission;
use App\Models\TemplateGuide;
use App\Models\User;
use App\Support\Beta\SubmissionGroups;
use App\Support\Http\CursorList;
use App\Support\Ids;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

/**
 * admin.beta.submissions.*: the review queue and Hillel's decisions.
 */
final class SubmissionsController extends Controller
{
    public function index(ListSubmissionsRequest $request): JsonResponse
    {
        $status = $request->validated('status');
        $template = $request->validated('template');
        $part = $request->validated('part');
        $singer = $request->validated('singer');
        $singerId = is_string($singer) ? Ids::decode($singer) : null;

        $page = BetaSubmission::query()
            ->with(BetaSubmissionResource::RELATIONS)
            ->when($status === 'waiting', fn ($query) => $query->whereIn('status', [SubmissionStatus::Submitted->value, SubmissionStatus::InReview->value]))
            ->when(is_string($status) && $status !== 'waiting', fn ($query) => $query->where('status', $status))
            ->when(is_string($template), fn ($query) => $query->whereHas('assignment.template', fn ($q) => $q->where('slug', $template)))
            ->when(is_string($part), fn ($query) => $query->where('part_key', $part))
            // One singer's takes, from the Singers screen ("who did well"); an unknown id finds none.
            ->when(is_string($singer), fn ($query) => $query->whereHas('assignment', fn ($q) => $q->where('beta_singer_id', $singerId ?? 0)))
            ->orderByDesc('id')
            ->cursorPaginate(50);
        $response = CursorList::response($page, BetaSubmissionResource::class, $request);

        // Grouped by song part, for Hillel's compare view (open takes): this page's takes only, each part's guide now.
        if ($request->validated('groupBy') === 'part') {
            $body = (array) $response->getData(true);
            $body['meta']['groups'] = SubmissionGroups::of(collect($page->items()));
            $response->setData($body);
        }

        return $response;
    }

    public function show(BetaSubmission $submission): JsonResponse
    {
        $submission->load(BetaSubmissionResource::RELATIONS);
        $expiresAt = now()->addMinutes(15);
        // No master once it's been pruned (key emptied), or before it ever arrived.
        $master = $submission->master_key === '' || (in_array($submission->status, [SubmissionStatus::Uploading, SubmissionStatus::Failed], true) && ! Storage::disk('private')->exists($submission->master_key))
            ? null
            : [
                'url' => Storage::disk('private')->temporaryUrl($submission->master_key, $expiresAt),
                // The same WAV, saved as a file (a take kept in another key has no other way out).
                'downloadUrl' => Storage::disk('private')->temporaryUrl($submission->master_key, $expiresAt, ['ResponseContentDisposition' => 'attachment; filename="'.self::fileName($submission).'"']),
                'expiresAt' => $expiresAt->utc()->toIso8601ZuluString(),
            ];

        // The other parts' voices sing in the song's own key, so never beside a take in another.
        $others = ! $submission->assignment->inSongKey() ? collect() : TemplateGuide::query()
            ->with(['submission.assignment.singer.user', 'creditUser'])
            ->where('template_version_id', $submission->template_version_id)
            ->where('part_key', '!=', $submission->part_key)
            ->where('is_default', true)
            ->get();

        return response()->json([
            'data' => BetaSubmissionResource::fields($submission),
            'master' => $master,
            'peaks' => $submission->peaks,
            'otherParts' => $others->map(static fn (TemplateGuide $guide): array => GuideRecording::of($guide))->values(),
        ]);
    }

    public function open(BetaSubmission $submission, ReviewSubmission $review): JsonResponse
    {
        return $this->respond($review->open($submission));
    }

    public function adjust(AdjustSubmissionRequest $request, BetaSubmission $submission, ReviewSubmission $review, #[CurrentUser] User $admin): JsonResponse
    {
        /** @var array{offsetMs?: int, trimStartMs?: int, trimEndMs?: int, gainDb?: float|int} $adjust */
        $adjust = $request->validated();

        return $this->respond($review->adjust($submission, $adjust, $admin, $request->ip()));
    }

    public function accept(DecideSubmissionRequest $request, BetaSubmission $submission, ReviewSubmission $review, #[CurrentUser] User $admin): JsonResponse
    {
        $note = $request->validated('notChosenNote');

        return $this->respond($review->accept($submission, $request->boolean('makeDefault', true), $admin, $request->ip(), is_string($note) ? $note : null));
    }

    public function retake(DecideSubmissionRequest $request, BetaSubmission $submission, ReviewSubmission $review, #[CurrentUser] User $admin): JsonResponse
    {
        $beat = $request->validated('beat');

        return $this->respond($review->retake($submission, (string) $request->validated('note'), $beat === null ? null : (float) $beat, $admin, $request->ip()));
    }

    public function reject(DecideSubmissionRequest $request, BetaSubmission $submission, ReviewSubmission $review, #[CurrentUser] User $admin): JsonResponse
    {
        return $this->respond($review->reject($submission, $request->validated('note'), $admin, $request->ip(), $request->boolean('abuse')));
    }

    public function publish(Request $request, BetaSubmission $submission, ReviewSubmission $review, #[CurrentUser] User $admin): JsonResponse
    {
        return $this->respond($review->publish($submission, $admin, $request->ip()));
    }

    public function useInFlight(Request $request, BetaSubmission $submission, ManageFlightVoices $voices, #[CurrentUser] User $admin): JsonResponse
    {
        return $this->respond($voices->use($submission, $admin, $request->ip()));
    }

    public function removeFromFlight(Request $request, BetaSubmission $submission, ManageFlightVoices $voices, #[CurrentUser] User $admin): JsonResponse
    {
        return $this->respond($voices->remove($submission, $admin, $request->ip()));
    }

    /** "amazing-grace-alto-E.wav": the song, the part and the key sung (a sharp spelled out), never the singer. */
    private static function fileName(BetaSubmission $submission): string
    {
        $name = $submission->assignment->template === null
            ? (string) $submission->assignment->clip?->slot
            : implode('-', [$submission->assignment->template->slug, $submission->part_key, str_replace('#', 'sharp', $submission->music_key)]);

        return preg_replace('/[^A-Za-z0-9._-]+/', '-', $name).'.wav';
    }

    private function respond(BetaSubmission $submission): JsonResponse
    {
        return response()->json(['data' => BetaSubmissionResource::fields($submission->refresh()->load(BetaSubmissionResource::RELATIONS))]);
    }
}
