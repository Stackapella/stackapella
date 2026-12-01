<?php

declare(strict_types=1);

namespace App\Http\Requests\Calendar;

use App\Support\Calendar\TomorrowEntry;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/** An email's "Add tomorrow to my calendar": the time, the lesson it links to, and the zone the email carried. */
final class TomorrowEntryRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'at' => ['required', Rule::in(array_keys(TomorrowEntry::HOURS))],
            'lesson' => ['required', 'string', 'max:80', 'regex:/^[A-Za-z0-9-]+$/'],
            'tz' => ['required', 'timezone:all'],
        ];
    }
}
