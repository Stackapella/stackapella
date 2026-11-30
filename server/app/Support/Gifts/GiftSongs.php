<?php

declare(strict_types=1);

namespace App\Support\Gifts;

use App\Models\Template;
use App\Support\Flags;
use App\Support\Rights\RightsHere;
use App\Support\Templates\Catalogue;

/**
 * Send it to someone (the gifts switch): the songs it offers, for auth.config's giftSongs. A song sung for someone, the
 * name only ever on a card made on the device: nothing here, or anywhere on the server, knows it.
 */
final class GiftSongs
{
    public const KINDS = ['birthday', 'carol', 'hanukkah'];

    public const SENT = ['share', 'copy', 'download'];

    /** @return list<string> the app's counts: a card made, by kind, and how it left the device */
    public static function appKinds(): array
    {
        return [
            ...array_map(static fn (string $kind): string => 'gift_made:'.$kind, self::KINDS),
            ...array_map(static fn (string $way): string => 'gift_sent:'.$way, self::SENT),
        ];
    }

    /**
     * The candidates open now (a guest can sing them) and not withheld in the country, in config order; none while the
     * switch is off.
     *
     * @return list<array{id: string, kind: string}>
     */
    public static function forApp(string $country): array
    {
        if (! app(Flags::class)->on('gifts')) {
            return [];
        }
        /** @var array<string, string> $candidates */
        $candidates = (array) config('gifts.candidates');
        $withheld = app(RightsHere::class)->withheldSlugs($country);
        $open = Template::query()->listed()->with('currentVersion')->whereIn('slug', array_keys($candidates))->get()
            ->filter(static fn (Template $t): bool => Catalogue::isOpen($t) && ! in_array($t->slug, $withheld, true))
            ->pluck('slug')->all();

        $songs = [];
        foreach ($candidates as $slug => $kind) {
            if (in_array($slug, $open, true) && in_array($kind, self::KINDS, true)) {
                $songs[] = ['id' => $slug, 'kind' => $kind];
            }
        }

        return $songs;
    }
}
