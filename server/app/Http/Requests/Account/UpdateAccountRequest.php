<?php

declare(strict_types=1);

namespace App\Http\Requests\Account;

use App\Models\User;
use App\Rules\AvailableHandle;
use App\Rules\NoLinks;
use App\Rules\OneLine;
use App\Support\Accounts\Age;
use App\Support\Languages\Languages;
use App\Support\Mail\MailKinds;
use App\Support\Mail\MailPreferences;
use App\Support\Mail\NewsEmails;
use App\Support\Push\AppPushes;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * account.update: any of the profile's fields. No links in names, handles or bios.
 */
final class UpdateAccountRequest extends FormRequest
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
        $user = $this->user();

        return [
            'name' => ['sometimes', 'required', 'string', 'max:80', new NoLinks, new OneLine],
            'handle' => ['sometimes', 'required', 'string', new AvailableHandle($user instanceof User ? $user : null)],
            'bio' => ['sometimes', 'nullable', 'string', 'max:300', new NoLinks],
            'locale' => ['sometimes', 'required', 'string', Rule::in(Languages::ALL)],
            'timezone' => ['sometimes', 'nullable', 'string', 'timezone:all'],
            'xHandle' => ['sometimes', 'nullable', 'string', 'regex:/^[A-Za-z0-9_]{1,15}$/'],
            'blueskyHandle' => ['sometimes', 'nullable', 'string', 'max:253', 'regex:/^[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/'],
            'heardFrom' => ['sometimes', 'nullable', Rule::in(['search', 'friend', 'choir', 'reddit', 'tiktok', 'instagram', 'youtube', 'app_store', 'teacher', 'other'])],
            // The old "13 or over" is gone: when they were born is the only age answer.
            'ageConfirmed' => ['prohibited'],
            // When they were born (month and year), once (Age).
            'birthMonth' => ['sometimes', 'required_with:birthYear', 'integer', 'between:1,12'],
            'birthYear' => ['sometimes', 'required_with:birthMonth', 'integer', 'min:'.Age::EARLIEST_YEAR, 'max:'.now()->year],
            'publicProfile' => ['sometimes', 'boolean'],
            // The AI features setting (docs/ai-optional-plan.md v2): chosen, never unset, and where (Settings by default).
            'aiFeatures' => ['sometimes', 'boolean'],
            // hide: "Hide AI for good" (2026-11-26), only with aiFeatures false.
            'aiFeaturesSource' => ['sometimes', 'in:card,settings,ai-singing,hide',
                function (string $attribute, mixed $value, \Closure $fail): void {
                    if ($value === 'hide' && $this->input('aiFeatures') !== false) {
                        $fail('Hiding AI turns it off.');
                    }
                },
            ],
            // Email me when my choir is ready (the choir wait, 2026-11-24).
            'choirEmail' => ['sometimes', 'boolean'],
            // The Plus badge on their shared songs' pages, and trying new features early (on needs Plus: UpdateProfile).
            'showPlusBadge' => ['sometimes', 'boolean'],
            'earlyAccess' => ['sometimes', 'boolean'],
            // Hide profile: shown to others as "Anonymous" (docs/hide-profile-plan.md).
            'hideProfile' => ['sometimes', 'boolean'],
            // Initials on the boards: three letters, none on the blocked list.
            'initials' => ['sometimes', 'nullable', 'string', 'regex:/^[A-Za-z]{3}$/', function (string $attribute, mixed $value, \Closure $fail): void {
                if (is_string($value) && in_array(strtoupper($value), (array) config('initials.blocked'), true)) {
                    $fail(__('validation.initials_blocked'));
                }
            }],
            'boardsName' => ['sometimes', 'in:name,initials'],
            // Ideas: whether the writer hears of new voices by email (the bell either way).
            'ideaEmails' => ['sometimes', 'boolean'],
            // Which emails come (Hillel, 2026-12-06): any of signIn, lessons, choir, ideas, billing, notices.
            'emails' => ['sometimes', 'array:'.implode(',', array_map(MailPreferences::field(...), MailKinds::OFFABLE))],
            'emails.*' => ['boolean'],
            // News by email (App\Support\Mail\NewsEmails): a yes names the wording it was given to, and where.
            'newsEmails' => ['sometimes', 'array:on,wording,place,closed'],
            'newsEmails.closed' => ['sometimes', 'boolean', 'declined_if:newsEmails.on,true'], // with on: false, the question closed without an answer
            'newsEmails.on' => ['required_with:newsEmails', 'boolean'],
            'newsEmails.wording' => ['required_if_accepted:newsEmails.on', 'string', Rule::in(array_keys(NewsEmails::WORDINGS))],
            'newsEmails.place' => ['required_if_accepted:newsEmails.on', 'string', Rule::in(NewsEmails::PLACES)],
            // Push to the apps: which of the bell's kinds, and quiet hours in their time zone.
            'pushTypes' => ['sometimes', 'array:'.implode(',', AppPushes::KINDS)],
            'pushTypes.*' => ['boolean'],
            'quietHours' => ['sometimes', 'nullable', 'array:start,end', 'required_array_keys:start,end'],
            'quietHours.start' => ['required_with:quietHours', 'date_format:H:i'],
            'quietHours.end' => ['required_with:quietHours', 'date_format:H:i'],
            // The theme picker (docs/decisions.md, "themes"): either or both.
            // Breadth: features tried on this device, each with the day first used; merged with the account's own.
            'tried' => ['sometimes', 'array', 'array:'.implode(',', (array) config('counts.features'))],
            'tried.*' => ['date_format:Y-m-d'],
            // Play along's I play (docs/play-along-plan.md): an instrument and left-handed, or null for just singing.
            'play' => ['sometimes', 'nullable', 'array:instrument,leftHanded'],
            'play.instrument' => ['required_with:play', 'in:'.implode(',', User::PLAY_INSTRUMENTS)],
            'play.leftHanded' => ['sometimes', 'boolean'],
            // The device's own arrival day: the account keeps the earliest (a day in any zone may run one ahead of ours).
            // Only ever true: the name was asked once (saved or skipped), never asked again.
            'nameAsked' => ['sometimes', 'accepted'],
            'firstDay' => ['sometimes', 'date_format:Y-m-d', 'after_or_equal:2026-01-01', 'before_or_equal:'.now()->addDay()->toDateString()],
            'appearance' => ['sometimes', 'array:mode,colour,accent,customAccent,skin,rewards'],
            'appearance.mode' => ['sometimes', 'string', Rule::in(User::APPEARANCE_MODES)],
            'appearance.colour' => ['sometimes', 'nullable', 'string', Rule::in(User::APPEARANCE_COLOURS)],
            'appearance.accent' => ['sometimes', 'nullable', 'string', Rule::in(User::APPEARANCE_ACCENTS)],
            // Their own accent (#rrggbb), with accent "custom"; the app fits it to each theme.
            'appearance.customAccent' => ['sometimes', 'nullable', 'string', 'regex:/^#[0-9a-fA-F]{6}$/'],
            // An older app's game or serious: kept, and read by nothing since 2026-12-24 (docs/one-look-plan.md).
            'appearance.skin' => ['sometimes', 'string', Rule::in(User::APPEARANCE_SKINS)],
            // Stars and badges, on or off (Settings); null until chosen.
            'appearance.rewards' => ['sometimes', 'nullable', 'boolean'],
        ];
    }
}
