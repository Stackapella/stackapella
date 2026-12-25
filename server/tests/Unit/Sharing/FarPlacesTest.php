<?php

declare(strict_types=1);

namespace Tests\Unit\Sharing;

use Tests\TestCase;

/**
 * The places on the horizon of Fly the Song (web/js/flight-world/far-places.js; docs/design-rules.md, "A song's own place stands on its
 * horizon"), checked against the songs' own files. Hillel, 2026-12-25: a church or an old city may stand there when it's in the song's own
 * painting; a spiritual and a Jewish song get landscapes only.
 */
final class FarPlacesTest extends TestCase
{
    /** The genres that say so, in the songs' files. */
    private const LAND_ALONE = ['spiritual', 'jewish', 'yiddish'];

    private const BUILDINGS = '/church|chapel|abbey|cathedral|temple|synagogue|mosque|castle|palace|city|cities|town|village|tower|spire|house|bridge|wall|ruin|cross/i';

    /** @return array<string, array{of: string, built: bool}> */
    private function places(): array
    {
        $file = (string) file_get_contents(base_path('../web/js/flight-world/far-places.js'));
        preg_match_all('/^    \'([a-z0-9-]+)\': \{.*? of: (?:\'([^\']+)\'|"([^"]+)")(, built: true)?,/m', $file, $all, PREG_SET_ORDER | PREG_UNMATCHED_AS_NULL);
        $this->assertCount(substr_count($file, ' horizon: '), $all, 'every place says what it is');

        $places = [];
        foreach ($all as [, $song, $one, $other, $built]) {
            $places[(string) $song] = ['of' => $one ?? (string) $other, 'built' => $built !== null];
        }

        return $places;
    }

    /** @return array<string, list<string>> every song's genres, by its id */
    private function genres(): array
    {
        $genres = [];
        foreach ([...glob(base_path('../web/templates/*.json')) ?: [], ...glob(database_path('templates/*.json')) ?: []] as $file) {
            $song = json_decode((string) file_get_contents($file), true);
            if (is_array($song) && is_string($song['id'] ?? null)) {
                $genres[$song['id']] = array_values(array_map(static fn (mixed $name): string => is_string($name) ? mb_strtolower(trim($name)) : '', (array) ($song['genre'] ?? [])));
            }
        }

        return $genres;
    }

    public function test_nothing_is_built_on_the_horizon_of_a_spiritual_or_a_jewish_song(): void
    {
        $places = $this->places();
        $alone = array_keys(array_filter($this->genres(), static fn (array $names): bool => array_intersect(self::LAND_ALONE, $names) !== []));
        foreach (['deep-river', 'swing-low', 'michael-row', 'maoz-tzur', 'adon-olam'] as $song) {
            $this->assertContains($song, $alone, "$song: its file says what it is");
        }

        foreach ($alone as $song) {
            if (! isset($places[$song])) {
                continue;
            }
            $this->assertFalse($places[$song]['built'], "$song: landscapes only, and {$places[$song]['of']} is built");
            $this->assertDoesNotMatchRegularExpression(self::BUILDINGS, $places[$song]['of'], "$song: landscapes only");
        }
    }

    public function test_what_is_built_says_so_and_the_game_keeps_to_the_same_genres(): void
    {
        foreach ($this->places() as $song => ['of' => $of, 'built' => $built]) {
            $this->assertSame(preg_match(self::BUILDINGS, $of) === 1, $built, "$song: $of");
        }

        preg_match('/const LAND_ALONE = \[([^\]]+)\]/', (string) file_get_contents(base_path('../web/js/flight-world/far-places.js')), $list);
        $this->assertSame(self::LAND_ALONE, explode(', ', str_replace("'", '', $list[1] ?? '')));
    }

    public function test_every_place_is_a_song_with_a_small_picture_that_needs_no_credit(): void
    {
        $genres = $this->genres();
        $paintings = (string) file_get_contents(base_path('../web/js/fly-song-painting.js'));

        foreach (array_keys($this->places()) as $song) {
            $this->assertArrayHasKey($song, $genres, "$song: a song of ours");
            $picture = base_path("../web/icons/fly/far/$song.webp");
            $this->assertFileExists($picture);
            $this->assertLessThan(18 * 1024, filesize($picture), "$song: small");
            $this->assertSame(1, preg_match('/^        "'.preg_quote($song, '/').'": "([^"]*)",?$/m', $paintings, $line), "$song: it has its painting in the game");
            $this->assertCount(5, explode('|', $line[1] ?? ''), "$song: a painting whose license asks for a credit is never in a video, which shows the horizon");
        }
        $this->assertSameSize($this->places(), glob(base_path('../web/icons/fly/far/*.webp')) ?: [], 'no picture is left over');
    }
}
