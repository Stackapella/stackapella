<?php

declare(strict_types=1);

namespace App\Http\Controllers\Calendar;

use App\Http\Controllers\Controller;
use App\Http\Requests\Calendar\TomorrowEntryRequest;
use App\Support\Calendar\TomorrowEntry;
use Illuminate\Http\Response;

/**
 * An email's "Add tomorrow to my calendar" (docs/coming-back-plan.md, decision 2): the entry as a file, made fresh for
 * whoever taps it and kept nowhere. Nothing changes, so a GET.
 */
final class TomorrowEntryController extends Controller
{
    public function __invoke(TomorrowEntryRequest $request): Response
    {
        return response(TomorrowEntry::ics((string) $request->validated('at'), (string) $request->validated('lesson'), (string) $request->validated('tz')), 200, [
            'Content-Type' => 'text/calendar; charset=utf-8',
            'Content-Disposition' => 'attachment; filename="stackapella-tomorrow.ics"',
        ]);
    }
}
