<?php

declare(strict_types=1);

namespace App\Http\Controllers\Public;

use App\Http\Controllers\Controller;
use Illuminate\Http\RedirectResponse;

/**
 * A share video's end card link, /v/<id> (docs/plus-value-plan.md, feature 4): short enough to type from the video,
 * it opens the harmony's page counted as the video's (?ref=share-video).
 */
final class ShareVideoLinkController extends Controller
{
    public function __invoke(string $harmony): RedirectResponse
    {
        return redirect()->to('/h/'.$harmony.'?ref=share-video', 302);
    }
}
