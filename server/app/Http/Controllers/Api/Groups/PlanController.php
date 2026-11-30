<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Groups;

use App\Actions\Groups\ManagePlan;
use App\Http\Controllers\Controller;
use App\Http\Requests\Groups\PlanCheckoutRequest;
use App\Http\Requests\Groups\PlanInvoiceRequest;
use App\Http\Requests\Groups\PlanUpdateRequest;
use App\Models\User;
use App\Support\Billing\Withdrawal;
use App\Support\Groups\GroupView;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;

/**
 * groups.plan.*: a choir's plan, bought and changed by its director (docs/plus-sales-plan.md section 1). Its services
 * come by the method: a controller is kept between requests, and plans are worked out per request.
 */
final class PlanController extends Controller
{
    public function checkout(PlanCheckoutRequest $request, string $group, ManagePlan $plans, #[CurrentUser] User $user): JsonResponse
    {
        $url = $plans->checkout($user, $group, (string) $request->validated('plan'), (string) $request->validated('currency'), Withdrawal::country($request), $request->boolean('startNowConsent'));

        return response()->json(['data' => ['url' => $url]], 201);
    }

    public function invoice(PlanInvoiceRequest $request, string $group, ManagePlan $plans, GroupView $view, #[CurrentUser] User $user): JsonResponse
    {
        $po = $request->validated('po');
        $invoiced = $plans->invoice($user, $group, (string) $request->validated('plan'), (string) $request->validated('currency'), Withdrawal::country($request), $request->boolean('startNowConsent'), (string) $request->validated('billingEmail'), is_string($po) ? $po : null, $request->address(), is_string($org = $request->validated('organisation')) && trim($org) !== '' ? trim($org) : null);

        return response()->json(['data' => $view->of($invoiced->loadMissing('director'), $user)]);
    }

    public function update(PlanUpdateRequest $request, string $group, ManagePlan $plans, GroupView $view, #[CurrentUser] User $user): JsonResponse
    {
        $updated = $plans->update($user, $group, (string) $request->validated('plan'));

        return response()->json(['data' => $view->of($updated->loadMissing('director'), $user)]);
    }
}
