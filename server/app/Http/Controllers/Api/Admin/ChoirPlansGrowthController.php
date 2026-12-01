<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\ChoirPlansGrowthRequest;
use App\Support\Groups\ChoirPlans;
use App\Support\Stats\DigestTables;
use App\Support\Stats\ReportDay;
use Illuminate\Http\JsonResponse;

/**
 * admin.growth.choirPlans: Admin > Growth's choir plans table, the digest's own (DigestTables::choirPlans): a report day
 * against the same day a week before. Numbers only, nobody named; null while choir_seats is off.
 */
final class ChoirPlansGrowthController extends Controller
{
    public function __invoke(ChoirPlansGrowthRequest $request, ChoirPlans $plans): JsonResponse
    {
        $yesterday = ReportDay::now()->subDay()->toDateString();
        $asked = $request->validated('day');
        $day = is_string($asked) && $asked < $yesterday ? $asked : $yesterday;

        return response()->json(['data' => ['day' => $day, 'table' => $plans->on() ? DigestTables::choirPlans($day) : null]]);
    }
}
