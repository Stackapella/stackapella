<?php

declare(strict_types=1);

namespace App\Models;

use Database\Factories\SetLinkFactory;
use Illuminate\Database\Eloquent\Attributes\UseFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * A director's set link (sets.create, the set_links switch): its songs, each whole or one part, behind a short code.
 * Nothing about the choir is kept.
 *
 * @property int $id
 * @property string $code
 * @property list<array{song: string, part: string|null}> $items
 * @property string $items_hash
 * @property Carbon $created_at
 * @property Carbon|null $opened_on
 */
#[UseFactory(SetLinkFactory::class)]
final class SetLink extends Model
{
    /** @use HasFactory<SetLinkFactory> */
    use HasFactory;

    public const UPDATED_AT = null;

    protected $fillable = ['code', 'items', 'items_hash', 'opened_on'];

    protected function casts(): array
    {
        return [
            'items' => 'array',
            'created_at' => 'datetime',
            'opened_on' => 'date',
        ];
    }

    /** @param  list<array{song: string, part: string|null}>  $items */
    public static function hashOf(array $items): string
    {
        return hash('sha256', (string) json_encode($items));
    }
}
