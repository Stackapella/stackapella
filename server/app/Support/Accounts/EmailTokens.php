<?php

declare(strict_types=1);

namespace App\Support\Accounts;

use App\Exceptions\Refusal;
use App\Models\EmailToken;
use App\Models\User;
use App\Support\Admin\IntendedUrl;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * The links in our emails: a random token, kept only as a hash, that works once before it expires
 * (a 410 link_expired otherwise, used or not, so a link can't be told apart from one never made).
 */
final class EmailTokens
{
    /**
     * @return string the token to put in the link
     */
    public function issue(User $user, string $purpose, string $email, int $hours, bool $onlyNewest = true, ?string $browserHash = null, ?string $intended = null): string
    {
        // Only the newest link of each kind works (but every undo link keeps working: ChangeEmail).
        if ($onlyNewest) {
            EmailToken::query()->where('user_id', $user->id)->where('purpose', $purpose)->whereNull('used_at')->delete();
        }

        $token = Str::random(48);
        $row = new EmailToken(['purpose' => $purpose, 'email' => strtolower($email), 'expires_at' => now()->addHours($hours)]);
        // Where its link lands next (a verification link: the sign-up's lesson), checked now so no one can change it after.
        $path = $intended === null ? '/' : IntendedUrl::app($intended);
        $row->forceFill(['user_id' => $user->id, 'token_hash' => hash('sha256', $token), 'browser_hash' => $browserHash, 'intended' => $path === '/' ? null : $path])->save();

        return $token;
    }

    /** A token that would still redeem, without using it: for the confirm step. */
    public function peek(string $token, string $purpose): ?EmailToken
    {
        $row = EmailToken::query()->with('user')->where('token_hash', hash('sha256', $token))->where('purpose', $purpose)->first();

        return $row !== null && $row->used_at === null && $row->expires_at->isFuture() ? $row : null;
    }

    /**
     * Use a token up, or refuse it.
     */
    public function redeem(string $token, string $purpose): EmailToken
    {
        return $this->useOnce(EmailToken::query()->where('token_hash', hash('sha256', $token))->where('purpose', $purpose)) ?? throw new Refusal(410, 'link_expired');
    }

    /**
     * The same for a token already found (the sign-up code's), or null when it's used, expired or gone by now: the link and
     * its code are one row, so either one ends the other.
     */
    public function redeemRow(EmailToken $found): ?EmailToken
    {
        return $this->useOnce(EmailToken::query()->whereKey($found->id));
    }

    /** @param Builder<EmailToken> $query */
    private function useOnce(Builder $query): ?EmailToken
    {
        return DB::transaction(function () use ($query): ?EmailToken {
            $row = $query->with('user')->lockForUpdate()->first();

            if ($row === null || $row->used_at !== null || $row->expires_at->isPast()) {
                return null;
            }

            $row->forceFill(['used_at' => now()])->save();

            return $row;
        });
    }
}
