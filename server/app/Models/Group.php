<?php

declare(strict_types=1);

namespace App\Models;

use App\Models\Concerns\HasSqid;
use Database\Factories\GroupFactory;
use Illuminate\Database\Eloquent\Attributes\UseFactory;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * A choir group (contract/api.md, "Choir groups"): a director with Plus, members who join by its
 * one link, the songs shared with it and who sings which part.
 *
 * @property int $id
 * @property int $director_id
 * @property string $name
 * @property string|null $link_hash
 * @property string|null $link_token the join link's token, for the director to copy again
 * @property Carbon|null $link_created_at
 * @property Carbon|null $rehearsal_on the next rehearsal as the director set it (a plain date)
 * @property bool $rehearsal_weekly
 * @property string|null $plan_override larger or founding, set by hand (docs/plus-sales-plan.md)
 * @property int|null $plan_limit its singers
 * @property Carbon|null $plan_until its end, or null
 * @property string|null $plan_checkout_id the Stripe Checkout last opened for its plan
 * @property Carbon|null $plan_checkout_at when
 * @property Carbon|null $invoice_due_at an invoiced plan's open invoice's due date
 * @property string|null $plan_currency its plan subscription's currency, as Stripe last said
 * @property Carbon|null $plan_renews_at the end of its plan subscription's current period, as Stripe last said
 * @property string|null $founding_invoice_id the founding season's Stripe invoice, once sent from Admin
 * @property string|null $founding_invoice_status its state: open, paid, void or uncollectible
 * @property string|null $founding_invoice_url Stripe's hosted page for it, shown to staff
 * @property int|null $es_connection_id
 * @property string|null $es_schedule
 * @property string|null $es_schedule_name
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read User $director
 * @property-read Collection<int, GroupMember> $members
 * @property-read Collection<int, GroupSong> $songs
 * @property-read EsConnection|null $esConnection
 */
#[UseFactory(GroupFactory::class)]
final class Group extends Model
{
    /** @use HasFactory<GroupFactory> */
    use HasFactory;

    use HasSqid;

    protected $fillable = [
        'name',
    ];

    protected $hidden = ['link_token'];

    /** @var array<string, mixed> */
    protected $attributes = ['rehearsal_weekly' => false];

    protected function casts(): array
    {
        return [
            'link_created_at' => 'datetime',
            'rehearsal_on' => 'date',
            'rehearsal_weekly' => 'boolean',
            'plan_until' => 'datetime',
            'plan_checkout_at' => 'datetime',
            'invoice_due_at' => 'datetime',
            'plan_renews_at' => 'datetime',
            'link_token' => 'encrypted',
        ];
    }

    /**
     * The join link's address, while the token is kept (links made before it was, aren't).
     */
    public function linkUrl(): ?string
    {
        return $this->link_token !== null ? rtrim((string) config('app.url'), '/').'/choir/'.$this->link_token : null;
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function director(): BelongsTo
    {
        return $this->belongsTo(User::class, 'director_id');
    }

    /**
     * @return HasMany<GroupMember, $this>
     */
    public function members(): HasMany
    {
        return $this->hasMany(GroupMember::class);
    }

    /**
     * @return HasMany<GroupSong, $this>
     */
    public function songs(): HasMany
    {
        return $this->hasMany(GroupSong::class);
    }

    /**
     * @return BelongsTo<EsConnection, $this>
     */
    public function esConnection(): BelongsTo
    {
        return $this->belongsTo(EsConnection::class, 'es_connection_id');
    }
}
