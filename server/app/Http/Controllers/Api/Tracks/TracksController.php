<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Tracks;

use App\Actions\Tracks\ClaimFreeTrack;
use App\Http\Controllers\Controller;
use App\Http\Requests\Tracks\ClaimTrackRequest;
use App\Models\User;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;

/**
 * tracks.claim: the first song's practice tracks, free with an account.
 */
final class TracksController extends Controller
{
    public function claim(ClaimTrackRequest $request, ClaimFreeTrack $claim, #[CurrentUser] User $user): JsonResponse
    {
        return response()->json(['data' => $claim->handle($user, (string) $request->validated('templateId'), (string) $request->validated('for', 'tracks'))]);
    }
}
