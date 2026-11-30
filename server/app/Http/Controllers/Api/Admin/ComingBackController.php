<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Admin;

use App\Actions\Growth\ComingBack;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;

/** admin.growth.comingBack: Admin > Growth's Coming back panel (App\Actions\Growth\ComingBack). */
final class ComingBackController extends Controller
{
    public function __invoke(ComingBack $comingBack): JsonResponse
    {
        return response()->json(['data' => $comingBack->build()]);
    }
}
