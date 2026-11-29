<?php

declare(strict_types=1);

namespace App\Support\Mixes;

use App\Models\User;
use App\Support\Usage\Plans;

/**
 * Own-song mix downloads (docs/plus-sales-plan.md section 7.4): the first few songs' mixes free with an account
 * (usage.plans.free.mixes, MP3 or WAV alike), every song with Plus. mixes.claim takes a place before the app makes the
 * file; a song already claimed is free again.
 */
final class MixAccess
{
    public function __construct(private readonly Plans $plans) {}

    /**
     * auth.config's `mixes` (and mixes.claim's answer): null for a guest; `limit` null with Plus (no limit).
     *
     * @return array{used: int, limit: int|null, projects: list<string>}|null
     */
    public function forApp(?User $user): ?array
    {
        if ($user === null) {
            return null;
        }

        $projects = self::projects($user);

        return ['used' => count($projects), 'limit' => $this->limit($user), 'projects' => $projects];
    }

    /** The free plan's allowance, or null with Plus. */
    public function limit(User $user): ?int
    {
        $limit = config('usage.plans.'.$this->plans->plan($user).'.mixes');

        return is_int($limit) ? $limit : null;
    }

    /**
     * The songs whose mix they took free, as kept (read from what was loaded: a model made in this request, before the
     * column came, has none of its own).
     *
     * @return list<string>
     */
    public static function projects(User $user): array
    {
        $raw = $user->getAttributes()['free_mix_projects'] ?? null;
        $list = is_string($raw) ? json_decode($raw, true) : null;

        return is_array($list) ? array_values(array_filter($list, is_string(...))) : [];
    }
}
