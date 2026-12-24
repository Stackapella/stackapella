<?php

declare(strict_types=1);

namespace App\Jobs;

use App\Support\Sharing\LinkCard;
use App\Support\Sharing\LinkCards;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;

/**
 * Draw one page's link picture (LinkCards), asked for by the first visit that wants it.
 */
final class MakeLinkCard implements ShouldQueue
{
    use Dispatchable;
    use InteractsWithQueue;
    use Queueable;

    public int $tries = 3;

    /** @var list<int> */
    public array $backoff = [10, 60];

    public function __construct(public readonly string $place, public readonly string $label, public readonly string $title, public readonly string $line) {}

    public function handle(LinkCards $cards): void
    {
        $cards->make(new LinkCard($this->place, $this->label, $this->title, $this->line));
    }
}
