<?php

declare(strict_types=1);

namespace App\Http\Requests\Account;

use App\Rules\JsonSize;
use Illuminate\Foundation\Http\FormRequest;

/**
 * account.learning.update: the course's progress object, with its version.
 */
final class LearningRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, list<mixed>>
     */
    public function rules(): array
    {
        return [
            'changeId' => ['required', 'uuid'],
            'version' => ['required', 'integer', 'min:0'],
            // The epoch the device's progress is from (0, or none from an older app, before any reset).
            'epoch' => ['sometimes', 'integer', 'min:0'],
            'progress' => ['present', 'array', new JsonSize(256)],
            // A part's plan for a rehearsal date (docs/rehearsal-ready-plan.md): its shape only; the app merges it.
            // I already sing (docs/feature-ideas.md item 3): where the check placed them, kept as sent; its shape only.
            'progress.placed' => ['sometimes', 'nullable', 'array:at,unit,from'],
            'progress.placed.at' => ['required_with:progress.placed', 'integer', 'min:0'],
            'progress.placed.unit' => ['required_with:progress.placed', 'integer', 'min:1', 'max:50'],
            'progress.placed.from' => ['required_with:progress.placed', 'string', 'max:20'],
            // One path (docs/practice-plan.md slice 1): the six weeks' plan, merged by the app (contract/api.md, progress.path).
            'progress.path' => ['sometimes', 'nullable', 'array:round,startedAt,notNowAt,song,phrase,days'],
            'progress.path.round' => ['sometimes', 'integer', 'between:1,50'],
            'progress.path.startedAt' => ['sometimes', 'integer', 'min:0'],
            'progress.path.notNowAt' => ['sometimes', 'nullable', 'integer', 'min:0'],
            // The song `phrase` counts lines of (Amazing Grace's verse first, then the unit's song).
            'progress.path.song' => ['sometimes', 'nullable', 'string', 'max:80'],
            'progress.path.phrase' => ['sometimes', 'integer', 'between:0,999'],
            'progress.path.days' => ['sometimes', 'array', 'list', 'max:60'],
            'progress.path.days.*' => ['array:date,warmUp,lesson,song'],
            'progress.path.days.*.date' => ['required', 'date_format:Y-m-d', 'distinct'],
            'progress.path.days.*.warmUp' => ['sometimes', 'nullable', 'integer', 'min:0'],
            'progress.path.days.*.lesson' => ['sometimes', 'nullable', 'integer', 'min:0'],
            'progress.path.days.*.song' => ['sometimes', 'nullable', 'integer', 'min:0'],
            'progress.rehearsals' => ['sometimes', 'array', 'list', 'max:20'],
            'progress.rehearsals.*' => ['array:songId,partKey,date,madeAt,removedAt,groupId,readyAt,nearlyAt,days'],
            'progress.rehearsals.*.songId' => ['required', 'string', 'max:120'],
            'progress.rehearsals.*.partKey' => ['required', 'string', 'max:40'],
            'progress.rehearsals.*.date' => ['required', 'date_format:Y-m-d'],
            'progress.rehearsals.*.madeAt' => ['required', 'integer', 'min:0'],
            'progress.rehearsals.*.removedAt' => ['sometimes', 'nullable', 'integer', 'min:0'],
            'progress.rehearsals.*.readyAt' => ['sometimes', 'nullable', 'integer', 'min:0'],
            // A later ready check that wasn't ready: the plan goes back to its days (2026-11-24).
            'progress.rehearsals.*.nearlyAt' => ['sometimes', 'nullable', 'integer', 'min:0'],
            'progress.rehearsals.*.groupId' => ['sometimes', 'nullable', 'string', 'max:40'],
            'progress.rehearsals.*.days' => ['required', 'array', 'list', 'max:60'],
            'progress.rehearsals.*.days.*' => ['array:date,phrases,whole,doneAt'],
            'progress.rehearsals.*.days.*.date' => ['required', 'date_format:Y-m-d'],
            'progress.rehearsals.*.days.*.phrases' => ['required', 'array', 'list', 'size:2'],
            'progress.rehearsals.*.days.*.phrases.*' => ['integer', 'min:0', 'max:999'],
            'progress.rehearsals.*.days.*.whole' => ['sometimes', 'boolean'],
            'progress.rehearsals.*.days.*.doneAt' => ['sometimes', 'nullable', 'integer', 'min:0'],
            // The first week's note inside the chord (docs/first-week-plan.md change 2): numbers only, never audio.
            'progress.chordAgain' => ['sometimes', 'array', 'list', 'max:14'],
            'progress.chordAgain.*' => ['array:date,inTuneSeconds,centsOff'],
            'progress.chordAgain.*.date' => ['required', 'date_format:Y-m-d', 'distinct'],
            'progress.chordAgain.*.inTuneSeconds' => ['required', 'numeric', 'between:0,5'],
            'progress.chordAgain.*.centsOff' => ['required', 'numeric', 'between:0,1200'],
            // The range each time it changes (docs/practice-plan.md, "What has to start being kept"): sung or set, never picked.
            'progress.rangeHistory' => ['sometimes', 'array', 'list', 'max:120'],
            'progress.rangeHistory.*' => ['array:date,low,high,how,at'],
            'progress.rangeHistory.*.date' => ['required', 'date_format:Y-m-d', 'distinct'],
            'progress.rangeHistory.*.low' => ['required', 'integer', 'between:0,127', 'lte:progress.rangeHistory.*.high'],
            'progress.rangeHistory.*.high' => ['required', 'integer', 'between:0,127'],
            'progress.rangeHistory.*.how' => ['required', 'string', 'in:measured,chosen'],
            'progress.rangeHistory.*.at' => ['required', 'integer', 'min:0'],
        ];
    }

    /**
     * The progress as sent, whole (the server keeps it as sent): the rules above check its size and the shape of the
     * keys the server knows, while validated('progress') would keep only those keys.
     *
     * @return array<string, mixed>
     */
    public function progress(): array
    {
        $this->validated();

        return (array) $this->input('progress');
    }
}
