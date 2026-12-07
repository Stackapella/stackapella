<?php

declare(strict_types=1);

namespace App\Models;

use Database\Factories\SchoolLicenseFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * A teacher's class licence (docs/class-license-plan.md): its own Cashier subscription, type school_<id>, by card or
 * invoice. What it's worth (60 students on the teacher's allowance) holds while that subscription is valid.
 *
 * @property int $id
 * @property int $teacher_id
 * @property string $method card or invoice
 * @property string $currency
 * @property string|null $organisation the school billed, when by invoice
 * @property string|null $stripe_checkout_id its Stripe Checkout, until asked whether it's still open
 * @property Carbon|null $renews_at the end of its current year, as Stripe last said
 * @property Carbon|null $invoice_due_at an invoiced licence's open invoice's due date
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read User $teacher
 */
final class SchoolLicense extends Model
{
    /** @use HasFactory<SchoolLicenseFactory> */
    use HasFactory;

    public const CARD = 'card';

    public const INVOICE = 'invoice';

    /** A licence's Cashier subscription type, and the licence a type names. */
    public const TYPE = 'school_';

    protected $fillable = ['method', 'currency', 'organisation'];

    protected function casts(): array
    {
        return ['renews_at' => 'datetime', 'invoice_due_at' => 'datetime'];
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function teacher(): BelongsTo
    {
        return $this->belongsTo(User::class, 'teacher_id');
    }

    public function type(): string
    {
        return self::TYPE.$this->id;
    }

    public static function idOf(?string $type): ?int
    {
        return is_string($type) && preg_match('/^school_(\d+)$/', $type, $m) === 1 ? (int) $m[1] : null;
    }
}
