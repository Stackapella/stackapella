<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Admin;

use App\Actions\Growth\FirstWeekGrowth;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\FirstWeekGrowthRequest;
use Illuminate\Http\JsonResponse;

/** admin.growth.firstWeek: Admin > Growth's First week card (App\Actions\Growth\FirstWeekGrowth). */
final class FirstWeekGrowthController extends Controller
{
    public function __invoke(FirstWeekGrowthRequest $request, FirstWeekGrowth $growth): JsonResponse
    {
        return response()->json(['data' => $growth->build((string) ($request->validated('period') ?? '14d'))]);
    }
}
