<?php

declare(strict_types=1);

namespace App\Actions\Sets;

use App\Actions\Counts\RecordCounts;
use App\Exceptions\Refusal;
use App\Models\SetLink;
use App\Support\Flags;
use App\Support\Sets\SetSongs;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * sets.create: a director's set link, from songs open where they are. The same items in the same order give back the
 * same code. Nothing about the choir, the director or their network is kept.
 */
final class CreateSet
{
    public function __construct(private readonly Flags $flags, private readonly RecordCounts $counts, private readonly ShowSet $show) {}

    /**
     * @param  list<array{song: string, part?: string|null}>  $items
     * @return array<string, mixed> sets.set's data
     */
    public function handle(array $items, string $country, string $locale, bool $signedIn, ?string $ref = null): array
    {
        if (! $this->flags->on('set_links')) {
            throw new Refusal(404, 'not_found');
        }

        $songs = SetSongs::forCountry($country);
        $clean = [];
        $errors = [];

        foreach (array_values($items) as $i => $item) {
            $song = $songs[$item['song']] ?? null;
            $part = $item['part'] ?? null;

            if ($song === null) {
                $errors["items.{$i}.song"] = __('validation.set_song');

                continue;
            }

            if ($part !== null && ! in_array($part, array_column($song['parts'], 'key'), true)) {
                $errors["items.{$i}.part"] = __('validation.set_part');

                continue;
            }
            $clean[] = ['song' => $song['song'], 'part' => $part];
        }

        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }

        $hash = SetLink::hashOf($clean);
        $set = SetLink::query()->where('items_hash', $hash)->first();

        if ($set === null) {
            try {
                $set = SetLink::query()->create(['code' => Str::random(8), 'items' => $clean, 'items_hash' => $hash]);
                // Counted by the page it came from (its ?ref=, a part page's set line's part-page-set), never by who.
                $this->counts->server('set_made', $signedIn, $country === '' ? null : $country, $ref);
            } catch (UniqueConstraintViolationException) {
                // The same list made at the same moment (or, once in a long while, a code taken): the one that's there.
                $set = SetLink::query()->where('items_hash', $hash)->firstOrFail();
            }
        }

        return $this->show->view($set, $country, $locale);
    }
}
