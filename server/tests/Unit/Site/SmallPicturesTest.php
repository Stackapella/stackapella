<?php

declare(strict_types=1);

namespace Tests\Unit\Site;

use App\Support\Pages\VibratoPage;
use App\Support\Site\FirstLesson;
use App\Support\Site\SmallPictures;
use App\Support\Site\Title;
use PHPUnit\Framework\TestCase;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;
use SplFileInfo;

/** The numbers behind the small drawings on the public pages, so none of their arithmetic is in a view. */
final class SmallPicturesTest extends TestCase
{
    public function test_a_rules_wave_keeps_its_width_or_grows_smaller(): void
    {
        $far = static function (string $rule, bool $last): float {
            preg_match_all('/L[\d.]+ ([\d.]+)/', SmallPictures::rule($rule), $found);
            $half = array_chunk(array_map(floatval(...), $found[1]), 48)[$last ? 1 : 0];

            return max($half) - min($half);
        };

        $this->assertEqualsWithDelta($far('same', false), $far('same', true), 0.2);
        $this->assertLessThan($far('half', false) * 0.75, $far('half', true));
        $this->assertLessThan($far('same', true), $far('inside', true));
    }

    public function test_a_waves_dot_stands_where_the_wave_ends(): void
    {
        foreach ([['shape' => 'bloom', 'rate' => 6.1, 'from' => 0.9, 'tau' => 0.35], ['shape' => 'even', 'rate' => 5.3]] as $wave) {
            $spec = [...$wave, 'w' => 600, 'h' => 240, 'secs' => 3, 'cents' => 50, 'scale' => 1.2, 'n' => 360];
            preg_match('/L600 ([\d.]+)$/', VibratoPage::path($spec), $found);

            $this->assertEqualsWithDelta((float) ($found[1] ?? -1) / 240 * 100, VibratoPage::end($spec), 0.1);
        }
    }

    public function test_the_paper_airplane_is_only_on_the_games_own_pages(): void
    {
        $views = dirname(__DIR__, 3).'/resources/views';
        foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($views, RecursiveDirectoryIterator::SKIP_DOTS)) as $file) {
            if ($file instanceof SplFileInfo && preg_match('/fl(y|ight)/', $file->getFilename()) !== 1) {
                $this->assertStringNotContainsString('home/plane', (string) file_get_contents($file->getPathname()), $file->getFilename().': the plane belongs to the game (Hillel, 2026-12-25)');
            }
        }
    }

    public function test_the_wobble_is_one_closed_band_that_runs_even_at_its_end(): void
    {
        $path = SmallPictures::wobble();

        $this->assertStringStartsWith('M0 ', $path);
        $this->assertStringEndsWith('Z', $path);
        $this->assertStringContainsString('L200 7L200 33L', $path);
    }

    public function test_pure_intervals_stand_off_the_piano_by_their_own_cents(): void
    {
        [$octave, $fifth, $third] = SmallPictures::pure([['Octave', '2:1', 'The same'], ['Fifth', '3:2', '1.96 cents wider'], ['Major third', '5:4', '13.69 cents narrower']]);

        $this->assertSame(['name' => 'Octave', 'say' => 'The same', 'from' => 50.0, 'long' => 0.0], $octave);
        $this->assertSame([50.0, 6.6], [$fifth['from'], $fifth['long']]); // to the right of the piano's line, 1.96 of 13.69
        $this->assertSame([4.0, 46.0], [$third['from'], $third['long']]); // to its left, the longest
    }

    public function test_a_units_lessons_stand_along_its_path(): void
    {
        $places = FirstLesson::places(5);

        $this->assertSame([12.5, 31.25, 50.0, 68.75, 87.5], array_column($places, 'x'));
        $this->assertStringStartsWith($places[0]['x'].','.$places[0]['y'].' ', FirstLesson::path());
        $this->assertCount(2, FirstLesson::places(1)); // a path has two ends
    }

    public function test_a_word_with_a_hyphen_stays_whole_and_is_escaped(): void
    {
        $this->assertSame('<span class="pp-nobr">four-part</span> &lt;b&gt;', (string) Title::whole('four-part <b>'));
        $this->assertSame('1-2 and more', (string) Title::whole('1-2 and more'));
    }
}
