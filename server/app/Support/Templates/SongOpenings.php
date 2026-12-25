<?php

declare(strict_types=1);

namespace App\Support\Templates;

use App\Models\Template;
use App\Models\TemplateVersion;
use App\Support\Pages\SongParts;
use App\Support\Rights\RightsHere;
use Illuminate\Support\Collection;

/**
 * The openings the app's song tiles draw (templates.openings), for a few library songs by slug. An opening is notes and
 * words, so only an open song has one here (Catalogue::isOpen: what the public song pages show), and never where the song
 * is withheld; admins and editors get every song's. Each version's is worked out once and kept (a version never changes),
 * so a request reads no song's notes.
 */
final class SongOpenings
{
    public function __construct(private readonly RightsHere $rights) {}

    /**
     * @param  list<string>  $slugs
     * @return list<array<string, mixed>> one for each song that has an opening here
     */
    public function of(array $slugs, string $country, bool $everything): array
    {
        $songs = Template::query()->listed()->whereNotNull('current_version_id')->whereIn('slug', $slugs)->orderBy('slug')->get(['id', 'slug', 'current_version_id']);
        $versions = TemplateVersion::query()->whereIn('id', $songs->pluck('current_version_id')->all())->get(['id', 'version', 'reviewed'])->keyBy('id');
        $kept = $this->kept(array_values($versions->keys()->map(static fn (mixed $id): int => (int) $id)->all()));

        if (! $everything) {
            $songs = $songs->filter(static fn (Template $song): bool => $versions->get($song->current_version_id)?->reviewed === true && ($kept[(int) $song->current_version_id]['publicDomain'] ?? false));
            $songs = $this->free($songs, $kept, $country);
        }

        $openings = [];
        foreach ($songs as $song) {
            $opening = $kept[(int) $song->current_version_id]['opening'] ?? null;
            if ($opening !== null) {
                $openings[] = ['id' => (string) $song->slug, 'version' => (int) $versions->get($song->current_version_id)?->version, ...$opening];
            }
        }

        return $openings;
    }

    /**
     * The songs not withheld in the country, as the library lists them. A song's other version (SongVersions) has rights
     * of its own, which RightsHere::withheldSlugs doesn't list, so those few are read.
     *
     * @param  Collection<int, Template>  $songs
     * @param  array<int, array{publicDomain: bool, isVersion: bool, opening: array<string, mixed>|null}>  $kept
     * @return Collection<int, Template>
     */
    private function free(Collection $songs, array $kept, string $country): Collection
    {
        if (! $this->rights->on() || $songs->isEmpty()) {
            return $songs;
        }
        $withheld = $this->rights->withheldSlugs($country);
        $isVersion = static fn (Template $song): bool => $kept[(int) $song->current_version_id]['isVersion'] ?? false;
        $others = $songs->filter($isVersion);
        $own = $songs->reject($isVersion);
        $read = $others->isEmpty() ? collect() : Template::query()->with('currentVersion')->whereIn('id', $others->pluck('id')->all())->get()
            ->filter(fn (Template $song): bool => $this->rights->withheld($song, $country) === null);

        return $own->reject(static fn (Template $song): bool => in_array($song->slug, $withheld, true))->concat($read)->values();
    }

    /**
     * What a tile needs of each version's file, by the version's id.
     *
     * @param  list<int>  $ids
     * @return array<int, array{publicDomain: bool, isVersion: bool, opening: array<string, mixed>|null}>
     */
    private function kept(array $ids): array
    {
        $prefix = 'song-opening.';
        $kept = Catalogue::keptMany(
            array_map(static fn (int $id): string => $prefix.$id, $ids),
            static fn (array $keys): array => TemplateVersion::query()->whereIn('id', array_map(static fn (string $key): int => (int) substr($key, strlen($prefix)), $keys))->get(['id', 'data'])
                ->mapWithKeys(static fn (TemplateVersion $version): array => [$prefix.$version->id => [
                    'publicDomain' => SongParts::publicDomain((array) $version->data),
                    'isVersion' => SongVersions::link((array) $version->data) !== null,
                    'opening' => SongOpening::of((array) $version->data),
                ]])->all(),
        );

        return collect($kept)->mapWithKeys(static fn (array $value, string $key): array => [(int) substr($key, strlen($prefix)) => $value])->all();
    }
}
