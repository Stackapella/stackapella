<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\HasSqid;
use Database\Factories\OwnChoirVoiceFactory;
use Illuminate\Database\Eloquent\Attributes\UseFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * A singer's voice, kept for their next songs (Hillel, 2026-11-20: "i think we shoud store a model to make it easier"):
 * the reference the renderer prepared from their first clip (a short WAV and its own metadata), never the raw clip.
 * Private, only for their own songs; deleted on their delete, with the account, or after own_choir.voice_months unused.
 * `uploading` while the renderer sends it; `ready` is their voice (one at a time).
 *
 * @property int $id
 * @property int $user_id
 * @property string $status
 * @property string $upload_key
 * @property string|null $reference_key
 * @property string|null $clip_key the singer's original clip, an AAC copy kept for them to compare (2026-11-23)
 * @property int $sample_rate
 * @property int $frames
 * @property int $bytes
 * @property string $sha256
 * @property array<string, mixed> $meta
 * @property bool $wordless prepared from a clip of a part with no words (a hum)
 * @property int|null $octave the octave the tune was sung in (−12, 0 or 12), as the worker heard it
 * @property int|null $sung_low the lowest note actually sung (MIDI), the octave applied
 * @property int|null $sung_high the highest
 * @property string|null $fit the share of the stretch it was cut from on the written notes, 0 to 1 (its score)
 * @property string|null $noise_below_db how far that stretch's rests sit below the singing
 * @property string|null $score_seconds that stretch's length
 * @property Carbon|null $saved_at
 * @property Carbon|null $last_used_at
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[UseFactory(OwnChoirVoiceFactory::class)]
final class OwnChoirVoice extends Model
{
    /** @use HasFactory<OwnChoirVoiceFactory> */
    use HasFactory;

    use HasSqid;

    protected $fillable = [];

    protected function casts(): array
    {
        return [
            'sample_rate' => 'integer',
            'frames' => 'integer',
            'bytes' => 'integer',
            'meta' => 'array',
            'wordless' => 'boolean',
            'octave' => 'integer',
            'sung_low' => 'integer',
            'sung_high' => 'integer',
            'saved_at' => 'datetime',
            'last_used_at' => 'datetime',
        ];
    }

    /**
     * Every file it holds, to delete with it.
     *
     * @return list<string>
     */
    public function files(): array
    {
        return array_values(array_filter([$this->upload_key, (string) $this->reference_key, (string) $this->clip_key]));
    }

    /** A held voice: a re-recording that ranked below the saved one, kept for the singer's choice (ownChoir.voice.useNew). */
    public const HELD = 'held';

    /**
     * Its score as the worker sent it, or null for a voice made before scores.
     *
     * @return array{fit: float, noiseBelowDb: float, seconds: float}|null
     */
    public function score(): ?array
    {
        return $this->fit === null ? null : ['fit' => (float) $this->fit, 'noiseBelowDb' => (float) $this->noise_below_db, 'seconds' => (float) $this->score_seconds];
    }

    /**
     * Whether this (saved) voice ranks above a new one: higher fit first (within 0.02 counts as equal), then quieter
     * rests (within 2 dB counts as equal). A tie, or either voice unscored (one made before scores), goes to the new one.
     */
    public function outranks(self $new): bool
    {
        $saved = $this->score();
        $fresh = $new->score();

        if ($saved === null || $fresh === null) {
            return false;
        }

        if (abs($saved['fit'] - $fresh['fit']) > 0.02) {
            return $saved['fit'] > $fresh['fit'];
        }

        return $saved['noiseBelowDb'] - $fresh['noiseBelowDb'] > 2.0;
    }

    /** When it's deleted if not used again. */
    public function expiresAt(): Carbon
    {
        return ($this->last_used_at ?? $this->saved_at ?? now())->copy()->addMonths((int) config('own_choir.voice_months'));
    }
}
