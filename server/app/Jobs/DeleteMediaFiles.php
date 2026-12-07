<?php

declare(strict_types=1);

namespace App\Jobs;

use App\Services\DigitalOcean\CdnPurge;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Facades\Storage;

/**
 * Public files nothing points at any more, off the bucket and the CDN's edge. A course clip's replaced take goes a day
 * later (PublishGuide), so a learner whose page already had its address still hears it.
 */
final class DeleteMediaFiles implements ShouldQueue
{
    use Dispatchable;
    use InteractsWithQueue;
    use Queueable;

    public int $tries = 5;

    /** @var list<int> */
    public array $backoff = [60, 300, 900];

    /**
     * @param  list<string>  $keys
     */
    public function __construct(public readonly array $keys) {}

    public function handle(CdnPurge $cdn): void
    {
        Storage::disk('media')->delete($this->keys);
        $cdn->forget($this->keys);
    }
}
