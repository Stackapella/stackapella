<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\School;

use App\Actions\School\BuyClassLicense;
use App\Actions\School\SchoolCodes;
use App\Exceptions\Refusal;
use App\Http\Controllers\Controller;
use App\Http\Requests\School\ClassLicenseCheckoutRequest;
use App\Http\Requests\School\ClassLicenseInvoiceRequest;
use App\Models\SchoolTeacher;
use App\Models\User;
use App\Support\Billing\Withdrawal;
use App\Support\School\ClassLicenses;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;

/**
 * school.licenses.*: a teacher's class licences, bought by card or invoice (docs/class-license-plan.md), behind the
 * class_license switch (404 while it's off). Cancelling and the card are Stripe's billing portal (billing.portal).
 */
final class ClassLicenseController extends Controller
{
    public function index(ClassLicenses $licenses, #[CurrentUser] User $user): JsonResponse
    {
        if (! $licenses->on()) {
            throw new Refusal(404, 'not_found');
        }

        return response()->json(['data' => self::summary($licenses, $user)]);
    }

    public function checkout(ClassLicenseCheckoutRequest $request, BuyClassLicense $buy, #[CurrentUser] User $user): JsonResponse
    {
        $url = $buy->checkout($user, (string) $request->validated('currency'), Withdrawal::country($request), $request->boolean('startNowConsent'));

        return response()->json(['data' => ['url' => $url]], 201);
    }

    public function invoice(ClassLicenseInvoiceRequest $request, BuyClassLicense $buy, ClassLicenses $licenses, #[CurrentUser] User $user): JsonResponse
    {
        $po = $request->validated('po');
        $org = $request->validated('organisation');
        $buy->invoice($user, (string) $request->validated('currency'), Withdrawal::country($request), $request->boolean('startNowConsent'), (string) $request->validated('billingEmail'),
            is_string($po) ? $po : null, $request->address(), is_string($org) && trim($org) !== '' ? trim($org) : null);

        return response()->json(['data' => self::summary($licenses, $user)], 201);
    }

    /**
     * The teacher's licences, what each adds, their allowance with and without them, and each currency's price.
     *
     * @return array<string, mixed>
     */
    private static function summary(ClassLicenses $licenses, User $user): array
    {
        $base = SchoolTeacher::query()->where('user_id', $user->id)->value('seat_allowance');
        $views = array_map(static fn (array $pair): array => $licenses->view($pair[0], $pair[1], true), $licenses->loaded($user));
        $holding = count(array_filter($views, static fn (array $v): bool => ClassLicenses::holdingStatus($v['status'])));
        $licensed = $holding * ClassLicenses::seatsEach();

        return [
            'licences' => $views,
            'holding' => $holding,
            'seatsEach' => ClassLicenses::seatsEach(),
            'seatAllowance' => (int) ($base ?? SchoolTeacher::defaultAllowance()) + $licensed,
            'licensedSeats' => $licensed,
            'seatsTaken' => SchoolCodes::seatsTaken($user->id),
            'approved' => SchoolTeacher::query()->where('user_id', $user->id)->whereNotNull('approved_at')->exists(),
            'prices' => ClassLicenses::prices($user->locale ?: 'en'),
        ];
    }
}
