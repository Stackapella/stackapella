<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Support\Pages\Reference;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * A reference page in Hillel's width design (2026-11-11): the lead beside the heading, the card beside the guide, and the
 * family's other pages four across, each numbered (an interval by its semitones, else its place) with its line.
 */
final class ReferenceTopTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['app.is_nexus' => true, 'app.coming_soon' => false]);
    }

    public function test_an_interval_puts_its_card_beside_its_guide_and_numbers_its_family_by_semitones(): void
    {
        $html = (string) $this->get('/intervals/perfect-fifth')->assertOk()->getContent();

        $this->assertMatchesRegularExpression('#<section class="s-wrap s-thead s-ref-head".*?<h1 id="page-h">.*?</div>\s*<p class="s-ref-lead">#s', $html);
        $this->assertMatchesRegularExpression('#<div class="s-wrap s-ref-body">\s*<section class="s-ref-cardcol".*?data-tool="ref-intervals".*?<div class="s-ref-prose">\s*<section class="s-tool-guide"#s', $html);
        $this->assertStringNotContainsString('s-spart-chip', $html);
        // Every other interval, numbered by its semitones; the fifth itself isn't listed.
        $this->assertSame(11, substr_count($html, 'class="s-card s-ref-fam"'));
        $this->assertStringContainsString('<span class="s-ref-fam-n" aria-hidden="true">8</span>', $html);
        $this->assertStringNotContainsString('href="/intervals/perfect-fifth" class="s-card s-ref-fam"', $html);
    }

    public function test_a_reference_index_puts_its_lead_beside_its_heading_its_player_first_and_its_guide_in_columns(): void
    {
        foreach (['/intervals', '/chords', '/voice-types'] as $path) {
            $html = (string) $this->get($path)->assertOk()->getContent();

            $this->assertMatchesRegularExpression('#<section class="s-wrap s-thead s-ref-head s-ref-head-ix".*?<h1 id="page-h">.*?</div>\s*<p class="s-ref-lead">#s', $html, $path);
            // Hillel's 2026-12 design: the featured page's player before the table, the guide in three ruled columns.
            $this->assertMatchesRegularExpression('#<section class="s-wrap sx-ref-player".*?data-tool="ref-.*?<table>#s', $html, $path);
            $this->assertMatchesRegularExpression('#<div class="s-wrap s-sec2 s-tool-guides sx-guide-cols">\s*<section class="s-tool-guide"#', $html, $path);
        }
    }

    public function test_an_interval_or_chord_row_has_a_play_button_and_its_card_while_its_name_opens_its_page(): void
    {
        foreach (['intervals', 'chords'] as $kind) {
            $html = (string) $this->get('/'.$kind)->assertOk()->getContent();
            $rows = Reference::rows($kind);

            // One button per row, hidden until js/public/reference-index.js can swap the player; the name stays the link.
            $this->assertSame(count($rows), substr_count($html, 'class="sx-ref-row-play"'), $kind);
            $slug = basename($rows[1]['url']);
            $this->assertStringContainsString('data-ref-play="'.$slug.'" aria-label="Hear '.e($rows[1]['name']).'" hidden><span aria-hidden="true"></span></button><a href="'.$rows[1]['url'].'" class="s-lk">', $html, $kind);
            $this->assertStringContainsString('<script type="module" src="/js/public/reference-index.js"></script>', $html, $kind);

            $this->assertSame(1, preg_match('#<script type="application/json" data-ref-plays>(.*?)</script>#s', $html, $m), $kind);
            $plays = json_decode($m[1], true);
            $this->assertSame(array_map(static fn (array $row): string => basename($row['url']), $rows), array_keys($plays), $kind);
            $this->assertSame(Reference::data($kind, $slug), $plays[$slug]['data'], $kind);
        }

        // Only what differs from the featured card's words travels per row: a chord's symbol, an interval nothing.
        $chords = Reference::rows('chords');
        $html = (string) $this->get('/chords')->getContent();
        preg_match('#data-ref-plays>(.*?)</script>#s', $html, $m);
        $minor = json_decode($m[1], true)['minor'];
        $this->assertSame('m', $minor['card']['name']);
        $this->assertArrayNotHasKey('together', $minor['card']);
        $this->assertNotEmpty($chords);

        // A voice type's range is its own page's: no buttons there.
        $this->get('/voice-types')->assertOk()->assertDontSee('sx-ref-row-play', false)->assertDontSee('reference-index.js', false);
    }

    public function test_a_chord_and_a_voice_type_are_numbered_by_their_place_with_their_line(): void
    {
        $rows = Reference::rows('chords');
        $this->assertSame('1', $rows[0]['n']);
        $this->assertSame($rows[0]['cells'][1], $rows[0]['line']);

        $voices = Reference::rows('voice-types');
        $this->assertSame((string) count($voices), $voices[count($voices) - 1]['n']);
        $this->assertSame($voices[0]['cells'][0], $voices[0]['line']);

        // An interval with no song going up has no line rather than a dash.
        foreach (Reference::rows('intervals') as $row) {
            $this->assertNotSame('-', $row['line']);
        }
        // A voice type has its own page (VoiceTypePageTest); a chord keeps the family grid.
        $this->get('/chords/minor')->assertOk()->assertSee('class="s-card s-ref-fam"', false);
    }
}
