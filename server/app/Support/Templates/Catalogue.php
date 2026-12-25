<?php

declare(strict_types=1);

namespace App\Support\Templates;

use App\Enums\TemplateAccess;
use App\Http\Resources\CatalogueSongResource;
use App\Models\GroupSong;
use App\Models\Template;
use App\Models\TemplateGuide;
use App\Models\User;
use App\Support\AiVoices\AiGuides;
use App\Support\Pages\SongParts;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * The library as anyone may see it (docs/pricing-plan.md): every song's current version, its
 * parts' names and ranges, and, for a song the person may start, each part's default real voice.
 * Never the notes, and never part audio of a song they can't start.
 */
final class Catalogue
{
    /**
     * @return Collection<int, Template>
     */
    public function songs(): Collection
    {
        // A song's other version (a UK carol's, SongVersions) is never listed on its own: its song stands for it.
        return Template::query()->listed()->with('currentVersion')->whereNotNull('current_version_id')
            ->whereHas('currentVersion', static fn ($query) => $query->whereNull('data->versionOf'))->orderBy('title')->get();
    }

    /**
     * The songs' other versions (SongVersions): live, each with a current version whose file names the song it belongs to.
     *
     * @return Collection<int, Template>
     */
    public function versions(): Collection
    {
        // Read once a request (it's scoped): the catalogue, the song page and its versions' switch all ask.
        return $this->versions ??= Template::query()->listed()->with('currentVersion')->whereNotNull('current_version_id')
            ->whereHas('currentVersion', static fn ($query) => $query->whereNotNull('data->versionOf'))->orderBy('slug')->get();
    }

    /** @var Collection<int, Template>|null */
    private ?Collection $versions = null;

    /**
     * The songs' other versions as the app's catalogue sends them (CatalogueSongResource::fixed, with `_versionOf`, the
     * song each belongs to and its name), by slug: the catalogue names them on their song, and one stands in for a song
     * withheld where the visitor is while it's free there. Kept with self::listing(), from the same one read.
     *
     * @return array<string, array<string, mixed>>
     */
    public function versionListing(): array
    {
        return $this->listed()['versions'];
    }

    /**
     * The songs the public site may show (the songbook, each song's page and its part pages, the
     * sitemap, the song counts): live, its current version reviewed, its words and tune public
     * domain. A song waiting for its Monday is reviewed false, so it stays off the site until it opens.
     *
     * @return Collection<int, Template>
     */
    public function open(): Collection
    {
        // Read once a request (it's scoped): the songbook, the sitemap and the part pages all ask.
        return $this->open ??= $this->songs()->filter(self::isOpen(...))->values();
    }

    /** @var Collection<int, Template>|null */
    private ?Collection $open = null;

    /**
     * The open songs (self::open()) as the song pages pick by them, in title order: slug, title, genres and difficulty,
     * without loading every song's notes. Building self::open() reads all 117 current versions, 3.6 MB of JSON, and was
     * most of a song page's time. Kept a day in the cache under the catalogue's fingerprint, so a new version, a review,
     * a withdrawal or a rename reads it afresh at once.
     *
     * @return list<array{slug: string, title: string, aliases: list<string>, genre: list<string>, difficulty: string}>
     */
    public function openIndex(): array
    {
        return $this->openIndex ??= self::kept('catalogue.open-index.'.$this->fingerprint(), fn (): array => array_values($this->open()
            ->map(static function (Template $template): array {
                $data = (array) $template->currentVersion?->data;

                return [
                    'slug' => (string) $template->slug,
                    'title' => (string) $template->title,
                    // Its other names (the site's song search finds it by them).
                    'aliases' => array_values(array_filter((array) ($data['aliases'] ?? []), 'is_string')),
                    'genre' => array_values(array_filter((array) ($data['genre'] ?? []), 'is_string')),
                    'difficulty' => is_string($data['difficulty'] ?? null) ? $data['difficulty'] : '',
                ];
            })->all()));
    }

    /** @var list<array{slug: string, title: string, aliases: list<string>, genre: list<string>, difficulty: string}>|null */
    private ?array $openIndex = null;

    /**
     * The library's songs (self::songs()) as the app's catalogue sends them, without their voices or season
     * (CatalogueSongResource::fixed): kept a day under the catalogue's fingerprint and this build (whose words name the
     * songs' titles in other languages), so the library never reads all 117 versions' notes for a request.
     *
     * @return list<array<string, mixed>>
     */
    public function listing(): array
    {
        return $this->listed()['songs'];
    }

    /**
     * self::listing() and self::versionListing(), from one read of every live song (a song's versions, SongVersions, are
     * told apart by their files), kept together a day under the catalogue's fingerprint and this build.
     *
     * @return array{songs: list<array<string, mixed>>, versions: array<string, array<string, mixed>>}
     */
    private function listed(): array
    {
        $key = 'catalogue.listing.'.$this->fingerprint();

        return $this->listed ??= self::kept($key, function (): array {
            $all = Template::query()->listed()->with('currentVersion')->whereNotNull('current_version_id')->orderBy('title')->get();
            $isVersion = static fn (Template $template): bool => SongVersions::of($template) !== null;
            $songs = $all->reject($isVersion);
            $versions = $all->filter($isVersion);

            return [
                'songs' => array_values($songs->map(static fn (Template $template): array => CatalogueSongResource::fixed($template))->all()),
                'versions' => $versions->mapWithKeys(static fn (Template $template): array => [(string) $template->slug => [...CatalogueSongResource::fixed($template), '_versionOf' => SongVersions::of($template)]])->all(),
            ];
        });
    }

    /** @var array{songs: list<array<string, mixed>>, versions: array<string, array<string, mixed>>}|null */
    private ?array $listed = null;

    /**
     * Kept a day in the cache under `$key`, which names the songs, and the build: every kept answer is code-shaped, and
     * one kept from the build before a deploy broke /songs for hours (the open index without its new `aliases`, Sentry
     * PHP-LARAVEL-E, 2026-12-11). A
     * developer's machine with no build (APP_BUILD unset) builds afresh each request instead: its code changes without a
     * new build, so a kept answer would show the last code's shape for a day (marketing2's stale /songs, 2026-11-14).
     *
     * @template T
     *
     * @param  \Closure(): T  $build
     * @return T
     */
    public static function kept(string $key, \Closure $build): mixed
    {
        if (app()->isLocal() && (string) config('app.build') === '') {
            return $build();
        }

        return Cache::remember($key.'@'.(string) config('app.build'), now()->addDay(), $build);
    }

    /**
     * self::kept() for several keys with one read of the cache: `$build` gets the keys not kept yet and answers a value for
     * each.
     *
     * @template T
     *
     * @param  list<string>  $keys
     * @param  \Closure(list<string>): array<string, T>  $build
     * @return array<string, T>
     */
    public static function keptMany(array $keys, \Closure $build): array
    {
        if ($keys === []) {
            return [];
        }
        if (app()->isLocal() && (string) config('app.build') === '') {
            return $build($keys);
        }

        $suffix = '@'.(string) config('app.build');
        $found = [];
        foreach (Cache::many(array_map(static fn (string $key): string => $key.$suffix, $keys)) as $key => $value) {
            if ($value !== null) {
                $found[substr((string) $key, 0, -strlen($suffix))] = $value;
            }
        }
        $missing = array_values(array_diff($keys, array_keys($found)));
        if ($missing === []) {
            return $found;
        }
        $built = $build($missing);
        Cache::putMany(collect($built)->mapWithKeys(static fn (mixed $value, string $key): array => [$key.$suffix => $value])->all(), now()->addDay());

        return [...$found, ...$built];
    }

    /** What self::open() and self::songs() are made of, in one cheap row: which versions are current (a version never changes), reviewed and live. Once a request. */
    public function fingerprint(): string
    {
        return $this->fingerprint ??= $this->readFingerprint();
    }

    private ?string $fingerprint = null;

    private function readFingerprint(): string
    {
        $row = DB::table('templates')
            ->leftJoin('template_versions', 'template_versions.id', '=', 'templates.current_version_id')
            ->whereNull('templates.owner_id')
            ->selectRaw('count(*) as songs, coalesce(sum(templates.current_version_id), 0) as versions, coalesce(sum(templates.withdrawn_at is null), 0) as live, '
                .'coalesce(sum(template_versions.reviewed), 0) as reviewed, max(templates.updated_at) as touched')
            ->first();

        return hash('xxh128', (string) json_encode($row));
    }

    /** Whether the public site may show this song (self::open()). */
    public static function isOpen(Template $template): bool
    {
        return $template->owner_id === null && $template->withdrawn_at === null && $template->current_version_id !== null
            && $template->currentVersion?->reviewed === true && SongParts::publicDomain((array) $template->currentVersion->data);
    }

    /** @var array<int, list<int>> the songs shared with each person's choir groups */
    private array $grouped = [];

    /**
     * The library's size as the site says it: the songs it may show (self::open()), every one free
     * with an account (docs/pricing-plan.md, top).
     */
    public function songCount(): int
    {
        // Kept under the songs' fingerprint (one cheap row): the landing and the pricing page say the number on every
        // visit, and counting from self::open() read every song's whole current version (0.3 to 1 s in production,
        // 2026-11-23), so it's read again only when a song changes.
        return (int) self::kept('catalogue.song-count.'.$this->fingerprint(), fn (): int => $this->open()->count());
    }

    public function mayStart(Template $template, ?User $user): bool
    {
        return $this->grant($template, $user) !== null;
    }

    /**
     * Why someone may have a library song's notes and voices (contract/api.md, "Plus and billing"):
     * one of the free songs the app bundles (anyone, signed out too), Hillel and the editor (never
     * counted toward the daily cap), or any signed-in account (since 2026-11-07 every library song
     * is free with an account); null signed out.
     *
     * @return 'free'|'admin'|'account'|null
     */
    public function grant(Template $template, ?User $user): ?string
    {
        return match (true) {
            $template->access === TemplateAccess::Free => 'free',
            $user === null => null,
            $user->is_admin || $user->is_editor => 'admin',
            default => 'account',
        };
    }

    /**
     * The song is shared with a choir group the person is in (as its director or a member).
     */
    public function inGroup(Template $template, User $user): bool
    {
        // Not one taken down (hidden): that's gone from its groups too.
        $this->grouped[$user->id] ??= array_values(GroupSong::query()->whereHas('group.members', fn ($query) => $query->where('user_id', $user->id))->whereHas('template', fn ($query) => $query->whereNull('hidden_at'))->pluck('template_id')->map(fn (mixed $id): int => (int) $id)->all());

        return in_array($template->id, $this->grouped[$user->id], true);
    }

    /**
     * Every published version of each part, for these template versions, keyed by
     * "versionId:part": the default first, then the newest. Recorded voices only, unless `$ai` (the
     * ai_voices switch for whoever asks: AiGuides::on) adds the AI guides of consented voices.
     *
     * @param  array<int, int>  $versionIds
     * @return Collection<string, Collection<int, TemplateGuide>>
     */
    public function guides(array $versionIds, bool $ai = false): Collection
    {
        return AiGuides::shownWith($ai)
            ->with(['submission.assignment.singer.user', 'creditUser', 'aiVoice'])
            ->whereIn('template_version_id', $versionIds)
            ->orderByDesc('is_default')
            ->orderByDesc('published_at')
            ->orderByDesc('id')
            ->get()
            ->toBase()
            ->groupBy(static fn (TemplateGuide $guide): string => $guide->template_version_id.':'.$guide->part_key);
    }
}
