<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\CreditMode;
use App\Models\Concerns\HasSqid;
use App\Support\Gallery\Gallery;
use Database\Factories\BetaSingerFactory;
use Illuminate\Database\Eloquent\Attributes\UseFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * A singer invited to the beta (docs/beta-singers-plan.md, and Hillel's decision "beta singers have
 * accounts"): the invite link attaches this record to their own account, once. Their credit is
 * that account's name, read when it's shown, unless they chose to stay anonymous.
 *
 * @property int $id
 * @property int|null $user_id
 * @property Carbon|null $accepted_at
 * @property string $name
 * @property string|null $email
 * @property string|null $note
 * @property string $token_hash
 * @property Carbon|null $forgotten_at
 * @property Carbon|null $expires_at
 * @property Carbon|null $revoked_at
 * @property int|null $consent_version
 * @property Carbon|null $consented_at
 * @property int|null $asked_consent_version a volunteer Hillel asked to record: the singers' agreement they accepted for it
 * @property Carbon|null $asked_consented_at when
 * @property int|null $volunteer_consent_version an invited singer who also chooses songs: the volunteers' agreement they accepted for those
 * @property Carbon|null $volunteer_consented_at when
 * @property Carbon|null $ai_licence_offered_at an admin offered them the AI voice licence (docs/ai-voices-build-plan.md, phase 1b)
 * @property CreditMode|null $credit_mode
 * @property bool $credit_links_profile
 * @property int|null $hourly_rate_cents
 * @property bool $volunteer Lend your voice: unpaid, joined by themselves (no invite link)
 * @property Carbon|null $volunteer_blocked_at refused or removed for abuse: can't claim (Lend your voice)
 * @property string|null $currency
 * @property Carbon|null $last_seen_at
 * @property int|null $created_by
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read User|null $user
 */
#[UseFactory(BetaSingerFactory::class)]
final class BetaSinger extends Model
{
    /** @use HasFactory<BetaSingerFactory> */
    use HasFactory;

    use HasSqid;

    protected $fillable = [
        'name',
        'email',
        'note',
        'expires_at',
        'hourly_rate_cents',
        'currency',
    ];

    protected $hidden = [
        'token_hash',
    ];

    protected function casts(): array
    {
        return [
            'expires_at' => 'datetime',
            'revoked_at' => 'datetime',
            'forgotten_at' => 'datetime',
            'accepted_at' => 'datetime',
            'consented_at' => 'datetime',
            'ai_licence_offered_at' => 'datetime',
            'consent_version' => 'integer',
            'asked_consent_version' => 'integer',
            'asked_consented_at' => 'datetime',
            'volunteer_consent_version' => 'integer',
            'volunteer_consented_at' => 'datetime',
            'volunteer' => 'boolean',
            'volunteer_blocked_at' => 'datetime',
            'credit_mode' => CreditMode::class,
            'credit_links_profile' => 'boolean',
            'hourly_rate_cents' => 'integer',
            'last_seen_at' => 'datetime',
        ];
    }

    /**
     * The AI voices they licensed in the app, newest first in AiLicence (a voice withdrawn and licensed again is a new one).
     *
     * @return HasMany<AiVoice, $this>
     */
    public function aiVoices(): HasMany
    {
        return $this->hasMany(AiVoice::class);
    }

    /**
     * @return HasMany<BetaAssignment, $this>
     */
    public function assignments(): HasMany
    {
        return $this->hasMany(BetaAssignment::class);
    }

    /**
     * The agreement this singer must have accepted: the beta agreement, or a volunteer's own.
     */
    public function agreementVersion(): int
    {
        return (int) config($this->volunteer ? 'beta.volunteer_agreement_version' : 'beta.agreement_version');
    }

    /**
     * A volunteer Hillel asked to record something (anyone can be, 2026-12-07): they accept the singers' agreement for it,
     * kept apart from the volunteers' own, whose version numbers mean another text.
     */
    public function asked(): bool
    {
        return $this->volunteer && $this->assignments()->whereNotNull('asked_at')->exists();
    }

    /**
     * Did they choose this themselves (unpaid, the volunteers' agreement), or did Hillel ask for it (the singers')? A
     * volunteer's is their own unless it was asked for; an invited singer's was asked for unless it's marked as chosen.
     */
    public function chose(BetaAssignment $assignment): bool
    {
        return $this->volunteer ? $assignment->asked_at === null : $assignment->chosen_at !== null;
    }

    /** Has this singer agreed to what this assignment is under? */
    public function agreedFor(BetaAssignment $assignment): bool
    {
        if ($this->chose($assignment)) {
            return $this->agreedToVolunteer();
        }

        return $this->volunteer
            ? $this->asked_consented_at !== null && $this->asked_consent_version === (int) config('beta.agreement_version')
            : $this->hasConsented($this->agreementVersion());
    }

    /** Have they accepted the volunteers' agreement as it is now: a volunteer's own, or an invited singer's, kept apart? */
    public function agreedToVolunteer(): bool
    {
        $version = (int) config('beta.volunteer_agreement_version');

        return $this->volunteer ? $this->hasConsented($version) : $this->volunteer_consented_at !== null && $this->volunteer_consent_version === $version;
    }

    /**
     * The agreement to show them next, and what they've accepted of it: the singers' one for a volunteer who's been asked.
     *
     * @return array{version: int|null, acceptedAt: string|null, current: int}
     */
    public function agreement(): array
    {
        $asked = $this->asked();
        $at = $asked ? $this->asked_consented_at : $this->consented_at;

        return [
            'version' => $asked ? $this->asked_consent_version : $this->consent_version,
            'acceptedAt' => $at?->utc()->toIso8601ZuluString(),
            'current' => $asked ? (int) config('beta.agreement_version') : $this->agreementVersion(),
        ];
    }

    public function hasConsented(int $version): bool
    {
        return $this->consented_at !== null && $this->consent_version === $version;
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * The credit learners see: the account's name as it is now, or null for anonymous (and
     * before consent, or once the account is gone). Needs `user` loaded.
     */
    public function credit(): ?string
    {
        $name = $this->user !== null ? trim($this->user->name) : '';

        return $this->credit_mode === CreditMode::Name && $name !== '' ? $name : null;
    }

    /**
     * Their profile's handle, for the credit to link to: only when credited by name, they chose to
     * link it, their profile is public (an adult who chose to), and profiles are open (the
     * gallery). Needs `user` loaded.
     */
    public function creditHandle(): ?string
    {
        return $this->credit() !== null && (bool) ($this->getAttributes()['credit_links_profile'] ?? false) && $this->user !== null
            && Gallery::hasPublicProfile($this->user) && app(Gallery::class)->isOpen() ? $this->user->handle : null;
    }

    /**
     * Still a singer: not revoked, not forgotten.
     */
    public function isLive(): bool
    {
        return $this->revoked_at === null && $this->forgotten_at === null;
    }

    /**
     * The invite can still be accepted.
     */
    public function inviteOpen(): bool
    {
        return $this->user_id === null && $this->isLive() && ($this->expires_at === null || $this->expires_at->isFuture());
    }
}
