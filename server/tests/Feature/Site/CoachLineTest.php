<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Support\Flags;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Hillel: no app replaces a real vocal coach. The site says so in its questions, on the coaching pages and
 * by the Plus courses, and never promises coaching in the app to come (2026-12-11: "Drop 'soon'").
 */
final class CoachLineTest extends TestCase
{
    // It turns coaching on: rolled back after, so no later test finds it on.
    use RefreshDatabase;

    public function test_the_site_says_no_app_replaces_a_coach_and_never_promises_coaching_to_come(): void
    {
        $core = e(__('pages.landing.coach_note'));

        // (The home page, since 2026-11-16, answers four questions and this isn't one of them: the line is where coaching is talked about.)
        $this->assertStringContainsString($core, (string) $this->get('/features/coaching')->assertOk()->getContent());
        $this->assertStringContainsString(e(__('site.for.pages.coaches.sections.0.heading')), (string) $this->get('/for/coaches')->assertOk()->getContent());
        // (/pricing's short courses band, since 2026-11-23, leaves coaching to its own pages.)
        $pricing = (string) $this->get('/pricing')->assertOk()->getContent();
        // Buying coaching isn't claimed until coaching opens.
        $this->assertStringNotContainsString(e(__('pages.pricing.rows.coaching.0')), $pricing);
        app(Flags::class)->set('coaching', 'on', null, 'Opening coaching');
        $this->assertStringContainsString(e(__('pages.pricing.rows.coaching.0')), (string) $this->get('/pricing')->assertOk()->getContent());
        // Hillel, 2026-12-11: "Drop 'soon'". Nothing promises coaching to come, in English or Spanish.
        $this->assertStringNotContainsString('soon', __('pages.landing.coach_note'));
        app(Flags::class)->set('coaching', 'off', null, 'Coaching not open');
        foreach (['/features/coaching', '/for/coaches', '/pricing', '/features'] as $path) {
            $page = strip_tags((string) $this->get($path)->assertOk()->getContent());
            $this->assertDoesNotMatchRegularExpression('/coach[^.]{0,80}\\b(soon|coming)\\b|\\b(soon|coming)\\b[^.]{0,80}coach/i', $page, $path.' promises coaching to come.');
        }
    }
}
