<?php

declare(strict_types=1);

namespace App\Actions\Mixes;

use App\Actions\Counts\RecordCounts;
use App\Exceptions\Refusal;
use App\Models\User;
use App\Support\Mixes\MixAccess;
use Illuminate\Support\Facades\DB;

/**
 * mixes.claim (docs/plus-sales-plan.md section 7.4): a place for one own song's mix download, before the app makes the
 * file. A song already claimed is the same answer; with Plus there is nothing to claim; past the free plan's few, 403
 * plus_required (reason mix_limit) with what they have, so the app shows the Plus sheet at once.
 */
final class ClaimFreeMix
{
    public function __construct(private readonly MixAccess $access, private readonly RecordCounts $counts) {}

    /**
     * @return array{used: int, limit: int|null, projects: list<string>}
     */
    public function handle(User $user, string $projectId): array
    {
        $limit = $this->access->limit($user);

        if ($limit !== null) {
            $outcome = DB::transaction(function () use ($user, $projectId, $limit): string {
                $fresh = User::query()->whereKey($user->id)->lockForUpdate()->firstOrFail();
                $projects = MixAccess::projects($fresh);

                if (in_array($projectId, $projects, true)) {
                    return 'kept';
                }

                if (count($projects) >= $limit) {
                    return 'refused';
                }

                $projects[] = $projectId;
                $fresh->forceFill(['free_mix_projects' => json_encode($projects, JSON_THROW_ON_ERROR)])->save();

                return count($projects) === $limit ? 'last' : 'claimed';
            });

            $user->refresh();

            if ($outcome === 'refused') {
                $this->counts->server('mix_limit_reached', true, null);

                throw new Refusal(403, 'plus_required', ['reason' => 'mix_limit', 'mixes' => $this->access->forApp($user)]);
            }

            if ($outcome === 'last') {
                $this->counts->server('mix_free_used', true, null);
            }
        }

        /** @var array{used: int, limit: int|null, projects: list<string>} */
        return $this->access->forApp($user);
    }
}
