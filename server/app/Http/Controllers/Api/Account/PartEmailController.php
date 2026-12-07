<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Account;

use App\Exceptions\Refusal;
use App\Http\Controllers\Controller;
use App\Http\Requests\Account\PartEmailRequest;
use App\Models\User;
use App\Support\FirstSong\PartEmails;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;

/**
 * account.partEmail.*: "Email me when my next part is ready" (docs/first-song-plan.md).
 */
final class PartEmailController extends Controller
{
    public function __construct(private readonly PartEmails $emails) {}

    public function show(#[CurrentUser] User $user): JsonResponse
    {
        return response()->json(['data' => $this->emails->view($user)]);
    }

    public function store(PartEmailRequest $request, #[CurrentUser] User $user): JsonResponse
    {
        if ($user->email === null || $user->email_verified_at === null) {
            throw new Refusal(403, 'email_unverified');
        }

        $this->emails->ask($user, $request->song(), $request->sung(), $request->next());

        return response()->json(['data' => $this->emails->view($user)]);
    }

    public function update(PartEmailRequest $request, #[CurrentUser] User $user): Response
    {
        $this->emails->sung($user, $request->song(), $request->sung(), $request->next());

        return response()->noContent();
    }

    public function destroy(#[CurrentUser] User $user): Response
    {
        PartEmails::stop($user);

        return response()->noContent();
    }
}
