<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\HasSqid;
use Database\Factories\FlightVoiceFactory;
use Illuminate\Database\Eloquent\Attributes\UseFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * An accepted take in another key than its song's, as Fly the Song plays it under a singer (docs/fly-easy-plan.md): one for each
 * part and key of a version. Never a guide: Sing, the catalogue and the exports know nothing of it.
 *
 * @property int $id
 * @property int $template_version_id
 * @property string $part_key
 * @property int $transpose
 * @property int $beta_submission_id
 * @property string $media_key
 * @property int $sample_rate
 * @property int $frames
 * @property int $offset_frames
 * @property Carbon $published_at
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read BetaSubmission $submission
 * @property-read TemplateVersion $templateVersion
 */
#[UseFactory(FlightVoiceFactory::class)]
final class FlightVoice extends Model
{
    /** @use HasFactory<FlightVoiceFactory> */
    use HasFactory;

    use HasSqid;

    protected $fillable = [
        'part_key',
        'transpose',
    ];

    protected function casts(): array
    {
        return [
            'transpose' => 'integer',
            'sample_rate' => 'integer',
            'frames' => 'integer',
            'offset_frames' => 'integer',
            'published_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsTo<BetaSubmission, $this>
     */
    public function submission(): BelongsTo
    {
        return $this->belongsTo(BetaSubmission::class, 'beta_submission_id');
    }

    /**
     * @return BelongsTo<TemplateVersion, $this>
     */
    public function templateVersion(): BelongsTo
    {
        return $this->belongsTo(TemplateVersion::class);
    }
}
