<?php

declare(strict_types=1);

namespace App\Support\Beta;

use App\Models\CourseClip;
use Illuminate\Validation\ValidationException;

/**
 * Asking someone to speak, not only sing: only once the agreement singers accept covers it (config
 * beta.speech_from_version), so nobody records what they haven't agreed to.
 */
final class Speech
{
    public static function agreed(): bool
    {
        $from = config('beta.speech_from_version');

        return is_int($from) && (int) config('beta.agreement_version') >= $from;
    }

    /** @throws ValidationException when this clip is spoken and the agreement doesn't cover it yet */
    public static function ensureAskable(CourseClip $clip, string $field = 'clipId'): void
    {
        if ($clip->spoken() && ! self::agreed()) {
            throw ValidationException::withMessages([$field => __('validation.clip_speech')]);
        }
    }
}
