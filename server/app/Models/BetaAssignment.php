<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\SubmissionStatus;
use App\Models\Concerns\HasSqid;
use App\Support\Templates\SongKey;
use Database\Factories\BetaAssignmentFactory;
use Illuminate\Database\Eloquent\Attributes\UseFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * A part Hillel asked a singer to record: one template's part (in its current version).
 *
 * @property int $id
 * @property int $beta_singer_id
 * @property int|null $template_id
 * @property string|null $part_key
 * @property int $transpose half steps from the song's own key it's asked for in (0: the song's own), set once
 * @property int|null $course_clip_id
 * @property int|null $minutes
 * @property Carbon|null $claimed_at Lend your voice: a volunteer took it themselves
 * @property Carbon|null $asked_at Hillel asked for it (a volunteer needs the singers' agreement for it)
 * @property Carbon|null $chosen_at the singer chose it themselves: unpaid, under the volunteers' agreement
 * @property Carbon|null $expires_at held until then, released if nothing was sent
 * @property Carbon|null $asked_again_at Hillel asked for this part again (the song changed)
 * @property string|null $asked_again_note what he said
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read BetaSinger $singer
 * @property-read Template|null $template
 * @property-read CourseClip|null $clip
 * @property-read BetaSubmission|null $latestSubmission
 */
#[UseFactory(BetaAssignmentFactory::class)]
final class BetaAssignment extends Model
{
    /** @use HasFactory<BetaAssignmentFactory> */
    use HasFactory;

    use HasSqid;

    /** @var array<string, mixed> */
    protected $attributes = [
        'transpose' => 0,
    ];

    protected $fillable = [
        'template_id',
        'part_key',
        'transpose',
        'minutes',
    ];

    protected function casts(): array
    {
        return [
            'transpose' => 'integer',
            'minutes' => 'integer',
            'claimed_at' => 'datetime',
            'asked_at' => 'datetime',
            'chosen_at' => 'datetime',
            'expires_at' => 'datetime',
            'asked_again_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsTo<BetaSinger, $this>
     */
    public function singer(): BelongsTo
    {
        return $this->belongsTo(BetaSinger::class, 'beta_singer_id');
    }

    /**
     * A course clip to record instead of a song's part.
     *
     * @return BelongsTo<CourseClip, $this>
     */
    public function clip(): BelongsTo
    {
        return $this->belongsTo(CourseClip::class, 'course_clip_id');
    }

    /**
     * @return BelongsTo<Template, $this>
     */
    public function template(): BelongsTo
    {
        return $this->belongsTo(Template::class);
    }

    /**
     * @return HasMany<BetaSubmission, $this>
     */
    public function submissions(): HasMany
    {
        return $this->hasMany(BetaSubmission::class);
    }

    /**
     * @return HasOne<BetaSubmission, $this>
     */
    public function latestSubmission(): HasOne
    {
        // A take still uploading (perhaps abandoned) doesn't hide the latest real one.
        return $this->hasOne(BetaSubmission::class)->ofMany(['id' => 'max'], fn ($query) => $query->where('status', '!=', SubmissionStatus::Uploading->value));
    }

    /**
     * Asked for in the song's own key. Only then can a take of it be the song's voice: in any other key it's kept for
     * Hillel (a film, say), and never published, counted as the part's voice, or credited (Hillel, 2026-12-22).
     */
    public function inSongKey(): bool
    {
        return $this->transpose === 0;
    }

    /**
     * The key it's sung in, from the song's own ("G", three half steps lower, is "E").
     */
    public function sungKey(string $songKey): string
    {
        return SongKey::moved($songKey, $this->transpose);
    }

    /**
     * Asked to record this part again, with no take sent since: My parts shows it as a retake.
     */
    public function askedAgain(): bool
    {
        $latest = $this->latestSubmission;

        return $this->asked_again_at !== null && ($latest === null || $latest->created_at === null || $latest->created_at->lte($this->asked_again_at));
    }

    /**
     * Was this answered and closed, and the same part of the song then asked for in another key? The newer one is what's
     * needed now, so the singer's own list leaves this out (Hillel, 2026-12-22); Admin still shows it, and nothing is deleted.
     *
     * Closed is a take not used before the newer one was asked for: that's what tells an old request from one song asked
     * for in several keys together, which all wait for a take. Asked for again since, it comes back.
     *
     * @param  Collection<int, self>  $theirs  the same singer's assignments, their singer and latest take loaded
     */
    public function replacedBy(Collection $theirs): bool
    {
        $latest = $this->latestSubmission;

        if ($this->template_id === null || $latest?->status !== SubmissionStatus::Rejected) {
            return false;
        }

        $closed = $latest->reviewed_at ?? $latest->created_at;

        return $theirs->contains(function (self $other) use ($closed): bool {
            $asked = $other->asked_at ?? $other->created_at;

            return $other->template_id === $this->template_id
                && $other->part_key === $this->part_key
                && $other->transpose !== $this->transpose
                && ! $other->singer->chose($other)
                && $asked !== null
                && $closed?->lt($asked) === true
                && ($this->asked_at ?? $this->created_at)?->lt($asked) === true
                && ! $this->asked_again_at?->gte($asked);
        });
    }

    /**
     * Is a take of this part the default real voice on the template's current version?
     * Needs submissions.guide and template loaded.
     */
    public function isTheVoice(): bool
    {
        foreach ($this->submissions as $submission) {
            $guide = $submission->guide;

            if ($guide !== null && $guide->is_default && $guide->template_version_id === $this->template?->current_version_id) {
                return true;
            }
        }

        return false;
    }
}
