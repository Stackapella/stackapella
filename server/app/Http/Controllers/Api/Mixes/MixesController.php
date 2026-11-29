<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Mixes;

use App\Actions\Mixes\ClaimFreeMix;
use App\Http\Controllers\Controller;
use App\Http\Requests\Mixes\ClaimMixRequest;
use App\Models\User;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;

/**
 * mixes.claim: an own song's mix download, the first few free with an account.
 */
final class MixesController extends Controller
{
    public function claim(ClaimMixRequest $request, ClaimFreeMix $claim, #[CurrentUser] User $user): JsonResponse
    {
        return response()->json(['data' => $claim->handle($user, strtolower((string) $request->validated('projectId')))]);
    }
}
