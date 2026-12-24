<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Admin;

use App\Actions\Growth\FlightGrowth;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\FlightGrowthRequest;
use App\Http\Resources\Admin\FlightGrowthResource;

/** admin.growth.flights: Admin > Flights, how Fly the Song is doing (App\Actions\Growth\FlightGrowth). */
final class FlightGrowthController extends Controller
{
    public function __invoke(FlightGrowthRequest $request, FlightGrowth $growth): FlightGrowthResource
    {
        return new FlightGrowthResource($growth->build((string) ($request->validated('period') ?? '7d')));
    }
}
