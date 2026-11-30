<?php

declare(strict_types=1);

namespace App\Models;

use Database\Factories\ChoirTrialFactory;
use Illuminate\Database\Eloquent\Attributes\UseFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * A director's one free choir trial (the coordinator's decision, 2026-11-28; docs/plus-sales-plan.md section 1): the
 * whole choir in, no card, from their first group (or the day choir_seats went on), 30 days or until 14 days after the
 * first rehearsal date set during it, at most 60.
 *
 * @property int $id
 * @property int $user_id
 * @property int|null $first_group_id
 * @property Carbon $started_at
 * @property Carbon $ends_at
 * @property Carbon|null $rehearsal_on
 * @property Carbon|null $started_mail_at
 * @property Carbon|null $ending_mail_at
 * @property-read Group|null $firstGroup
 */
#[UseFactory(ChoirTrialFactory::class)]
final class ChoirTrial extends Model
{
    /** @use HasFactory<ChoirTrialFactory> */
    use HasFactory;

    protected $fillable = ['user_id', 'first_group_id', 'started_at', 'ends_at', 'rehearsal_on'];

    protected function casts(): array
    {
        return [
            'started_at' => 'datetime',
            'ends_at' => 'datetime',
            'rehearsal_on' => 'date',
            'started_mail_at' => 'datetime',
            'ending_mail_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<Group, $this> */
    public function firstGroup(): BelongsTo
    {
        return $this->belongsTo(Group::class, 'first_group_id');
    }
}
