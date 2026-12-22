<?php

declare(strict_types=1);

namespace Tests\Unit\Sharing;

use App\Support\Sharing\FlightPainting;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/** Which of our paintings a shared flight shows: the world the game flies its song through. */
final class FlightPaintingTest extends TestCase
{
    public function test_the_lists_are_the_games_own(): void
    {
        $js = (string) file_get_contents(rtrim((string) config('app.web_path'), '/').'/js/flight-world/worlds.js');
        $songs = (string) preg_replace('/^.*?const SONGS = \{(.*?)\n\};.*$/s', '$1', $js);
        $genres = (string) preg_replace('/^.*?const GENRES = \[(.*?)\n\];.*$/s', '$1', $js);

        preg_match_all("/^\s*'?([a-z-]+)'?: '([a-z]+)',/m", $songs, $found);
        $this->assertSame(array_combine($found[1], $found[2]), FlightPainting::SONGS);

        preg_match_all("/^\s*\['([a-z]+)', \[(.*?)\]\],/m", $genres, $found);
        $lists = array_map(static function (string $names): array {
            preg_match_all('/"([^"]+)"|\'([^\']+)\'/', $names, $each);

            return array_map(static fn (string $a, string $b): string => $a !== '' ? $a : $b, $each[1], $each[2]);
        }, $found[2]);
        $this->assertSame(array_combine($found[1], $lists), FlightPainting::GENRES);
        $this->assertStringContainsString("const DEFAULT_WORLD = '".FlightPainting::DEFAULT."';", $js);
    }

    /** @param  list<string>|string  $genres */
    #[DataProvider('songs')]
    public function test_a_song_is_shown_in_its_world(string $slug, array|string $genres, string $world): void
    {
        $this->assertSame($world, FlightPainting::world($slug, $genres));
    }

    /** @return iterable<string, array{0: string, 1: list<string>|string, 2: string}> */
    public static function songs(): iterable
    {
        yield 'by name, before its genres' => ['shenandoah', ['Sea shanty', 'American'], 'river'];
        yield 'the British version is the same song' => ['abide-with-me-uk', ['Hymn'], 'evening'];
        yield 'a carol in snow' => ['silent-night', ['Hymn', 'Christmas'], 'winter'];
        yield 'a Jewish song never in snow, whatever else it is' => ['maoz-tzur', ['Christmas', 'Jewish'], 'hills'];
        yield 'one genre, not a list' => ['wade-in-the-water', 'Spiritual', 'river'];
        yield 'any other' => ['amazing-grace', ['Hymn'], 'valley'];
    }
}
