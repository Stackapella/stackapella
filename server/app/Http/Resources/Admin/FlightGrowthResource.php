<?php

declare(strict_types=1);

namespace App\Http\Resources\Admin;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Admin > Flights (contract/schemas/admin.growth.flights.json), as App\Actions\Growth\FlightGrowth builds it.
 *
 * @property array<string, mixed> $resource
 */
final class FlightGrowthResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return $this->resource;
    }
}
