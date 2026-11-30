<?php

declare(strict_types=1);

namespace App\Models;

use App\Enums\OwnChoirStatus;
use App\Models\Concerns\HasSqid;
use App\Support\OwnChoir\ClipTune;
use Database\Factories\OwnChoirRequestFactory;
use Illuminate\Database\Eloquent\Attributes\UseFactory;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Carbon;

/**
 * A song requested in a singer's own voice (track B): their clip (sent to `upload_key`, kept at `clip_key` only until
 * the song finishes), the part they sang along to and where beat 0 falls in it, the renderer's claim, and the parts.
 *
 * @property int $id
 * @property int $user_id
 * @property int|null $template_version_id null once its song is gone for good (the row kept, still counting)
 * @property int|null $own_choir_voice_id the kept voice it's made from (null once that voice is deleted)
 * @property bool $from_voice made from a kept voice rather than a new clip
 * @property string|null $part_key the clip's part: its template's melody
 * @property list<int>|null $clip_guided a guided clip's held notes (its MIDI pitches)
 * @property int|null $clip_template_version_id the template the clip sang (Happy Birthday by default); null: the song's own
 * @property int|null $offset_frames
 * @property int $clip_transpose the clip's tune moved to the singer's first note, in semitones
 * @property bool $guide false: the clip was sung with no headphones (2026-11-23)
 * @property array<string, mixed>|null $sound choir settings' mix (2026-11-23)
 * @property array<string, mixed>|null $sung how it's sung
 * @property bool $remake a remake: its parts replace its song's (parent_request_id) when made
 * @property Carbon|null $hold_until a song the app started by itself waits until then before the renderer may take it
 * @property bool $auto started by the app itself, after the take
 * @property Carbon|null $email_sent_at its one ready or failed email
 * @property string|null $failure_detail why its clip couldn't be used (length, quiet, loud, noisy, edge, short, notes)
 * @property list<array{name: string, value: float}>|null $failure_numbers an unusable clip's measures from the worker, numbers only
 * @property array{gateFailures: list<array{partKey: string, reason: string|null, cents: list<float>}>, partWorst: list<array{partKey: string, cents: list<float>}>}|null $gate_numbers the worker's worst notes, signed cents
 * @property array<string, mixed>|null $lead the song's lead: the whole song sung (take), or a stretch of its clip (fromClip)
 * @property string|null $lead_upload_key the whole song's WAV while it's on its way
 * @property string|null $lead_key the lead, levelled, as AAC
 * @property int $key_shift semitones the song is rendered moved, to the key its lead was sung in
 * @property string $voicing written, or low: the treble parts an octave down (2026-11-23)
 * @property int|null $octave the octave the app measured the clip sung in (−12, 0 or 12; a friend's tune)
 * @property OwnChoirStatus $status
 * @property string|null $failure
 * @property string|null $upload_key
 * @property string|null $clip_key
 * @property Carbon|null $clip_checked_at
 * @property int|null $sample_rate
 * @property int|null $frames
 * @property int|null $bytes
 * @property string|null $sha256
 * @property Carbon|null $claimed_at
 * @property string|null $claim_token
 * @property int $tries
 * @property float $part_minutes what it costs: each part's length in minutes, summed (OwnChoir::partMinutes)
 * @property float $gpu_seconds GPU time its claims spent, summed (each claim's largest report)
 * @property float $claim_gpu_seconds the current claim's largest report so far
 * @property bool $own the singer's own song from the creator
 * @property int $priority who's rendered first (1: paid Plus)
 * @property Carbon|null $starts_after a busy day's song waits until then
 * @property Carbon|null $claim_started_at when the current claim began (never kept past own_choir.claim_limit_minutes)
 * @property Carbon|null $first_claimed_at when it first reached the renderer (the windows count from it)
 * @property string|null $email_key
 * @property int|null $parent_request_id a friend's render of their parts on this owner's song (choir together)
 * @property int|null $own_choir_member_id the friend it's for
 * @property int|null $bill_to_user_id whose part-minutes it costs (the song's owner)
 * @property list<string>|null $only_parts the parts it renders (a friend's); null for every part
 * @property bool $held_for_minutes waiting for the owner's part-minutes the free song's email, as a keyed hash (OwnChoir::emailKey)
 * @property Carbon|null $ready_at
 * @property Carbon|null $seen_at
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read User $user
 * @property-read TemplateVersion|null $templateVersion
 * @property int|null $against_voice_id the saved voice a new clip's voice was ranked against (the claim's `reference`)
 * @property bool $voice_kept its song was made from that earlier voice, not this take's (ranked lower, or unusable)
 * @property string|null $clip_detail with voice_kept: why this take's clip couldn't be used
 * @property-read OwnChoirVoice|null $voice
 * @property-read OwnChoirVoice|null $againstVoice
 * @property-read Collection<int, OwnChoirPart> $parts
 */
#[UseFactory(OwnChoirRequestFactory::class)]
final class OwnChoirRequest extends Model
{
    /** @use HasFactory<OwnChoirRequestFactory> */
    use HasFactory;

    use HasSqid;

    protected $fillable = [
        'part_key',
    ];

    protected function casts(): array
    {
        return [
            'clip_guided' => 'array',
            'status' => OwnChoirStatus::class,
            'offset_frames' => 'integer',
            'from_voice' => 'boolean',
            'sample_rate' => 'integer',
            'frames' => 'integer',
            'bytes' => 'integer',
            'tries' => 'integer',
            'part_minutes' => 'float',
            'gpu_seconds' => 'float',
            'claim_gpu_seconds' => 'float',
            'own' => 'boolean',
            'priority' => 'integer',
            'starts_after' => 'datetime',
            'claim_started_at' => 'datetime',
            'first_claimed_at' => 'datetime',
            'only_parts' => 'array',
            'octave' => 'integer',
            'clip_transpose' => 'integer',
            'guide' => 'boolean',
            'sound' => 'array',
            'sung' => 'array',
            'remake' => 'boolean',
            'lead' => 'array',
            'hold_until' => 'datetime',
            'auto' => 'boolean',
            'email_sent_at' => 'datetime',
            'failure_numbers' => 'array',
            'voice_kept' => 'boolean',
            'gate_numbers' => 'array',
            'key_shift' => 'integer',
            'held_for_minutes' => 'boolean',
            'clip_checked_at' => 'datetime',
            'claimed_at' => 'datetime',
            'ready_at' => 'datetime',
            'seen_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * @return BelongsTo<TemplateVersion, $this>
     */
    public function templateVersion(): BelongsTo
    {
        return $this->belongsTo(TemplateVersion::class);
    }

    /** @return BelongsTo<TemplateVersion, $this> */
    public function clipTemplateVersion(): BelongsTo
    {
        return $this->belongsTo(TemplateVersion::class, 'clip_template_version_id');
    }

    /** The template the clip sang: Happy Birthday by default, or (older requests, or by choice) the song's own. */
    public function clipVersion(): ?TemplateVersion
    {
        // A guided clip's held notes: its version is built from them, never saved.
        if (is_array($this->clip_guided) && $this->clip_guided !== []) {
            return ClipTune::guidedVersion(array_map('intval', $this->clip_guided));
        }

        return $this->clipTemplateVersion ?? $this->templateVersion;
    }

    /**
     * @return BelongsTo<OwnChoirVoice, $this>
     */
    public function voice(): BelongsTo
    {
        return $this->belongsTo(OwnChoirVoice::class, 'own_choir_voice_id');
    }

    /** @return BelongsTo<OwnChoirVoice, $this> */
    public function againstVoice(): BelongsTo
    {
        return $this->belongsTo(OwnChoirVoice::class, 'against_voice_id');
    }

    /**
     * Friends' renders of their parts on this song.
     *
     * @return HasMany<OwnChoirRequest, $this>
     */
    public function friendJobs(): HasMany
    {
        return $this->hasMany(OwnChoirRequest::class, 'parent_request_id');
    }

    /**
     * Its place in the choir gallery, if it was ever added.
     *
     * @return HasOne<ChoirGalleryItem, $this>
     */
    public function galleryItem(): HasOne
    {
        return $this->hasOne(ChoirGalleryItem::class);
    }

    /**
     * @return HasMany<OwnChoirMember, $this>
     */
    public function members(): HasMany
    {
        return $this->hasMany(OwnChoirMember::class);
    }

    /**
     * @return HasMany<OwnChoirInvite, $this>
     */
    public function invites(): HasMany
    {
        return $this->hasMany(OwnChoirInvite::class);
    }

    /**
     * The friend a friend's job is for.
     *
     * @return BelongsTo<OwnChoirMember, $this>
     */
    public function member(): BelongsTo
    {
        return $this->belongsTo(OwnChoirMember::class, 'own_choir_member_id');
    }

    /**
     * @return BelongsTo<OwnChoirRequest, $this>
     */
    public function parent(): BelongsTo
    {
        return $this->belongsTo(OwnChoirRequest::class, 'parent_request_id');
    }

    /**
     * @return HasMany<OwnChoirPart, $this>
     */
    public function parts(): HasMany
    {
        return $this->hasMany(OwnChoirPart::class);
    }

    /** Claimed by the renderer, its claim still running, and (given) by the claim holding this token. */
    public function claimHeld(?string $token = null): bool
    {
        return $this->status === OwnChoirStatus::Rendering && $this->claimed_at !== null && $this->claimed_at->greaterThan(now()->subMinutes((int) config('own_choir.claim_minutes')))
            && ($token === null || ($this->claim_token !== null && hash_equals($this->claim_token, $token)));
    }
}
