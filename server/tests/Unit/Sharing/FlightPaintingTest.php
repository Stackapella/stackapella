<?php

declare(strict_types=1);

namespace Tests\Unit\Sharing;

use App\Models\Template;
use App\Models\TemplateVersion;
use App\Support\Sharing\FlightPainting;
use Illuminate\Support\Facades\File;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/** Which of our paintings a shared flight shows: the world the game flies its song through. */
final class FlightPaintingTest extends TestCase
{
    public function test_the_lists_are_the_games_own(): void
    {
        $js = (string) file_get_contents(rtrim((string) config('app.web_path'), '/').'/js/flight-world/books/1.js');
        // The first book's songs, and those a later one names (books/7.js: a song there is put with its own world from then on).
        $songs = implode("\n", array_map(
            static fn (string $book): string => preg_match('/\n {4}songs: \{(.*?)\n {4}\},/s', File::get($book), $list) === 1 ? $list[1] : '',
            File::glob(rtrim((string) config('app.web_path'), '/').'/js/flight-world/books/*.js'),
        ));
        $genres = (string) preg_replace('/^.*?\n {4}genres: \[(.*?)\n {4}\],.*$/s', '$1', $js);

        preg_match_all("/^\s*'?([a-z-]+)'?: '([a-z]+)',/m", $songs, $found);
        $this->assertSame(array_combine($found[1], $found[2]), FlightPainting::SONGS);

        preg_match_all("/^\s*\['([a-z]+)', \[(.*?)\]\],/m", $genres, $found);
        $lists = array_map(static function (string $names): array {
            preg_match_all('/"([^"]+)"|\'([^\']+)\'/', $names, $each);

            return array_map(static fn (string $a, string $b): string => $a !== '' ? $a : $b, $each[1], $each[2]);
        }, $found[2]);
        $this->assertSame(array_combine($found[1], $lists), FlightPainting::GENRES);
        $this->assertStringContainsString("\n    world: '".FlightPainting::DEFAULT."',", $js);
    }

    public function test_its_moments_are_the_games_own(): void
    {
        // Every book's: one that came later is as rare a thing to have met (a `gift`: the northern lights).
        $js = implode("\n", array_map(File::get(...), File::glob(rtrim((string) config('app.web_path'), '/').'/js/flight-world/books/*.js')));
        preg_match_all("/\b([a-zA-Z]+): \{ tier: '(?:rare|legend|gift)'/", $js, $names);

        $this->assertEqualsCanonicalizing(array_values(array_unique($names[1])), FlightPainting::MOMENTS);
        $this->assertSame('comet', FlightPainting::known('comet'));

        foreach (['../comet', 'nothing', '', null, 7] as $odd) {
            $this->assertNull(FlightPainting::known($odd));
        }
    }

    public function test_a_flight_with_a_moment_shows_our_painting_of_it_and_any_other_its_worlds(): void
    {
        $web = sys_get_temp_dir().'/flight-paintings-'.bin2hex(random_bytes(6));
        File::ensureDirectoryExists("{$web}/icons/og/fly/moments");
        File::ensureDirectoryExists("{$web}/icons/og/fly/worlds");
        config(['app.web_path' => $web]);
        $song = static fn (string $slug, array $genres): TemplateVersion => (new TemplateVersion)->forceFill(['data' => ['genre' => $genres]])->setRelation('template', (new Template)->forceFill(['slug' => $slug]));
        $grace = $song('amazing-grace', ['Hymn']);

        try {
            $this->assertNull(FlightPainting::path($grace, 'comet'));
            foreach (['moments/comet-valley', 'moments/comet-river', 'worlds/valley', 'worlds/winter'] as $one) {
                File::put("{$web}/icons/og/fly/{$one}.jpg", 'x');
            }
            $this->assertSame("{$web}/icons/og/fly/moments/comet-valley.jpg", FlightPainting::path($grace, 'comet'));
            $this->assertSame("{$web}/icons/og/fly/moments/comet-river.jpg", FlightPainting::path($song('shenandoah', []), 'comet'), 'nothing built where nothing may be');
            $this->assertSame("{$web}/icons/og/fly/moments/comet-river.jpg", FlightPainting::path($song('skye-boat-song', []), 'comet'), 'the sea has the river\'s, where it has none of its own');
            $this->assertSame("{$web}/icons/og/fly/worlds/winter.jpg", FlightPainting::path($song('silent-night', ['Christmas']), 'comet'), 'never a green valley for a carol');
            $this->assertSame("{$web}/icons/og/fly/worlds/valley.jpg", FlightPainting::path($grace, '../comet'));
            $this->assertSame("{$web}/icons/og/fly/worlds/valley.jpg", FlightPainting::path($grace));
        } finally {
            File::deleteDirectory($web);
        }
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
        yield 'a country of its own' => ['twinkle-twinkle-little-star', ['Lullaby', "Children's"], 'starlit'];
        yield 'a song named in a later book' => ['america-the-beautiful', ['Patriotic', 'American', 'Hymn'], 'mountains'];
        yield 'a carol in snow' => ['silent-night', ['Hymn', 'Christmas'], 'winter'];
        yield 'a Jewish song never in snow, whatever else it is' => ['maoz-tzur', ['Christmas', 'Jewish'], 'hills'];
        yield 'one genre, not a list' => ['wade-in-the-water', 'Spiritual', 'river'];
        yield 'any other' => ['amazing-grace', ['Hymn'], 'valley'];
    }
}
