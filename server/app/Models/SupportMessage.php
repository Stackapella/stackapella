<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\HasSqid;
use Database\Factories\SupportMessageFactory;
use Illuminate\Database\Eloquent\Attributes\UseFactory;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * A "Contact us" or "Send diagnostics" message in the admin inbox (docs/operations-plan.md,
 * "Support"), with the app's context when the person chose to include it, or a beta singer's note
 * (docs/feedback-plan.md).
 *
 * @property int $id
 * @property int|null $user_id
 * @property string|null $email
 * @property string $category
 * @property string|null $moment
 * @property string $body
 * @property array<string, mixed>|null $context
 * @property string $status
 * @property bool $maybe_spam
 * @property string|null $ip_hash
 * @property Carbon|null $answered_at
 * @property Carbon|null $closed_at
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read User|null $user
 * @property-read Collection<int, SupportReply> $replies
 */
#[UseFactory(SupportMessageFactory::class)]
final class SupportMessage extends Model
{
    /**
     * Kept two years after the last word on it (a reply, or a change of status), then deleted.
     */
    public const KEEP_MONTHS = 24;

    /** @use HasFactory<SupportMessageFactory> */
    use HasFactory;

    use HasSqid;

    /** What a message is about; `plans` is buying a choir or class plan (2026-11-30: the directors' and teachers' pages link to it). */
    public const CATEGORIES = ['account', 'payments', 'recording', 'coaching', 'other', 'diagnostics', 'bug', 'idea', 'plans'];

    /** A beta singer's note (beta.feedback.create, "Tell us"), with the template, part and beat it's about. */
    public const BETA = 'beta';

    /** Where Contact us was opened from (docs/feedback-plan.md). */
    public const MOMENTS = ['settings', 'help', 'error', 'choir_ask', 'mic', 'own_choir', 'boot', 'site_404'];

    /**
     * An answer to Home's one question (Hillel, 2026-12-06), never the contact form's: a moment of its own, with the
     * question's key in context. It's read, but nobody waits on it: left out of the waiting and overdue counts.
     */
    public const HOME = 'home';

    /**
     * Home's questions (words: ops.home_question): back after a week away, back in the first week, a regular. Changed
     * words need a new key, so an older answer keeps the question it was given to.
     */
    public const QUESTIONS = ['away', 'firstWeek', 'regular'];

    /** The choir ask's chips: a voice sounds strange, out of time, wrong notes, something else. */
    public const CHOIR_ISSUES = ['voice', 'timing', 'notes', 'other'];

    /** A director's learning tracks request (groups.tracks.create), never from the contact form. */
    public const TRACKS = 'tracks';

    public const OPEN = 'open';

    public const ANSWERED = 'answered';

    public const CLOSED = 'closed';

    protected $fillable = ['category', 'moment', 'body', 'context', 'email'];

    protected function casts(): array
    {
        return [
            'context' => 'array',
            'maybe_spam' => 'boolean',
            'answered_at' => 'datetime',
            'closed_at' => 'datetime',
        ];
    }

    /**
     * The question Home asked, for an answer from Home: its key and its words.
     *
     * @return array{key: string, text: string}|null
     */
    public function homeQuestion(): ?array
    {
        $key = $this->moment === self::HOME ? ($this->context['question'] ?? null) : null;

        return is_string($key) && in_array($key, self::QUESTIONS, true) ? ['key' => $key, 'text' => (string) __('ops.home_question.'.$key)] : null;
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * @return HasMany<SupportReply, $this>
     */
    public function replies(): HasMany
    {
        return $this->hasMany(SupportReply::class);
    }
}
