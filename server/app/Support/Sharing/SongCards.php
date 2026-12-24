<?php

declare(strict_types=1);

namespace App\Support\Sharing;

use App\Models\Template;
use App\Support\Languages\PartNames;
use App\Support\Languages\SongWords;

/**
 * What a song's link picture says (LinkCard, drawn and kept by LinkCards): its title, what the link is for (`learn` for its
 * pages, `join` for an invite), and its parts, or on a part's page that part. Only our songs and the library's public ones
 * get one: a private template's title never goes on a public file.
 */
final class SongCards
{
    /** Each wording and the small line it puts over the title (site.link_card). */
    public const WORDINGS = ['learn', 'join'];

    public function __construct(private readonly LinkCards $cards) {}

    /** @param string|null $part the part's key, on that part's own page */
    public function url(Template $template, string $wording, ?string $part = null): string
    {
        $card = self::card($template, $wording, $part);

        return $card === null ? LinkCards::fallback() : $this->cards->url($card);
    }

    public static function card(Template $template, string $wording, ?string $part = null): ?LinkCard
    {
        if (! self::shows($template) || ! in_array($wording, self::WORDINGS, true)) {
            return null;
        }

        $parts = array_values(array_filter((array) ($template->currentVersion?->data['parts'] ?? []), 'is_array'));
        $title = SongWords::title((string) $template->title, (string) $template->slug);

        return new LinkCard('sunset', (string) __('site.link_card.'.$wording), $title, self::line($parts, $part));
    }

    /**
     * @param  list<array<mixed>>  $parts
     */
    private static function line(array $parts, ?string $key): string
    {
        foreach ($parts as $part) {
            if ($key !== null && ($part['key'] ?? null) === $key) {
                $name = mb_strtolower(PartNames::name($key, (string) ($part['name'] ?? $key)));

                return (string) __(($part['melody'] ?? false) === true ? 'site.link_card.melody' : 'site.link_card.part', ['part' => $name]);
            }
        }

        return count($parts) > 1 ? (string) __('sharing.song_card.parts', ['count' => count($parts)]) : '';
    }

    private static function shows(Template $template): bool
    {
        return $template->deleted_at === null && ($template->isOfficial() || ($template->isPublic() && $template->hidden_at === null && $template->held_at === null));
    }
}
