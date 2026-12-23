<?php

declare(strict_types=1);

namespace App\Support\Web;

use App\Actions\Collaboration\ManageInvites;
use App\Exceptions\Refusal;
use App\Models\Group;
use App\Models\Template;
use App\Support\Http\Hosts;
use App\Support\Languages\PartNames;
use App\Support\Languages\SongWords;
use App\Support\Sharing\SongCards;
use Illuminate\Http\Request;

/**
 * What a link to one of the app's pages shows when it's pasted into a chat (Slack, WhatsApp,
 * iMessage, X, Facebook): its title, a line, and a card. Read only, from the link alone: an invite
 * names the song and the part, never who sent it or the project's own title. The words are the
 * site's (lang/en/site.php, `meta.app`).
 *
 * @phpstan-type Link array{title: string, description: string, image: string, imageAlt: string, url: string, pageTitle?: string, canonical?: string, themeColor?: string, robots?: string}
 */
final class AppMeta
{
    public function __construct(private readonly ManageInvites $invites, private readonly SongCards $cards) {}

    /** The bare paper Fly the Song opens on (web/js/fly-boot.js's PAPER), so the browser's bar is part of the sheet. */
    public const FLY_THEME = '#fcf8ee';

    /**
     * @return Link
     */
    public function for(Request $request): array
    {
        if ($request->is('fly-the-song')) {
            return $this->fly($request);
        }

        $token = (string) $request->segment(2);
        $meta = match (true) {
            $request->is('join/*') => $this->join($token),
            $request->is('choir/*') => $this->choir($token),
            $request->is('invite/*') => $this->words('invite'),
            $request->is('early/*') => $this->words('early'),
            default => null,
        } ?? $this->words('default');

        // The canonical address is the page's own, without its query (a link's ?ref and the like).
        return [...$meta, 'url' => Hosts::appUrl().'/'.ltrim($request->path(), '/')];
    }

    /**
     * Fly the Song, the singing game (docs/kite-game-plan.md; its words and cards, docs/marketing/fly-the-song-kit.md):
     * the game's own card, or a deep link's song and part (/fly-the-song?song=silent-night&part=alto, "Fly Silent
     * Night's alto") with that song's card where tool/link_cards.py has drawn one, else the game's. A part that carries
     * the tune is the song's own link. og:url keeps the song and part, so each link shows its own; the canonical is the
     * game's one address. Noindex until the launch (robots.txt keeps the app's host out of search as well).
     *
     * @return Link
     */
    private function fly(Request $request): array
    {
        $base = Hosts::appUrl().'/fly-the-song';
        $meta = [
            'title' => (string) __('site.meta.app.fly.title'),
            'description' => (string) __('site.meta.app.fly.description'),
            'image' => self::flyCard('fly-the-song') ?? SongCards::fallback(),
            'imageAlt' => (string) __('site.meta.app.fly.image_alt'),
            'url' => $base,
        ];

        $slug = $request->query('song');
        $song = is_string($slug) && preg_match('/^[a-z0-9-]{1,120}$/', $slug) === 1
            ? Template::query()->listed()->with('currentVersion')->where('slug', $slug)->first()
            : null;
        if ($song !== null) {
            $parts = array_values(array_filter((array) ($song->currentVersion->data['parts'] ?? []), 'is_array'));
            $tune = collect($parts)->first(static fn (array $p): bool => ($p['melody'] ?? false) === true) ?? ($parts[0] ?? null);
            $key = $request->query('part');
            $part = is_string($key) ? collect($parts)->first(static fn (array $p): bool => ($p['key'] ?? null) === $key) : null;
            // The title without a note in brackets ("Row, Row, Row Your Boat (round)"), in the page's language.
            $title = SongWords::title(trim((string) preg_replace('/\s*\([^)]*\)$/', '', (string) $song->title)), (string) $song->slug);

            if (! is_array($part) || ! is_string($key) || $part === $tune) {
                $meta = [
                    'title' => (string) __('site.meta.app.fly.song_title', ['song' => $title]),
                    'description' => (string) __('site.meta.app.fly.song_description', ['song' => $title]),
                    'image' => self::flyCard((string) $song->slug) ?? $meta['image'],
                    'imageAlt' => (string) __('site.meta.app.fly.song_image_alt', ['song' => $title]),
                    'url' => $base.'?song='.$song->slug,
                ];
            } else {
                $name = mb_strtolower(PartNames::name($key, (string) ($part['name'] ?? $key)));
                // "Silent Night's alto", "Simple Gifts' alto", and "the alto in Joy to the World!" after a title's punctuation.
                $form = preg_match('/[\p{L}\p{N}]$/u', $title) !== 1 ? 'part_title_in' : (str_ends_with($title, 's') ? 'part_title_s' : 'part_title');
                $meta = [
                    'title' => (string) __('site.meta.app.fly.'.$form, ['song' => $title, 'part' => $name]),
                    'description' => (string) __('site.meta.app.fly.part_description', ['song' => $title, 'part' => $name]),
                    'image' => self::flyCard($song->slug.'-'.$key) ?? self::flyCard((string) $song->slug) ?? $meta['image'],
                    'imageAlt' => (string) __('site.meta.app.fly.part_image_alt', ['song' => $title, 'part' => $name]),
                    'url' => $base.'?song='.$song->slug.'&part='.$key,
                ];
            }
        }

        return [...$meta, 'pageTitle' => $meta['title'].' · Stackapella', 'canonical' => $base, 'themeColor' => self::FLY_THEME, 'robots' => 'noindex'];
    }

    /** A Fly the Song card (web/icons/og/fly/<name>.png, drawn by `python3 tool/link_cards.py fly`), when it's there. */
    private static function flyCard(string $name): ?string
    {
        return is_file(dirname(base_path()).'/web/icons/og/fly/'.$name.'.png') ? Hosts::public('/icons/og/fly/'.$name.'.png') : null;
    }

    /**
     * @return array{title: string, description: string, image: string, imageAlt: string}|null
     */
    private function join(string $token): ?array
    {
        try {
            $invite = $this->invites->open($token);
        } catch (Refusal) {
            return null;
        }

        $slug = $invite->project->template_slug;
        $song = $slug !== null ? Template::query()->listed()->with('currentVersion')->where('slug', $slug)->first() : null;

        // Their own song: its title is theirs, so the link says only what it's for.
        if ($song === null) {
            return [...$this->words('default'), 'description' => (string) __('site.meta.app.join.description')];
        }

        $part = $invite->part_name !== null && trim($invite->part_name) !== '' ? trim($invite->part_name) : null;

        return [
            'title' => $part !== null ? (string) __('site.meta.app.join.title_part', ['part' => $part, 'song' => $song->title]) : (string) __('site.meta.app.join.title', ['song' => $song->title]),
            'description' => (string) __('site.meta.app.join.description'),
            'image' => $this->cards->url($song, 'join'),
            'imageAlt' => (string) __('site.meta.app.join.image_alt', ['song' => $song->title]),
        ];
    }

    /**
     * @return array{title: string, description: string, image: string, imageAlt: string}|null
     */
    private function choir(string $token): ?array
    {
        $open = $token !== '' && Group::query()->where('link_hash', hash('sha256', $token))->exists();

        return $open ? $this->words('choir') : null;
    }

    /**
     * @return array{title: string, description: string, image: string, imageAlt: string}
     */
    private function words(string $page): array
    {
        return [
            'title' => (string) __('site.meta.app.'.$page.'.title'),
            'description' => (string) __('site.meta.app.'.$page.'.description'),
            'image' => SongCards::fallback(),
            'imageAlt' => (string) __('site.meta.app.default.image_alt'),
        ];
    }
}
