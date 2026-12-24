<?php

declare(strict_types=1);

namespace App\Support\Beta;

use App\Actions\Templates\CarryVoicesOver;
use App\Models\BetaSubmission;
use App\Models\TemplateVersion;

/**
 * Whether a singer's take still fits a song as it is now: sung on this version, or on another one where its own part sings
 * the same. A take in another key than the song's stays on the version it was sung on (CarryVoicesOver), so a new version
 * that only changed another part, or the words, mustn't hide it from the singer recording the next part.
 */
final readonly class SameNotes
{
    public static function in(BetaSubmission $take, ?TemplateVersion $version): bool
    {
        return $version !== null && ($take->template_version_id === $version->id
            || ($take->templateVersion?->template_id === $version->template_id
                && CarryVoicesOver::sameMusic((array) $take->templateVersion->data, (array) $version->data, (string) $take->part_key)));
    }

    /** The same key, whichever octave it was asked for in: F sharp is six half steps up, or six down. */
    public static function sameKey(int $transpose, int $other): bool
    {
        return ($transpose - $other) % 12 === 0;
    }
}
