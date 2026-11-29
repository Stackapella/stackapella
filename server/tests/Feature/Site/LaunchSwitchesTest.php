<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Support\Flags;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Launch day flips switches, not words (docs/launch-plan.md): a Plus course opens with the
 * plus_courses flag and its status in web/course/courses.json (and the plans then list the Plus
 * courses), and Hum a tune's page takes its
 * present-tense words once it's live, with sharing as an idea still coming, and its help section
 * appears with it.
 */
final class LaunchSwitchesTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_live_course_opens_with_the_plus_courses_flag_and_the_others_stay_coming(): void
    {
        $this->get('/courses/vibrato')->assertOk()
            ->assertSee(__('pages.site.course_soon'))
            ->assertDontSee(__('pages.site.course_try'));

        app(Flags::class)->set('plus_courses', 'on', null, 'Opening the Plus courses');

        $this->get('/courses/vibrato')->assertOk()
            ->assertSee((string) __('site.courses.pages.vibrato.close'))
            ->assertSee(__('pages.site.course_try'))
            ->assertSee('?ref=course-page', false);
        $this->get('/courses/'.$this->aCourseStillComing())->assertOk()
            ->assertSee(__('pages.site.course_soon'))
            ->assertDontSee(__('pages.site.course_try'));
        // The open course offers its first lesson from /courses (Hillel's design, 2026-11-13); the others say Soon.
        $this->get('/courses')->assertOk()->assertSee(__('site.courses.index.try'))->assertSee('?ref=courses-hub', false)->assertSee(__('site.courses.index.soon'));
    }

    public function test_the_free_plan_lists_every_course_once_they_open(): void
    {
        $every = (string) __('pages.landing.plans_free_list.0');
        $beginner = (string) __('pages.landing.plans_free_beginner');
        $this->get('/')->assertOk()->assertSee($beginner)->assertDontSee($every);
        $this->get('/pricing')->assertOk()->assertSee($beginner)->assertDontSee($every);

        app(Flags::class)->set('plus_courses', 'on', null, 'Opening the Plus courses');

        // One line, never the beginner course and "every other course" as two (Hillel, 2026-11-08).
        $this->get('/')->assertOk()->assertSee($every)->assertDontSee($beginner);
        $this->get('/pricing')->assertOk()->assertSee($every)->assertDontSee($beginner);
    }

    public function test_the_coaches_page_leads_to_applying_once_coach_sign_up_opens(): void
    {
        $this->get('/for/coaches')->assertOk()
            ->assertSee('mailto:', false)
            ->assertDontSee(__('pages.site.coach_apply'));

        app(Flags::class)->set('coach_signup', 'on', null, 'Opening coach sign-up');

        $this->get('/for/coaches')->assertOk()
            ->assertSee(__('pages.site.coach_apply'))
            ->assertSee('/coach/apply', false)
            ->assertSee(e(__('pages.site.coach_signup_line')), false)
            ->assertDontSee('mailto:'.config('site.contact_email').'" class="btn-primary', false);
    }

    public function test_hum_a_tune_takes_its_open_words_once_live_with_ideas_still_coming(): void
    {
        $this->get('/features/your-tune')->assertOk()->assertSee(e(__('site.features.pages.your-tune.lead')), false);

        app(Flags::class)->set('your_tune', 'on', null, 'Hum a tune opens');
        $this->app->forgetScopedInstances();

        $page = $this->get('/features/your-tune')->assertOk();
        $page->assertSee(e(__('site.features.pages.your-tune.now.lead')), false)
            ->assertSee(e(__('site.features.pages.your-tune.now.sections.Hear it sung by real people.soon')), false)
            ->assertDontSee(e(__('site.features.pages.your-tune.sections.3.heading')), false);
    }

    public function test_song_requests_take_their_live_words_and_lead_to_the_apps_requests_once_open(): void
    {
        $before = (string) $this->get('/features/song-requests')->assertOk()->getContent();
        $this->assertStringContainsString(e(__('site.features.pages.song-requests.lead')), $before);
        $this->assertStringNotContainsString('/requests', $before, 'No way in while requests are closed.');

        app(Flags::class)->set('song_requests', 'on', null, 'Song requests open');
        $this->app->forgetScopedInstances();

        $page = (string) $this->get('/features/song-requests')->assertOk()->getContent();
        $this->assertStringContainsString(e(__('site.features.pages.song-requests.now.lead')), $page);
        $this->assertStringContainsString(e(__('site.features.pages.song-requests.now.sections.Follow it along.body')), $page);
        $this->assertStringNotContainsString(e(__('site.features.pages.song-requests.lead')), $page);
        $this->assertStringNotContainsString('Coming soon.', $page);
        $this->assertSame(2, substr_count($page, '/requests"'), 'See the requests, at the top and at the end.');
        $this->assertStringContainsString(e(__('site.features.pages.song-requests.go.0')), $page);
    }

    /** A course the catalogue still lists as coming, so the test holds as courses go live. */
    public function test_the_help_explains_hum_a_tune_only_once_its_switch_is_on(): void
    {
        $this->get('/help/create')->assertOk()
            ->assertDontSee('Hum a tune')
            ->assertDontSee('id="hum-a-tune"', false)
            ->assertSee('Start from chords');

        app(Flags::class)->set('your_tune', 'on', null, 'Opening Hum a tune');

        $this->get('/help/create')->assertOk()
            ->assertSee('id="hum-a-tune"', false)
            ->assertSee('"Start from chords", "Hum a tune"')
            ->assertSee('Start humming');
    }

    private function aCourseStillComing(): string
    {
        $catalogue = json_decode((string) file_get_contents(dirname(base_path()).'/web/course/plus/courses.json'), true);
        foreach ($catalogue['courses'] ?? [] as $course) {
            if (($course['status'] ?? '') === 'soon') {
                return (string) ($course['slug'] ?? $course['id']);
            }
        }
        $this->fail('The catalogue has no course still coming.');
    }
}
