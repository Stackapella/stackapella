<?php

declare(strict_types=1);

namespace App\Support\Sharing;

use App\Models\AiVoice;
use App\Models\Harmony;
use App\Models\HarmonyConsent;
use App\Models\Take;
use App\Models\TemplateGuide;
use App\Models\User;
use App\Support\Accounts\Age;
use App\Support\Gallery\Gallery;
use App\Support\Gallery\GalleryViews;
use App\Support\Http\Hosts;
use App\Support\Languages\SongWords;
use App\Support\Moderation\TextFilter;
use App\Support\OwnChoir\ChoirGallery;
use App\Support\Pages\SongCredit;
use App\Support\Usage\Plans;
use Illuminate\Support\Facades\Storage;

/**
 * What a shared harmony says about itself, the same on its page, its card and its video: the
 * title (or "Untitled song"), who sang it, the song and its credits. All from the server's own
 * records, never from the request (contract/api.md, "Sharing"). The sharer may go by a name of its own on one share (`sung_by`).
 */
final class HarmonyFacts
{
    /** Where the Plus badge goes in the credit line, just after the sharer's name: split out before anything is shown. */
    private const BADGE_AT = "\x1F";

    public function __construct(private readonly Plans $plans, private readonly Flight $flights) {}

    public function title(Harmony $harmony): string
    {
        $title = trim($harmony->title);

        return $title === '' || $harmony->title_held_at !== null ? __('sharing.untitled') : $title;
    }

    /** @var array<int, array{0: list<User>, 1: array<int, int>}> each share's friends and who of them agreed, read once */
    private array $friends = [];

    /**
     * The friends who sang on it, and which of them agreed to be named (by id). Asked several times as a page is drawn
     * (its line, its description, its preview's alt text), so read once for each share.
     *
     * @return array{0: list<User>, 1: array<int, int>}
     */
    private function friends(Harmony $harmony): array
    {
        if (($harmony->singer_ids ?? []) === []) {
            return [[], []];
        }

        return $this->friends[$harmony->id] ??= [
            array_values(User::query()->whereKey($harmony->singer_ids)->orderBy('id')->get(['id', 'name', 'avatar_key', 'hide_profile', 'adult_confirmed_at'])->all()),
            // A friend is named, with their picture, only once they've agreed for this song (which needs
            // them 18 or over): the link may be embedded anywhere (security review, 2026-11-01).
            HarmonyConsent::query()->where('harmony_id', $harmony->id)->where('status', HarmonyConsent::AGREED)->pluck('user_id')->flip()->all(),
        ];
    }

    /**
     * @return list<array{name: string, avatarUrl: string|null}>
     */
    public function singers(Harmony $harmony): array
    {
        return array_values(array_map(static fn (array $singer): array => [
            // A name is shown on a public page, a card and a video: "Anonymous" for a hidden
            // profile, and one with a link or a word-list match is never drawn there.
            'name' => $singer['name'] ?? ($singer['named'] && Gallery::hidden($singer['user']) ? __('sharing.anonymous') : __('sharing.a_singer')),
            // Nor is their picture beside a name chosen for this share, which would say whose it is.
            'avatarUrl' => $singer['named'] && $singer['user']->avatar_key !== null && ! Gallery::hidden($singer['user']) && ($singer['user']->id !== $harmony->user_id || $harmony->nickname() === null) ? Storage::disk('media')->url($singer['user']->avatar_key) : null,
        ], $this->people($harmony)));
    }

    /** The sharer's name where a page may show it, else null (a hidden profile, one that's never drawn, the choir gallery). */
    public function sharerName(Harmony $harmony): ?string
    {
        return ChoirGallery::lists($harmony->id) ? null : ($this->people($harmony)[$harmony->user_id]['name'] ?? null);
    }

    /**
     * Who sang on it, by their id: whether they agreed to be named, and the name that may be shown (null when it can't).
     *
     * @return array<int, array{user: User, named: bool, name: string|null}>
     */
    private function people(Harmony $harmony): array
    {
        // The owner first, then the friends who sang on it, in the order they joined Stackapella.
        [$others, $agreed] = $this->friends($harmony);
        $people = [];

        foreach ([$harmony->user, ...$others] as $singer) {
            $named = $singer->id === $harmony->user_id || (isset($agreed[$singer->id]) && Gallery::adult($singer));
            $people[$singer->id] = ['user' => $singer, 'named' => $named, 'name' => match (true) {
                $singer->id === $harmony->user_id => self::shown($harmony),
                $named && ! Gallery::hidden($singer) => self::drawable($singer->name),
                default => null,
            }];
        }

        return $people;
    }

    /**
     * The sharer's name on this share: the one they gave it, else their account's unless their profile is hidden. Null when
     * it can't be shown; a name that can't be never falls back to the account's.
     */
    private static function shown(Harmony $harmony): ?string
    {
        $name = $harmony->nickname() ?? (Gallery::hidden($harmony->user) ? null : $harmony->user->name);

        return $name === null ? null : self::drawable($name);
    }

    /** A name as it may be drawn on a public page, a card or a video: null for one with a link or a word-list match. */
    private static function drawable(string $name): ?string
    {
        return TextFilter::hasLink($name) || TextFilter::holds($name) ? null : $name;
    }

    /**
     * The grid video's tiles (docs/plus-value-plan.md, feature 4): the first parts in the song's order, each with its
     * `note`: "AI voice" on a part an AI voice sings, whatever the plan, else its singer's initials when friends sang on
     * it, and only those the share page may name. `aiNote` says it for the whole video when a tile can't: an AI part past
     * the last tile, or an older share that didn't keep which part is which.
     *
     * @return array{tracks: list<array{name: string, color: string, peaks: string, contour?: string, note: string}>, aiNote: string}
     */
    public function tiles(Harmony $harmony): array
    {
        $names = $harmony->template_version_id === null ? [] : $this->partNames($harmony);
        $keys = array_column(array_filter((array) $harmony->ai_parts, 'is_array'), 'part');
        // The parts an AI voice sings, by name: the choir's are kept so, the song's own guides by key.
        $ai = array_flip(array_filter([...(array) $harmony->own_voice_parts, ...array_column(array_filter((array) $harmony->own_voice_friends, 'is_array'), 'part'), ...array_map(static fn (string $key): string => $names[$key] ?? $key, $keys)], 'is_string'));
        $isAi = static fn (array $track): bool => isset($ai[$track['name']]) || (isset($track['key']) && isset($ai[$names[$track['key']] ?? $track['key']]));
        $initials = $this->initials($harmony);
        $most = (int) config('sharing.videos.grid.tiles');
        $tiles = [];
        $marked = 0;
        $unsure = false;

        foreach ($harmony->tracks as $i => $track) {
            $sungByAi = $isAi($track);
            $unsure = $unsure || ($i >= $most ? $sungByAi : ! isset($track['part']));

            if ($i < $most) {
                $marked += $sungByAi ? 1 : 0;
                $name = Lettering::drawable((string) $track['name']) ?: (string) __('sharing.video.part_number', ['number' => $i + 1]);
                $tiles[] = [...$track, 'name' => $name, 'note' => $sungByAi ? __('sharing.video.ai_part') : ($initials[$track['part'] ?? 0] ?? '')];
            }
        }

        return ['tracks' => $tiles, 'aiNote' => $harmony->holdsAi() && ($marked === 0 || ($unsure && $marked < count($ai))) ? __('sharing.video.ai_parts') : ''];
    }

    /**
     * Each part's singer as initials, by part, when more than one person sang on it: none for a singer the page can't
     * name, and none at all in the choir gallery, which never names anyone.
     *
     * @return array<int, string>
     */
    private function initials(Harmony $harmony): array
    {
        if (($harmony->singer_ids ?? []) === [] || ChoirGallery::lists($harmony->id)) {
            return [];
        }

        $people = $this->people($harmony);
        $initials = [];

        foreach (Take::query()->whereKey($harmony->take_ids ?? [])->get(['id', 'part_id', 'recorded_by']) as $take) {
            $name = $people[$take->recorded_by ?? $harmony->user_id]['name'] ?? null;

            if ($name !== null && $take->part_id !== null) {
                $initials[$take->part_id] = self::initialsOf($name);
            }
        }

        return $initials;
    }

    /** "Mary Kate Olsen" as "MO": the first and last words' first letters, as the app's circles have them. */
    private static function initialsOf(string $name): string
    {
        $words = array_values(array_filter(preg_split('/[^\p{L}\p{M}\'’]+/u', $name) ?: []));
        $picked = count($words) > 1 ? [$words[0], $words[count($words) - 1]] : $words;

        // They're only ever drawn (on a tile): none in letters the video's type lacks.
        return Lettering::drawable(mb_strtoupper(implode('', array_map(static fn (string $word): string => mb_substr($word, 0, 1), $picked))));
    }

    public function singersLine(Harmony $harmony): string
    {
        return $this->credit($harmony, $this->names($harmony));
    }

    private function credit(Harmony $harmony, string $names): string
    {
        return __(match ($this->played($harmony)) {
            'instrument' => 'sharing.played_by',
            'both' => 'sharing.sung_and_played_by',
            default => 'sharing.sung_by',
        }, ['names' => $names]);
    }

    /**
     * Whether the page shows the Plus badge beside the sharer's name (docs/plus-value-plan.md, feature 11; Hillel,
     * 2026-12-21: on by default, never for minors). Worked out on read, never kept on the share, so it goes when Plus does
     * or when they turn it off. Only beside a name that's shown (never "Anonymous" or "A singer", nor in the choir gallery), and
     * only for someone who has told us they're 18 or over. A self-hosted install, where every account has Plus, has none.
     */
    public function plusBadge(Harmony $harmony): bool
    {
        $sharer = $harmony->user;

        return $sharer instanceof User
            && config('selfhost.enabled') !== true
            && (bool) ($sharer->getAttributes()['show_plus_badge'] ?? true)
            && Gallery::adult($sharer) && ! Age::knownUnder($sharer, Age::ADULT)
            && ! Gallery::hidden($sharer) && self::shown($harmony) !== null
            && ! ChoirGallery::lists($harmony->id)
            && $this->plans->isPlus($sharer);
    }

    /**
     * The credit line in two, where the badge goes: up to the end of the sharer's name (the first in it), and the rest.
     *
     * @return array{0: string, 1: string}
     */
    private function creditAroundBadge(Harmony $harmony): array
    {
        $parts = explode(self::BADGE_AT, $this->credit($harmony, $this->names($harmony, self::BADGE_AT)), 2);

        return [$parts[0], $parts[1] ?? ''];
    }

    /**
     * What its tracks are (docs/instrument-parts-plan.md): all voices (a share made before
     * instruments too), all instruments, or some of each, for "Sung by", "Played by" or "Sung and
     * played by".
     *
     * @return 'voice'|'instrument'|'both'
     */
    public function played(Harmony $harmony): string
    {
        $kinds = array_unique(array_map(static fn (array $track): string => ($track['kind'] ?? 'voice') === 'instrument' ? 'instrument' : 'voice', $harmony->tracks));

        return count($kinds) > 1 ? 'both' : ($kinds === ['instrument'] ? 'instrument' : 'voice');
    }

    /**
     * The card's and the link previews' alt text: the title, and who sang or played it.
     */
    public function imageAlt(Harmony $harmony): string
    {
        return __(match ($this->played($harmony)) {
            'instrument' => 'sharing.image_alt_played',
            'both' => 'sharing.image_alt_both',
            default => 'sharing.image_alt',
        }, ['title' => $this->title($harmony), 'names' => $this->names($harmony)]);
    }

    /** The singers' names joined, the sharer's first; `$after` goes right after the sharer's. */
    public function names(Harmony $harmony, string $after = '', ?string $type = null): string
    {
        // In the choir gallery (docs/choir-gallery-plan.md, version 1): never a name, on its page or in its preview.
        if (ChoirGallery::lists($harmony->id)) {
            return __('sharing.a_singer').$after;
        }

        $names = array_column($this->singers($harmony), 'name');
        // On a picture, a name in letters its type lacks is a singer's all the same, and the others keep theirs.
        $names = $type === null ? $names : array_map(static fn (string $name): string => Lettering::drawable($name, $type) ?: __('sharing.a_singer'), $names);
        $names[0] .= $after;
        $last = array_pop($names);

        return $names === [] ? (string) $last : __('sharing.and', ['first' => implode(', ', $names), 'last' => (string) $last]);
    }

    /**
     * The beta singers whose published voices are in the mix (their licence covers it,
     * docs/backend-plan.md D5). A voice removed since is left out. An AI part comes as the facts for the view to word in
     * the shared label (design rule "AI: plain about it, never loud"): `ai`, no `name`, and `aiBasedOn` only when its
     * singer chose a credit. A part that's an AI voice in the sharer's own voice (Hear yourself as a choir) comes with
     * `ownVoice` too, and `aiBasedOn` the sharer's name as the page shows it.
     *
     * A friend's part in it (choir together) has `friend` too, its `aiBasedOn` their first name only if they chose to show it.
     *
     * @return list<array{name: string|null, part: string, ai: bool, aiBasedOn: string|null, ownVoice: bool, friend?: bool}>
     */
    public function guides(Harmony $harmony): array
    {
        // Made from the sharer's own singing: named as the page names them (none when their profile is hidden or their
        // name can't be shown, and the label is the plain "AI voice").
        $sharer = $harmony->user;
        $named = $sharer instanceof User && ! ChoirGallery::lists($harmony->id) ? self::shown($harmony) : null;
        $own = array_map(static fn (string $part): array => ['name' => null, 'part' => $part, 'ai' => true, 'aiBasedOn' => $named, 'ownVoice' => true], array_values(array_filter((array) $harmony->own_voice_parts, 'is_string')));
        // A friend's parts (choir together): their first name only if they chose to show it, else the page's "a friend".
        $own = [...$own, ...array_map(static fn (array $f): array => ['name' => null, 'part' => (string) ($f['part'] ?? ''), 'ai' => true, 'aiBasedOn' => is_string($f['name'] ?? null) && $f['name'] !== '' ? $f['name'] : null, 'ownVoice' => true, 'friend' => true], array_values(array_filter((array) $harmony->own_voice_friends, 'is_array')))];

        if ($harmony->template_version_id === null) {
            return $own;
        }

        $parts = $this->partNames($harmony);
        // Its catalogue AI parts as kept on the share (a guide retired since still sang in the mix); the name of the voice's
        // singer only while they still credit it (withdrawn: the plain "AI voice").
        $snapshot = array_values(array_filter((array) $harmony->ai_parts, 'is_array'));
        $voices = AiVoice::query()->whereKey(array_filter(array_column($snapshot, 'voice')))->get()->keyBy('id');
        $ai = array_map(static fn (array $p): array => ['name' => null, 'part' => $parts[(string) ($p['part'] ?? '')] ?? (string) ($p['part'] ?? ''), 'ai' => true, 'aiBasedOn' => isset($p['voice']) ? $voices->get((int) $p['voice'])?->labelName() : null, 'ownVoice' => false], $snapshot);

        if ($harmony->guide_ids === []) {
            return [...$ai, ...$own];
        }

        return [...array_values(TemplateGuide::query()
            ->with(['submission.assignment.singer', 'creditUser'])
            ->whereKey($harmony->guide_ids)
            ->where('template_version_id', $harmony->template_version_id)
            ->orderBy('id')
            ->get()
            ->map(fn (TemplateGuide $guide): ?array => (($name = $guide->submission !== null ? $guide->submission->assignment->singer->credit() : ($guide->creditUser !== null ? GalleryViews::person($guide->creditUser)['name'] : null)) !== null ? ['name' => $name, 'part' => $parts[$guide->part_key] ?? $guide->part_key, 'ai' => false, 'aiBasedOn' => null, 'ownVoice' => false] : null))
            ->filter()
            ->all()), ...$ai, ...$own];
    }

    /**
     * Their own real voice in it (2026-11-23): the lead ("The lead is {name}'s own voice…"); null when it holds none, or
     * their name can't be shown (the AI line says it then).
     *
     * @param  list<array{name: string|null, part: string, ai: bool, aiBasedOn: string|null, ownVoice: bool, friend?: bool}>  $guides
     * @return array{kind: string, name: string}|null
     */
    public function realVoice(Harmony $harmony, array $guides): ?array
    {
        $real = (array) ($harmony->real_voice ?? []);
        $sharer = $harmony->user;
        $named = $sharer instanceof User && ! ChoirGallery::lists($harmony->id) ? self::shown($harmony) : null;

        if ($named === null || $real === []) {
            return null;
        }

        // Only as the lead beside AI parts: their recording alone is never put on a public page (the coordinator,
        // 2026-11-23: "Your recording" shares the full choir).
        return isset($real['take']) && collect($guides)->contains('ai', true) ? ['kind' => 'lead', 'name' => $named] : null;
    }

    /**
     * The song, for a project made from a template; null otherwise.
     *
     * @return array{slug: string, title: string, credits: string, ours: bool}|null
     */
    public function song(Harmony $harmony): ?array
    {
        $version = $harmony->templateVersion;

        if ($version === null) {
            return null;
        }

        $data = $version->data;
        $credits = (array) ($data['credits'] ?? []);
        $lines = [];
        foreach (['words', 'tune'] as $kind) {
            if (is_string($credits[$kind] ?? null) && $credits[$kind] !== '') {
                $lines[] = __("sharing.credits.{$kind}", ['name' => SongWords::credit($credits[$kind])]);
            }
        }
        // Whose harmony it is, as the song's sheets say it. Not for a song somebody made: the name there is one they
        // typed, and this page shows a person only as they chose (singers, above).
        if (SongCredit::isLibrarySong($data) && ($line = SongCredit::harmony($data)) !== null) {
            $lines[] = $line;
        }

        return [
            'slug' => $version->template->slug,
            'title' => (string) ($data['title'] ?? $version->template->title),
            'credits' => implode('. ', $lines),
            'ours' => SongCredit::isOurs($data),
        ];
    }

    /**
     * The part's name, for "just my part"; null for the whole harmony.
     */
    public function part(Harmony $harmony): ?string
    {
        return $harmony->part_name;
    }

    /**
     * The line under the singers on the card, the video and the page: the part and the song; or the song, "arranged by
     * Stackapella" only where the parts are ours. Somebody else's harmony is named in the page's credits, too long for
     * here; the song's name alone is left out where the title above has said it.
     */
    public function songLine(Harmony $harmony): string
    {
        $song = $this->song($harmony);

        if ($song === null) {
            return '';
        }

        $part = $this->part($harmony);

        return match (true) {
            $part !== null => __('sharing.just_part', ['part' => $part, 'song' => $song['title']]),
            $song['ours'] => __('sharing.song_line', ['song' => $song['title']]),
            default => $song['title'] === $this->title($harmony) ? '' : $song['title'],
        };
    }

    /**
     * Its words as they're drawn on its card and in its video, in the letters of the type there (a page shows them as they
     * are): a title we can't write is the song's name, or what it is ("A harmony on Stackapella").
     *
     * @param  Lettering::*  $type
     * @return array{title: string, singers: string, song: string}
     */
    public function drawn(Harmony $harmony, string $type = Lettering::FIGTREE): array
    {
        $song = Lettering::drawable((string) ($this->song($harmony)['title'] ?? ''), $type);
        $title = Lettering::drawable($this->title($harmony), $type);
        $line = $this->songLine($harmony);
        // One part of a song, the part named in letters we lack: the song still is.
        $line = $line === '' ? '' : (Lettering::drawable($line, $type) ?: $song);

        return [
            'title' => $title !== '' ? $title : ($song ?: (string) __('sharing.page.eyebrow')),
            'singers' => $this->credit($harmony, $this->names($harmony, type: $type)),
            // Not said twice, where the song's name stands in for the title.
            'song' => $title === '' && $line === $song ? '' : $line,
        ];
    }

    public function description(Harmony $harmony): string
    {
        $song = $this->song($harmony);
        $part = $this->part($harmony);

        $played = $this->played($harmony);
        $names = $this->names($harmony);

        return match (true) {
            $song === null => __(['voice' => 'sharing.description_own', 'instrument' => 'sharing.description_own_played', 'both' => 'sharing.description_own_both'][$played], ['names' => $names]),
            // One part is one kind: an instrument's is played.
            $part !== null => __($played === 'instrument' ? 'sharing.description_part_played' : 'sharing.description_part', ['names' => $names, 'part' => $part, 'song' => $song['title']]),
            default => __(['voice' => 'sharing.description', 'instrument' => 'sharing.description_played', 'both' => 'sharing.description_both'][$played], ['names' => $names, 'song' => $song['title']]),
        };
    }

    /**
     * @return array<string, string>
     */
    private function partNames(Harmony $harmony): array
    {
        $names = [];
        foreach ((array) ($harmony->templateVersion->data['parts'] ?? []) as $part) {
            if (is_array($part) && is_string($part['key'] ?? null)) {
                $names[$part['key']] = (string) ($part['name'] ?? $part['key']);
            }
        }

        return $names;
    }

    /**
     * The harmony as its public pages show it (contract/api.md, "/h/<id>": `$harmony`), for
     * /h/<id> and the embedded player.
     *
     * @return array<string, mixed>
     */
    public function page(Harmony $harmony): array
    {
        $media = Storage::disk('media');

        return [
            'id' => $harmony->public_id,
            'title' => $this->title($harmony),
            'singers' => $this->singers($harmony),
            'guides' => $guides = $this->guides($harmony),
            'realVoice' => $this->realVoice($harmony, $guides),
            'song' => $this->song($harmony),
            'songLine' => $this->songLine($harmony),
            'part' => $this->part($harmony),
            'durationSeconds' => $harmony->durationSeconds(),
            'audioUrl' => $media->url((string) $harmony->media_audio_key),
            'audioType' => 'audio/mp4',
            'peaks' => $harmony->peaks ?? [],
            'colors' => array_column($harmony->tracks, 'color'),
            // "Sung by", "Played by" or "Sung and played by", with the names (for the page's credit).
            'creditLine' => $this->singersLine($harmony),
            // The Plus badge beside the sharer's name, and the same line in two around it (null without one).
            'plusBadge' => $badge = $this->plusBadge($harmony),
            'creditParts' => $badge ? $this->creditAroundBadge($harmony) : null,
            // One waveform per part, in the studio's order (the share's own tracks).
            'parts' => array_values(array_map(static fn (array $track, int $i): array => ['index' => $i + 1, 'name' => (string) $track['name'], 'color' => (string) $track['color'], 'kind' => ($track['kind'] ?? 'voice') === 'instrument' ? 'instrument' : 'voice', 'peaks' => self::partPeaks((string) ($track['peaks'] ?? ''))], $harmony->tracks, array_keys($harmony->tracks))),
            'cardUrl' => $media->url((string) $harmony->media_card_key),
            'pageUrl' => Hosts::public('h/'.$harmony->public_id),
            'createdAt' => $harmony->created_at?->utc()->toIso8601ZuluString(),
            // Its flight of Fly the Song, for a page that flies it.
            'flight' => $this->flights->page($harmony),
        ];
    }

    /** How many points each part's waveform has on the page. */
    public const PART_PEAKS = 120;

    /**
     * A part's waveform for the page: its peaks (one byte per 50 ms, as the app sent them) down to
     * 120 points, the loudest in each, from 0 to 1.
     *
     * @return list<float>
     */
    public static function partPeaks(string $base64): array
    {
        $bytes = array_values((array) unpack('C*', (string) base64_decode($base64, true)));
        $count = count($bytes);

        if ($count === 0) {
            return [];
        }

        $points = [];

        for ($i = 0; $i < self::PART_PEAKS; $i++) {
            $from = intdiv($i * $count, self::PART_PEAKS);
            $to = min($count, max($from + 1, intdiv(($i + 1) * $count, self::PART_PEAKS)));
            $loudest = 0;

            for ($j = $from; $j < $to; $j++) {
                $loudest = max($loudest, (int) $bytes[$j]);
            }

            $points[] = round($loudest / 255, 3);
        }

        return $points;
    }

    /**
     * A live harmony with its media, by its public id, or null.
     */
    public static function live(string $publicId): ?Harmony
    {
        $found = Harmony::query()->with('user', 'templateVersion.template')->where('public_id', $publicId)->first();

        return $found !== null && $found->isLive() && $found->media_audio_key !== null ? $found : null;
    }
}
