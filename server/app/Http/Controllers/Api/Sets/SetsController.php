<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Sets;

use App\Actions\Sets\CreateSet;
use App\Actions\Sets\ShowSet;
use App\Http\Controllers\Controller;
use App\Http\Requests\Sets\CreateSetRequest;
use App\Http\Requests\Sets\ShowSetRequest;
use App\Http\Resources\SetResource;
use App\Support\Rights\RightsHere;
use Illuminate\Http\JsonResponse;

/**
 * A director's set link (the set_links switch): sets.create and sets.show.
 */
final class SetsController extends Controller
{
    public function store(CreateSetRequest $request, CreateSet $create): JsonResponse
    {
        /** @var list<array{song: string, part: string|null}> $items */
        $items = $request->validated('items');
        $set = $create->handle($items, RightsHere::country($request), (string) $request->validated('locale', 'en'), $request->user() !== null, is_string($ref = $request->validated('ref')) ? $ref : null);

        return (new SetResource($set))->response()->setStatusCode(201);
    }

    public function show(ShowSetRequest $request, string $code, ShowSet $show): SetResource
    {
        return new SetResource($show->handle($code, RightsHere::country($request), (string) $request->validated('locale', 'en'), $request->user() !== null, $request->validated('for') === 'group' ? null : 'set_opened'));
    }
}
