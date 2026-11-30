<?php

declare(strict_types=1);

namespace App\Actions\Sets;

use App\Actions\Counts\RecordCounts;
use App\Exceptions\Refusal;
use App\Models\SetLink;
use App\Support\Flags;
use App\Support\Sets\SetSongs;

/**
 * sets.show, and the site's /set/<code> page: a set's songs open where the viewer is, in the director's order, each
 * with its page on the public site in the language; the rest counted in `missing`. Each set found is counted.
 */
final class ShowSet
{
    public function __construct(private readonly Flags $flags, private readonly RecordCounts $counts) {}

    /**
     * `$kind` is what the look counts as: set_opened (the page or the API), set_print (the handout), or null for a read
     * that isn't an opening (director path fixes 3 and 12, agreed with ai-backend).
     *
     * @return array<string, mixed> sets.set's data
     */
    public function handle(string $code, string $country, string $locale, bool $signedIn = false, ?string $kind = 'set_opened'): array
    {
        $set = $this->flags->on('set_links') && preg_match('/^[A-Za-z0-9]{8}$/', $code) === 1
            ? SetLink::query()->where('code', $code)->first()
            : null;

        if ($set === null) {
            throw new Refusal(404, 'not_found');
        }

        if ($kind !== null) {
            $this->counts->server($kind, $signedIn, $country === '' ? null : $country);
        }

        // Start a group's sheet reading it (`for=group`, kind null) isn't an opening.
        if ($kind !== null && $set->opened_on?->isToday() !== true) {
            $set->forceFill(['opened_on' => now()->toDateString()])->save();
        }

        return $this->view($set, $country, $locale);
    }

    /**
     * @return array<string, mixed>
     */
    public function view(SetLink $set, string $country, string $locale): array
    {
        $locale = in_array($locale, SetSongs::LOCALES, true) ? $locale : 'en';
        $songs = SetSongs::forCountry($country);
        $items = [];

        foreach ($set->items as $item) {
            $song = $songs[$item['song']] ?? null;
            $part = $item['part'] === null ? null : collect($song['parts'] ?? [])->firstWhere('key', $item['part']);

            if ($song === null || ($item['part'] !== null && $part === null)) {
                continue;
            }
            $items[] = [
                'song' => $song['song'],
                'title' => $song['title'],
                'part' => $part['key'] ?? null,
                'partName' => $part['name'] ?? null,
                'songUrl' => SetSongs::url($locale, '/songs/'.$song['song']),
                'partUrl' => $part === null ? null : SetSongs::url($locale, '/songs/'.$song['song'].'/'.$part['key']),
            ];
        }

        return [
            'code' => $set->code,
            'url' => SetSongs::url($locale, '/set/'.$set->code),
            'items' => $items,
            'missing' => count($set->items) - count($items),
        ];
    }
}
