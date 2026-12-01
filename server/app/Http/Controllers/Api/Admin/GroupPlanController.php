<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Admin;

use App\Actions\Groups\AdminPlan;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\Groups\AdminPlanRequest;
use App\Http\Requests\Admin\Groups\FoundingInvoiceRequest;
use App\Models\User;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;

/**
 * admin.groups.plan.*: a choir's plan as staff see it, and a plan set by hand (in sudo).
 */
final class GroupPlanController extends Controller
{
    public function show(string $group, AdminPlan $plan): JsonResponse
    {
        return response()->json(['data' => $plan->show($group)]);
    }

    public function update(AdminPlanRequest $request, string $group, AdminPlan $plan, #[CurrentUser] User $admin): JsonResponse
    {
        /** @var array{plan: string, limit?: int|null, until?: string|null, reason: string} $data */
        $data = $request->validated();

        return response()->json(['data' => $plan->update($admin, $group, $data, $request->ip())]);
    }

    public function founding(FoundingInvoiceRequest $request, string $group, AdminPlan $plan, #[CurrentUser] User $admin): JsonResponse
    {
        return response()->json(['data' => $plan->founding($admin, $group, $request->founding(), $request->ip())], 201);
    }
}
