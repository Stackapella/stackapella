<?php

declare(strict_types=1);

namespace Tests\Unit\Site;

use App\Support\Pages\LessonLine;
use App\Support\Site\Title;
use PHPUnit\Framework\TestCase;

/** A lesson page's small picture: the lesson's own first exercise, and nothing for a lesson without one. */
final class LessonLineTest extends TestCase
{
    public function test_notes_are_drawn_as_ribbons_with_the_line_through_them(): void
    {
        $line = LessonLine::of([['kind' => 'learn'], ['exercise' => ['notes' => [
            ['beat' => 0, 'length' => 1, 'step' => 0, 'listenOnly' => true],
            ['beat' => 4, 'length' => 1, 'step' => 0],
            ['beat' => 5, 'length' => 1, 'step' => 4],
            ['beat' => 6, 'length' => 2, 'step' => 7],
        ]]]]);

        $this->assertNotNull($line);
        $this->assertCount(3, $line['ribbons'], 'the notes you sing, not the ones you only hear');
        $this->assertStringStartsWith('M14 ', $line['line']);
        $this->assertLessThan(0.5, $line['end'], 'it ends on its highest note, above the middle');
    }

    public function test_a_wave_is_drawn_inside_its_width_and_shrinks_with_it(): void
    {
        $heights = static function (string $path, float $from, float $to): float {
            preg_match_all('/[ML]([\d.]+) ([\d.]+)/', $path, $m);
            $ys = array_filter(array_combine($m[1], array_map('floatval', $m[2])), static fn (string|int|float $x): bool => (float) $x >= $from && (float) $x <= $to, ARRAY_FILTER_USE_KEY);

            return $ys === [] ? 0.0 : max($ys) - min($ys);
        };
        $line = LessonLine::of([['exercise' => ['target' => [['kind' => 'wave', 'seconds' => 3, 'hz' => 4, 'cents' => 50], ['kind' => 'wave', 'seconds' => 3, 'hz' => 4, 'cents' => 20]]]]]);

        $this->assertNotNull($line);
        $this->assertGreaterThan(2 * $heights($line['line'], 300, LessonLine::TO), $heights($line['line'], 14, 100));
        $this->assertCount(1, $line['ribbons']);
    }

    public function test_a_long_wave_is_drawn_with_few_enough_turns_to_see_it_shrink(): void
    {
        $wave = static fn (int $cents): array => ['kind' => 'wave', 'seconds' => 4, 'hz' => 4, 'cents' => $cents];
        $line = LessonLine::of([['exercise' => ['target' => [$wave(40), $wave(30), $wave(20)]]]]);

        $this->assertNotNull($line);
        preg_match_all('/[ML][\d.]+ ([\d.]+)/', $line['line'], $m);
        $over = array_map(static fn (string $y): bool => (float) $y < 85, $m[1]);
        $turns = count(array_filter(array_keys($over), static fn (int $i): bool => $i > 0 && $over[$i] && ! $over[$i - 1]));
        $this->assertGreaterThanOrEqual(11, $turns);
        $this->assertLessThanOrEqual(13, $turns);
    }

    public function test_a_lesson_with_nothing_to_draw_has_no_picture(): void
    {
        $this->assertNull(LessonLine::of([]));
        $this->assertNull(LessonLine::of([['kind' => 'choose'], ['exercise' => ['rounds' => 3]], ['exercise' => ['target' => [['kind' => 'free', 'seconds' => 5]]]]]));
    }

    public function test_a_heading_ends_in_its_red_phrase(): void
    {
        $this->assertSame('practicing in tune', Title::tail('Drone tones for practicing in tune'));
        $this->assertSame('Start here', Title::tail('Never sung harmony? Start here'));
        $this->assertSame('by side', Title::tail('Side by side'));
        $this->assertSame('comfortable note', Title::tail('Start with your comfortable note'));
        $this->assertSame('', Title::tail('Drone'));
    }
}
