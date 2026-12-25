<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Templates;

use App\Http\Controllers\Controller;
use App\Http\Requests\Templates\SongOpeningsRequest;
use App\Models\User;
use App\Support\Rights\RightsHere;
use App\Support\Templates\SongOpenings;
use Illuminate\Http\JsonResponse;

/**
 * templates.openings: how a few songs open, for the app's song tiles in view. For anyone; a song with no opening here is
 * left out, whatever the reason.
 */
final class SongOpeningsController extends Controller
{
    public function __invoke(SongOpeningsRequest $request, SongOpenings $openings): JsonResponse
    {
        $user = $request->user();
        $everything = $user instanceof User && ($user->is_admin || $user->is_editor);

        return response()->json(['data' => $openings->of($request->songs(), RightsHere::country($request), $everything)]);
    }
}
