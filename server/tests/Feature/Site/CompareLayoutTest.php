<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * A comparison in the width design (docs/design-rules.md, "A page about one thing uses the width"): the lead beside the
 * heading, the questions and the sources as rows with their heading at left, and Start singing as its own pill in the
 * dark close.
 */
final class CompareLayoutTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_comparison_puts_its_lead_beside_its_heading_and_its_sources_beside_its_questions(): void
    {
        $html = (string) $this->get('/compare/choirmate')->assertOk()->getContent();

        $this->assertMatchesRegularExpression('#<section class="s-featurehead cmp-head pp-top".*?<div class="s-wrap cmp-top">.*?<h1 id="page-h">.*?</div>\s*<p class="s-lede">#s', $html);
        // The questions, and beside them the sources; then the night with the page's one button.
        $this->assertMatchesRegularExpression('#<div class="s-wrap s-sec cmp-end">\s*<section aria-labelledby="faq-h">\s*<h2 id="faq-h".*?</section>\s*<section class="cmp-sources" aria-labelledby="sources-h">#s', $html);
        $this->assertMatchesRegularExpression('#<section class="sx-band-wrap pp-end" aria-labelledby="try-h">.*?<a href="[^"]+" class="sx-band-btn">#s', $html);
    }

    public function test_the_hub_puts_its_lead_beside_its_heading(): void
    {
        $html = (string) $this->get('/compare')->assertOk()->getContent();

        $this->assertMatchesRegularExpression('#<section class="s-featurehead cmp-head sr-cmp-head pp-top".*?<div class="s-wrap cmp-top">.*?<h1 id="page-h">.*?</div>\s*<div>\s*<p class="s-lede">#s', $html);
    }
}
