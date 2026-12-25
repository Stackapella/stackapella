<?php

declare(strict_types=1);

namespace Tests\Feature\Pages;

use App\Support\Pages\LineLanes;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Blade;
use Tests\Support\BetaFixtures;
use Tests\TestCase;

/** The first bars of a song drawn on a page that plays nothing (App\Support\Pages\LineLanes, components/site/lanes). */
final class LineLanesTest extends TestCase
{
    use BetaFixtures;
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->catalogue();
    }

    public function test_a_line_is_the_arrangements_own_notes_a_lane_a_voice(): void
    {
        $line = LineLanes::of('amazing-grace');

        $this->assertNotNull($line);
        $this->assertSame('Amazing Grace', $line['title']);
        $this->assertSame(['soprano', 'alto', 'tenor', 'bass'], array_column($line['parts'], 'key'));
        $this->assertSame([1, 2, 3, 4], array_column($line['parts'], 'color'));
        foreach ($line['parts'] as $part) {
            $this->assertNotSame([], $part['notes'], $part['key']);
            foreach ($part['notes'] as $note) {
                $this->assertLessThanOrEqual($line['beats'] + 0.01, $note['beat'] + $note['length'], 'every note ends on the drawing');
            }
        }
        $this->assertNull(LineLanes::of('no-such-song'));
    }

    public function test_the_drawing_is_one_picture_with_your_voice_ringed_and_one_note_at_the_line(): void
    {
        $line = LineLanes::of('amazing-grace');
        $this->assertNotNull($line);
        $html = Blade::render('<x-site.lanes :song="$line" label="In four parts" you="alto" :now="$now" roles />', ['line' => $line, 'now' => $line['parts'][1]['notes'][1]['beat']]);

        $this->assertSame(1, substr_count($html, 'role="img"'));
        $this->assertStringContainsString('aria-label="In four parts"', $html);
        $this->assertSame(1, substr_count($html, 's-is-you'));
        $this->assertSame(1, substr_count($html, 'class="is-now"'));
        $this->assertSame(4, substr_count($html, 'class="ln-still-bar"'));
        $this->assertStringContainsString(e(__('pages.landing.hero.roles.alto')), $html);
    }

    public function test_a_voice_as_its_red_line_ends_where_its_last_note_stands(): void
    {
        $line = LineLanes::of('amazing-grace');
        $this->assertNotNull($line);
        $trail = LineLanes::trail($line['parts'][0]['notes']);

        $this->assertMatchesRegularExpression('/^M-?[\d.]+ /', $trail);
        $this->assertSame('', LineLanes::trail([], on: true));
        $this->assertMatchesRegularExpression('/ L100 [\d.]+$/', LineLanes::trail($line['parts'][0]['notes'], on: true), 'on to the edge where asked');
        $html = Blade::render('<x-site.lanes :song="$line" label="You lead" trail="soprano" :tags="$tags" :full="$full" :keep="$keep" />', ['line' => $line, 'tags' => ['soprano' => 'You', 'alto' => 'AI'], 'full' => ['soprano'], 'keep' => ['soprano', 'alto']]);
        $this->assertStringContainsString($trail, $html);
        $this->assertSame(2, substr_count($html, 'class="ln-name"'), 'only the voices kept');
        $this->assertSame(1, substr_count($html, 'class="ln-tag ln-tag-full"'));
        $this->assertSame(1, substr_count($html, 'class="ln-tag"'));
    }

    public function test_a_line_ends_where_the_singer_breathes_not_in_the_next_lines_upbeat(): void
    {
        $line = LineLanes::of('happy-birthday');
        $this->assertNotNull($line);
        $words = array_column($line['parts'][0]['notes'], 'word');

        $this->assertSame(1, count(array_filter($words, static fn (string $word): bool => str_starts_with($word, 'Hap'))), 'the first line only');
        $this->assertStringStartsWith('you', (string) end($words));
        foreach ($line['parts'] as $part) {
            foreach ($part['notes'] as $note) {
                $this->assertLessThanOrEqual(100.1, $note['x'] + $note['w'], $part['key']);
            }
        }
        $grace = LineLanes::of('amazing-grace');
        $this->assertNotNull($grace);
        $this->assertContains('how', array_column($grace['parts'][0]['notes'], 'word'), 'the same sentence goes on');
    }

    public function test_a_word_too_long_for_its_note_goes_on_it_where_the_drawing_is_wide_enough(): void
    {
        $this->assertSame('ln-r1', LineLanes::room('birth', 1.0, 6.0));
        $this->assertSame('ln-r2', LineLanes::room('ing', 0.5, 7.0));
        $this->assertSame('ln-r0', LineLanes::room('py', 0.2, 6.0));
    }
}
