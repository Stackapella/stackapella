<?php

declare(strict_types=1);

namespace App\Models;

use Database\Factories\PartEmailFactory;
use Illuminate\Database\Eloquent\Attributes\UseFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * Someone who tapped "Email me when my next part is ready", and where their song is (App\Support\FirstSong\PartEmails).
 * No row: they never tapped, and nothing goes to them.
 *
 * @property int $id
 * @property int $user_id
 * @property string $song `first`, or a library song's slug
 * @property int $sung how many of its parts they've sung
 * @property string|null $next_part a library song's next part, by its key; null once every part is sung
 * @property Carbon|null $sung_at when the last of them was
 * @property Carbon|null $asked_at when they tapped
 * @property Carbon|null $stopped_at when they stopped it, or unsubscribed
 * @property-read User $user
 */
#[UseFactory(PartEmailFactory::class)]
final class PartEmail extends Model
{
    /** @use HasFactory<PartEmailFactory> */
    use HasFactory;

    protected $fillable = ['song', 'sung', 'next_part', 'sung_at', 'asked_at', 'stopped_at'];

    protected function casts(): array
    {
        return ['sung' => 'integer', 'sung_at' => 'datetime', 'asked_at' => 'datetime', 'stopped_at' => 'datetime'];
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
