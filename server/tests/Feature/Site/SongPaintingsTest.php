<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Support\Pages\SongMedia;
use App\Support\Pages\SongPaintings;
use App\Support\Pages\SongPictures;
use App\Support\Templates\Catalogue;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Once;
use Tests\Support\BetaFixtures;
use Tests\TestCase;

/**
 * Every song's featured picture is a watercolor painted from its photo (Hillel, 2026-12-24: "we gave each song a header
 * image. have the animator convert each to a watercolor style"; SongPaintings), and a song without its painting shows the
 * photo, never an empty frame.
 */
final class SongPaintingsTest extends TestCase
{
    use BetaFixtures;
    use RefreshDatabase;

    private ?string $dir = null;

    protected function setUp(): void
    {
        parent::setUp();
        config(['app.is_nexus' => true, 'app.coming_soon' => false]);
    }

    protected function tearDown(): void
    {
        if ($this->dir !== null) {
            File::deleteDirectory($this->dir);
        }
        app()->setLocale('en');
        parent::tearDown();
    }

    public function test_every_song_with_a_picture_has_its_painting_in_every_size_with_words_in_both_languages(): void
    {
        $paintings = SongPaintings::all();
        $this->assertSame([], array_values(array_diff(array_keys(SongPictures::SCENES), array_keys($paintings))), 'songs with a picture and no painting');

        foreach ($paintings as $slug => $painting) {
            $name = (string) ($painting['picture'] ?? '');
            $record = SongMedia::records($slug)[$name] ?? null;
            $this->assertNotNull($record, "$slug: painted from picture $name, which has no record");
            $this->assertContains($name, SongPictures::SCENES[$slug] ?? [], "$slug: painted from picture $name, which isn't one of its scenes");

            foreach ([...array_map(static fn (int $w): string => "wc-$w", SongMedia::WIDTHS), ...(isset($painting['wide']) ? ['wc-wide-960', 'wc-wide-1440'] : [])] as $size) {
                $this->assertNotNull(SongMedia::served($slug, "$name-$size.webp"), "$slug: no $name-$size.webp");
            }
            foreach (['focus', ...array_intersect(['wide', 'strip'], array_keys($painting))] as $place) {
                $this->assertMatchesRegularExpression('/^\d{1,3}% \d{1,3}%$/', (string) ($painting[$place] ?? ''), "$slug: $place");
            }
            $this->assertStringStartsWith('Painted from ', (string) ($painting['credit'] ?? ''), $slug);

            foreach (['en', 'es'] as $language) {
                $this->assertNotSame('', trim((string) ($painting['alt'][$language] ?? '')), "$slug: no alt in $language");
                app()->setLocale($language);
                $picture = SongPictures::featured($slug);
                $this->assertNotNull($picture, $slug);
                $this->assertStringContainsString("/song-media/$slug/$name-wc-", $picture['src'], "$slug: its card shows the photo");
                $this->assertStringNotContainsString('1440', $picture['srcset'], $slug);
                $this->assertSame($painting['alt'][$language], $picture['alt'], $slug);
                $this->assertGreaterThan(0, $picture['width'] * $picture['height'], $slug);
            }
        }
        // The library's open songs, and what their cards show.
        $this->catalogue();
        app()->setLocale('en');
        foreach (app(Catalogue::class)->openIndex() as $song) {
            $picture = SongPictures::featured($song['slug']);
            $this->assertTrue($picture === null || str_contains($picture['src'], '-wc-'), $song['slug'].': its card shows the photo');
        }
    }

    public function test_a_cc_by_photos_painting_always_has_its_credit_and_licence_in_the_pages_language(): void
    {
        $credited = 0;
        foreach (SongPaintings::all() as $slug => $painting) {
            $asks = (SongMedia::records($slug)[(string) $painting['picture']]['licence'] ?? null) === 'CC-BY-4.0';
            app()->setLocale('en');
            $english = SongPictures::featured($slug);
            app()->setLocale('es');
            $spanish = SongPictures::featured($slug);
            if (! $asks) {
                $this->assertNull($english['credit'] ?? null, $slug);

                continue;
            }
            $credited++;
            $this->assertSame($painting['credit'], $english['credit'] ?? null, "$slug: pages.songs.painted says otherwise than paintings.json");
            $this->assertStringStartsWith('Pintada a partir de ', (string) ($spanish['credit'] ?? ''), "$slug: no Spanish credit (lang/es/pages.json)");
            $this->assertSame(['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'], [$spanish['licenceName'] ?? null, $spanish['licenceUrl'] ?? null], $slug);

            $html = view('site._song-picture', ['picture' => $spanish, 'song' => ['slug' => $slug, 'title' => 'A song', 'line' => null], 'background' => true, 'class' => 'sb-pic', 'sizes' => '240px'])->render();
            $this->assertStringContainsString('<a href="https://creativecommons.org/licenses/by/4.0/" rel="license">CC BY 4.0</a>', $html, $slug);
            $this->assertStringContainsString(e((string) $spanish['creditBefore']), $html, $slug);
        }
        $this->assertGreaterThan(0, $credited);
    }

    public function test_a_wide_frame_gets_the_wide_painting_with_its_own_centre(): void
    {
        $church = SongPictures::featured('amazing-grace');
        $this->assertStringContainsString('2-wc-wide-960.webp', $church['src'] ?? '');
        $this->assertSame(SongPaintings::all()['amazing-grace']['wide'], $church['focus'] ?? null);
        // A frame that isn't wide gets the ordinary one.
        $snapshot = SongPictures::featured('amazing-grace', wide: false);
        $this->assertStringContainsString('2-wc-960.webp', $snapshot['src'] ?? '');
        $this->assertSame(SongPaintings::all()['amazing-grace']['focus'], $snapshot['focus'] ?? null);
        $this->assertStringContainsString('6-wc-480.webp', SongPictures::featured('row-row-row')['srcset'] ?? '');
    }

    public function test_a_narrow_strip_is_its_own_small_file_where_there_is_one(): void
    {
        $this->dir = storage_path('framework/testing/paintings-'.getmypid());
        File::deleteDirectory($this->dir);
        File::copyDirectory(config('content.stories').'/media/amazing-grace', $this->dir.'/media/amazing-grace');
        File::put($this->dir.'/paintings.json', (string) json_encode(['amazing-grace' => SongPaintings::all()['amazing-grace']]));
        config(['content.stories' => $this->dir]);
        Once::flush();
        $file = $this->dir.'/media/amazing-grace/2-wc-strip.webp';
        $strip = static fn (): string => view('site._song-picture', ['picture' => SongPictures::featured('amazing-grace'), 'song' => ['slug' => 'amazing-grace', 'title' => 'Amazing Grace', 'line' => null], 'background' => true, 'strip' => true, 'class' => 'sb-pic', 'sizes' => '240px'])->render();

        // Without one, the picture itself, centred for a strip.
        File::delete($file);
        $this->assertNull(SongPictures::featured('amazing-grace')['cut'] ?? null);
        $this->assertStringContainsString('2-wc-wide-960.webp', $strip());
        $this->assertStringContainsString('srcset=', $strip());

        File::copy($this->dir.'/media/amazing-grace/2-wc-480.webp', $file);
        $this->assertSame($file, SongMedia::served('amazing-grace', '2-wc-strip.webp'));
        $html = $strip();
        $this->assertStringContainsString('src="/song-media/amazing-grace/2-wc-strip.webp?v=', $html);
        $this->assertStringNotContainsString('srcset=', $html);
        $this->assertStringNotContainsString('2-wc-wide', $html);
        $this->assertSame(1, substr_count($html, '<img'));
        // A frame that isn't a strip never gets it.
        $this->assertStringNotContainsString('strip', (string) (SongPictures::featured('amazing-grace')['src'] ?? ''));
        $this->assertNull(SongMedia::served('amazing-grace', '2-strip.webp'));
    }

    public function test_a_song_without_its_painting_shows_its_photo(): void
    {
        $this->dir = storage_path('framework/testing/paintings-'.getmypid());
        File::deleteDirectory($this->dir);
        File::copyDirectory(config('content.stories').'/media/amazing-grace', $this->dir.'/media/amazing-grace');
        $painting = SongPaintings::all()['amazing-grace'];
        config(['content.stories' => $this->dir]);
        $write = function (array $list): void {
            File::put($this->dir.'/paintings.json', (string) json_encode($list));
            Once::flush();
        };

        $write(['amazing-grace' => $painting]);
        $this->assertStringContainsString('2-wc-wide-960.webp', SongPictures::featured('amazing-grace')['src'] ?? '');

        // Its small file is offered where the content has one, and isn't missed where it hasn't.
        $small = $this->dir.'/media/amazing-grace/2-wc-wide-480.webp';
        File::delete($small);
        $this->assertStringNotContainsString('480w', SongPictures::featured('amazing-grace')['srcset'] ?? '');
        File::copy($this->dir.'/media/amazing-grace/2-wc-480.webp', $small);
        $this->assertMatchesRegularExpression('#2-wc-wide-480\.webp\S* 480w, \S*2-wc-wide-960\.webp\S* 960w$#', SongPictures::featured('amazing-grace')['srcset'] ?? '');

        // The wide one missing: the ordinary painting, with its own centre.
        File::delete($this->dir.'/media/amazing-grace/2-wc-wide-960.webp');
        $picture = SongPictures::featured('amazing-grace');
        $this->assertStringContainsString('2-wc-960.webp', $picture['src'] ?? '');
        $this->assertSame($painting['focus'], $picture['focus'] ?? null);

        // A size missing, no entry, one of another picture, or no list at all: the photo, with the photo's own words.
        File::delete($this->dir.'/media/amazing-grace/2-wc-480.webp');
        $photo = SongPictures::featured('amazing-grace');
        $this->assertStringContainsString('/2-960.webp', $photo['src'] ?? '');
        $this->assertStringNotContainsString('watercolor', $photo['alt'] ?? '');
        foreach ([[], ['amazing-grace' => ['picture' => '9'] + $painting]] as $list) {
            $write($list);
            $this->assertSame($photo, SongPictures::featured('amazing-grace'));
        }
        File::delete($this->dir.'/paintings.json');
        Once::flush();
        $this->assertSame($photo, SongPictures::featured('amazing-grace'));
    }
}
