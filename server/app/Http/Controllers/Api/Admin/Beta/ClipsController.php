<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Admin\Beta;

use App\Actions\Courses\CourseClips;
use App\Http\Controllers\Controller;
use App\Support\Beta\Speech;
use App\Support\Legal\LegalText;
use Illuminate\Http\JsonResponse;

/**
 * admin.beta.clips.list: every course clip from clips.json, with who's recording it and what's
 * published, for Admin, Singers.
 */
final class ClipsController extends Controller
{
    public function __invoke(CourseClips $clips, LegalText $legal): JsonResponse
    {
        return response()->json([
            'data' => $clips->forAdmin(),
            'sessions' => CourseClips::sessions(),
            // Whether anyone can be asked to speak: the agreement covers it.
            'speech' => Speech::agreed(),
            // Blanks left in the agreement a singer is shown, so it isn't sent out by accident.
            'agreementBlanks' => $legal->blanks('beta-agreement'),
        ]);
    }
}
