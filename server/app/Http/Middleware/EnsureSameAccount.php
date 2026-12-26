<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Models\User;
use App\Support\Http\ApiError;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Two tabs share one session cookie. When someone else signs in in the second, the first goes on
 * syncing its own person's songs, into the other's account. So the app says whose request it is
 * (X-Account, the account's id), and one for anyone but the signed-in account is refused before it
 * reads or writes anything: 409 another_account (contract/api.md, "Requests"). A request without the
 * header is served as before (an app from before it), and one signed out gets its usual 401. The
 * header is only ever compared: never logged, never kept.
 */
final class EnsureSameAccount
{
    public const HEADER = 'X-Account';

    public function handle(Request $request, Closure $next): Response
    {
        $account = $request->headers->get(self::HEADER);

        if (! is_string($account) || $account === '') {
            return $next($request);
        }

        $user = $request->user();

        if ($user instanceof User && $user->sqid() !== $account) {
            return ApiError::response(409, 'another_account');
        }

        return $next($request);
    }
}
