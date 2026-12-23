<?php

declare(strict_types=1);

namespace App\Actions\Users;

use App\Exceptions\Refusal;
use App\Models\EmailToken;
use App\Support\Accounts\SignUpCode;
use App\Support\Accounts\VerifiedEmail;
use SensitiveParameter;

/**
 * The code from the sign-up email, typed in the browser that signed up (docs/sign-up-code-plan.md): what the link does
 * there, without leaving the page. The sign-up is found by the browser's secret alone, never by an address.
 *
 * Only someone who typed the right code is ever told anything about it (used, expired). Every other answer comes from the
 * browser's own count of tries, so it's the same for an address that already has an account, which got no code.
 */
final class VerifyByCode
{
    public function __construct(private readonly VerifyEmail $verify) {}

    public function handle(#[SensitiveParameter] string $code, ?string $browserHash): VerifiedEmail
    {
        // No secret, so no code can be right here: the link is the way.
        if ($browserHash === null) {
            throw new Refusal(410, 'code_ended');
        }

        $try = SignUpCode::tryBrowser($browserHash);

        if ($try > SignUpCode::TRIES) {
            throw new Refusal(410, 'code_ended');
        }

        $row = $this->match($code, $browserHash);

        if ($row === null) {
            throw $try === SignUpCode::TRIES ? new Refusal(410, 'code_ended') : new Refusal(422, 'code_wrong', ['triesLeft' => SignUpCode::TRIES - $try]);
        }

        if ($row->used_at === null && $row->expires_at->isPast()) {
            throw new Refusal(410, 'code_ended');
        }

        // Used, by its link or by itself, or its account's address was proven another way since.
        return $this->verify->byCode($row, $browserHash) ?? throw new Refusal(410, 'code_used');
    }

    /** This browser's sign-up with this code, each one's own tries counted first. */
    private function match(#[SensitiveParameter] string $code, string $browserHash): ?EmailToken
    {
        $rows = EmailToken::query()->where('purpose', EmailToken::VERIFY)->where('browser_hash', $browserHash)->orderBy('id')->get();
        $match = null;

        foreach ($rows as $row) {
            $left = SignUpCode::tryCode($row->id, $browserHash) <= SignUpCode::TRIES;

            if (hash_equals(SignUpCode::of($row->token_hash), $code) && $left) {
                $match = $row;
            }
        }

        // None: the same work, so the time taken doesn't tell either.
        if ($rows->isEmpty()) {
            SignUpCode::tryCode(null, $browserHash);
            hash_equals(SignUpCode::of($browserHash), $code);
        }

        return $match;
    }
}
