<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Sharing;

use App\Exceptions\Refusal;
use App\Http\Controllers\Controller;
use App\Http\Resources\Sharing\FlightResource;
use App\Support\Sharing\Flight;
use App\Support\Sharing\HarmonyFacts;
use App\Support\Usage\Plans;
use Illuminate\Http\JsonResponse;

/**
 * harmonies.flight: a shared flight for a friend to sing with (docs/fly-replay-plan.md, step 4). Anyone with its link may, and
 * nothing is sent back. Singing together is Plus on the side that starts it, as a shared song is (ManageInvites): the plan is its
 * singer's as the link is opened, so the same link opens again with their Plus, and the friend is never asked for any.
 */
final class FlightsController extends Controller
{
    public function show(string $harmony, Flight $flights, HarmonyFacts $facts, Plans $plans): JsonResponse
    {
        $found = HarmonyFacts::live($harmony);

        if ($found === null || $flights->page($found) === null) {
            throw new Refusal(404, 'not_found');
        }

        if (! $plans->sharedOpen($found->user)) {
            throw new Refusal(403, 'shared_paused', ['flight' => [
                'name' => $facts->sharerName($found),
                'song' => $found->templateVersion?->template->slug,
                'part' => $found->flight['part'] ?? null,
            ]]);
        }

        return (new FlightResource($found))->response();
    }
}
