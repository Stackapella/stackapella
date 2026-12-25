<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Support\Pages\Reference;
use App\Support\Site\FirstLesson;
use App\Support\Site\SitePages;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Lang;
use Tests\TestCase;

/** Every page to use or to read ends in the short night with its own line and its own way in (site/_ending). */
final class PageEndingsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['app.is_nexus' => true, 'app.coming_soon' => false]);
    }

    public function test_every_live_tool_and_its_variants_end_in_their_own_line(): void
    {
        foreach ([...SitePages::listed(), ...SitePages::variants()] as $slug) {
            $tool = SitePages::TOOL_VARIANTS[$slug]['tool'] ?? $slug;
            $this->assertTrue(Lang::has('site.ends.'.$tool), $slug);
            $this->assertEnds('/tools/'.$slug, $tool);
        }
    }

    public function test_the_warm_ups_and_the_reference_pages_end_in_theirs(): void
    {
        foreach (['/warmups' => 'warmups', '/warmups/lip-trills' => 'warmups', '/intervals' => 'reference', '/chords/'.Reference::FEATURED['chords'] => 'reference', '/voice-types' => 'voices', '/voice-types/alto' => 'voices'] as $path => $end) {
            $this->assertEnds($path, $end);
        }
    }

    public function test_each_ending_is_two_rows_and_said_in_spanish_too(): void
    {
        $spanish = (array) json_decode((string) file_get_contents(lang_path('es/site.json')), true);
        foreach ((array) Lang::get('site.ends') as $key => $line) {
            $this->assertCount(2, explode(' / ', (string) $line), (string) $key);
            $this->assertCount(2, explode(' / ', (string) ($spanish[$line] ?? '')), 'in Spanish: '.$key);
        }
    }

    public function test_abouts_greeting_is_written_once_not_escaped_twice(): void
    {
        $html = (string) $this->get('/about')->assertOk()->getContent();

        $this->assertStringContainsString('class="sr-hello"', $html);
        $this->assertStringNotContainsString('&amp;#039;', $html);
    }

    public function test_the_first_lesson_is_read_from_the_course_itself(): void
    {
        $lesson = FirstLesson::read();
        $this->assertNotNull($lesson);
        $this->assertNotSame('', $lesson['unit']);
        $this->assertNotSame('', $lesson['title']);
        $this->assertGreaterThan(1, $lesson['lessons']);

        config(['app.web_path' => '/nowhere']);
        $this->assertNull(FirstLesson::read());
    }

    private function assertEnds(string $path, string $end): void
    {
        $html = (string) $this->get($path)->assertOk()->getContent();
        [$first, $last] = explode(' / ', (string) __('site.ends.'.$end));

        $this->assertStringContainsString('<h2 id="end-h">'.e($first).' <em>'.e($last).'</em></h2>', $html, $path);
        $this->assertStringContainsString('<p>'.e(__('site.ends_line')).'</p>', $html, 'the line under it, never one of the page\'s own: '.$path);
        $this->assertSame(1, substr_count($html, 'class="sx-band-btn"'), $path);
        $this->assertLessThanOrEqual(1, substr_count($html, 'data-correction-open'), $path);
    }
}
