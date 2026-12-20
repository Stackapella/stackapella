<?php

declare(strict_types=1);

namespace App\Http\Requests\Admin\Outreach;

use App\Actions\Outreach\Concerts;
use App\Models\OutreachTarget;
use Closure;

/**
 * Rules the outreach requests share: an organization's fields, and a contact that's an address or
 * a form's web address, published on a page we keep beside it.
 */
final class OutreachRules
{
    /**
     * @return array<string, list<mixed>>
     */
    public static function target(bool $partial): array
    {
        $need = $partial ? 'sometimes' : 'required';

        return [
            'name' => [$need, 'string', 'max:160'],
            'group' => [$need, 'string', 'max:40'],
            'country' => ['sometimes', 'nullable', 'string', 'size:2'],
            'reach' => ['sometimes', 'nullable', 'string', 'max:80'],
            'fit' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'contact' => ['sometimes', 'nullable', 'string', 'max:500', self::contact()],
            'source' => ['sometimes', 'nullable', 'url:https,http', 'max:500', 'required_with:contact'],
            'angle' => [$need, 'string', 'in:'.implode(',', OutreachTarget::ANGLES)],
            'notes' => ['sometimes', 'nullable', 'string', 'max:5000'],
            // Time-sensitive emails: send by (the wording goes stale after), and a follow-up's earliest day.
            'sendBy' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'followUpNotBefore' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'sendNotBefore' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'timingNote' => ['sometimes', 'nullable', 'string', 'max:1000'],
            // What was found about it (marketing's research), each specific with its page.
            'research' => ['sometimes', 'nullable', 'array'],
            'research.note' => ['sometimes', 'nullable', 'string', 'max:5000'],
            'research.links' => ['sometimes', 'array', 'max:10'],
            'research.links.*' => ['url:https,http', 'max:500'],
            // Its upcoming concert (the repertoire angle): the published page, and the pieces it sings as the program
            // names them (the title, and the composer as printed), each with the page that says so; the matcher finds the
            // library song with its reason (Concerts::match), or `song` names one that can be offered.
            'concert' => ['sometimes', 'nullable', 'array:title,date,url,pieces', 'required_array_keys:title,url,pieces'],
            'concert.title' => ['required_with:concert', 'string', 'max:200'],
            'concert.date' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'concert.url' => ['required_with:concert', 'url:https,http', 'max:500'],
            'concert.pieces' => ['required_with:concert', 'array', 'min:1', 'max:'.Concerts::MAX_PIECES],
            'concert.pieces.*.title' => ['required', 'string', 'max:200'],
            'concert.pieces.*.composer' => ['sometimes', 'nullable', 'string', 'max:200'],
            'concert.pieces.*.song' => ['sometimes', 'nullable', 'string', 'max:120', Concerts::rule()],
            'concert.pieces.*.source' => ['required', 'url:https,http', 'max:500'],
        ];
    }

    /**
     * An email address, or an http(s) address of a contact form.
     */
    public static function contact(): Closure
    {
        return static function (string $attribute, mixed $value, Closure $fail): void {
            $value = trim((string) $value);

            if ($value !== '' && filter_var($value, FILTER_VALIDATE_EMAIL) === false && ! (filter_var($value, FILTER_VALIDATE_URL) !== false && preg_match('#^https?://#i', $value) === 1)) {
                $fail(__('outreach.import.bad_contact'));
            }
        };
    }
}
