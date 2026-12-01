<?php

declare(strict_types=1);

namespace App\Jobs;

use App\Actions\Counts\RecordCounts;
use App\Mail\Account\WelcomeNextLesson;
use App\Models\EmailSuppression;
use App\Models\User;
use App\Models\UserLearning;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Facades\Mail;

/**
 * A Google or Apple sign-up's one "Your next lesson" (docs/coming-back-plan.md, decision 1), five minutes on: sent only
 * if the account is still there and hasn't already gone on (finished a lesson since it was made: then it doesn't need
 * the nudge), to an address that hasn't bounced. Counted welcome_sent:<provider> when it goes.
 */
final class SendWelcomeNextLesson implements ShouldQueue
{
    use Dispatchable;
    use InteractsWithQueue;
    use Queueable;

    public function __construct(public readonly int $userId, public readonly string $provider, public readonly ?string $country = null) {}

    public function handle(RecordCounts $counts): void
    {
        $user = User::query()->find($this->userId);

        if ($user === null || $user->isSuspended() || ! is_string($user->email) || $user->email === '' || EmailSuppression::isSuppressed($user->email)) {
            return;
        }

        if (self::wentOn($user)) {
            return;
        }

        Mail::to($user->email)->locale($user->preferredLocale())->send(new WelcomeNextLesson($user->id, (string) $user->name));
        $counts->server('welcome_sent:'.$this->provider, true, $this->country);
    }

    /** Whether a lesson was finished after the account was made (a lesson's `at`, the device's time in ms). */
    public static function wentOn(User $user): bool
    {
        $made = ($user->created_at?->getTimestamp() ?? 0) * 1000;
        $lessons = (array) (UserLearning::query()->where('user_id', $user->id)->first()?->progress['lessons'] ?? []);

        foreach ($lessons as $lesson) {
            if (is_array($lesson) && (int) ($lesson['stars'] ?? 0) > 0 && (int) ($lesson['at'] ?? 0) > $made) {
                return true;
            }
        }

        return false;
    }
}
