<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Admin;

use App\Actions\Growth\ComingBack;
use App\Http\Controllers\Controller;
use App\Support\Stats\DigestTables;
use Illuminate\Http\JsonResponse;

/**
 * admin.growth.comingBack: Admin > Growth's Coming back panel (App\Actions\Growth\ComingBack), with the morning digest's
 * own Coming back table for its last day (`week`: the 7 days to it against the 7 before), so both read the same.
 */
final class ComingBackController extends Controller
{
    public function __invoke(ComingBack $comingBack): JsonResponse
    {
        $report = $comingBack->build();

        return response()->json(['data' => [...$report, 'week' => DigestTables::comingBack($report['to'])]]);
    }
}
