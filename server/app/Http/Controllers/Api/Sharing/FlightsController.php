<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Sharing;

use App\Exceptions\Refusal;
use App\Http\Controllers\Controller;
use App\Http\Resources\Sharing\FlightResource;
use App\Support\Sharing\Flight;
use App\Support\Sharing\HarmonyFacts;
use Illuminate\Http\JsonResponse;

/**
 * harmonies.flight: a shared flight for a friend to sing with (docs/fly-replay-plan.md, step 4). Anyone with its link may, and
 * nothing is sent back.
 */
final class FlightsController extends Controller
{
    public function show(string $harmony, Flight $flights): JsonResponse
    {
        $found = HarmonyFacts::live($harmony);

        if ($found === null || $flights->page($found) === null) {
            throw new Refusal(404, 'not_found');
        }

        return (new FlightResource($found))->response();
    }
}
