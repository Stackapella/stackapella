<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Sharing;

use App\Actions\Sharing\ClaimFreeFlightVideo;
use App\Http\Controllers\Controller;
use App\Http\Requests\Sharing\ClaimFlightVideoRequest;
use App\Models\User;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;

/**
 * flightVideos.claim: a flight's video was made, the first one free with an account.
 */
final class FlightVideosController extends Controller
{
    public function claim(ClaimFlightVideoRequest $request, ClaimFreeFlightVideo $claim, #[CurrentUser] User $user): JsonResponse
    {
        return response()->json(['data' => $claim->handle($user, strtolower((string) $request->validated('takeId')))]);
    }
}
