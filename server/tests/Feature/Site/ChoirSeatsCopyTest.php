<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Support\Flags;
use App\Support\Site\ChoirPlans;
use App\Support\Site\PlusFeatures;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Lang;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * Choir plans on the site (docs/plus-sales-plan.md section 1; lang/en/seats.php): while the choir_seats switch is off
 * every page says what it says today, and on, no page promises that a choir's members join free: one yearly plan,
 * paid by the director, covers the whole choir after a free trial.
 */
final class ChoirSeatsCopyTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['app.is_nexus' => true, 'app.coming_soon' => false]);
    }

    /** @return array<string, array{string, string}> path, the words with the switch on */
    public static function pages(): array
    {
        return [
            'pricing\'s choir question' => ['/pricing', 'Then one yearly plan covers everyone: Choir 25 is $149 and Choir 60 is $249'],
            'pricing\'s table' => ['/pricing', 'Through your choir&#039;s plan'],
            'help on groups' => ['/help/groups', 'then the director picks one yearly plan for everyone'],
            'the choirs feature' => ['/features/choirs', 'Then one yearly plan covers everyone, up to 25 or up to 60 singers'],
            'for choir directors' => ['/for/choir-directors', 'One yearly plan covers the whole choir: Choir 25 for up to 25 singers'],
            'for choir directors\' search description' => ['/for/choir-directors', 'Free for your whole choir for 30 to 60 days.'],
            'a compare page' => ['/compare/howli', 'A choir group runs on one yearly plan for the whole choir.'],
            'the landing\'s free plan' => ['/', 'Join any song you'],
        ];
    }

    #[DataProvider('pages')]
    public function test_a_page_says_each_singer_needs_a_seat_only_once_the_switch_is_on(string $path, string $on): void
    {
        $off = (string) $this->get($path)->assertOk()->getContent();
        $this->assertStringNotContainsString($on, $off, $path.': today\'s words while the switch is off');

        // Over teaming up's words too: no "join free" for a choir's members.
        app(Flags::class)->set('plus_teams', 'on', null, 'test');
        app(Flags::class)->set('choir_seats', 'on', null, 'test');
        // /pricing bolds each answer's short answer: read the words without that markup.
        $html = str_replace(['<b>', '</b>'], '', (string) $this->get($path)->assertOk()->getContent());
        $this->assertStringContainsString($on, $html, $path.': the seat words with the switch on');
        $this->assertStringNotContainsString('your singers join free', $html);
        $this->assertStringNotContainsString('every member joins free', $html);
        $this->assertStringNotContainsString('every singer joins free', $html);
    }

    public function test_with_the_switch_on_choir_groups_are_their_own_plans_and_plus_is_singing_with_friends(): void
    {
        $pointer = 'Running a choir? Choir plans from $149 a year.';
        $this->get('/pricing')->assertOk()->assertDontSee($pointer)->assertDontSee('One plan for the whole organization');
        $this->get('/for/organizations')->assertOk()->assertSee('A free year for every member');

        app(Flags::class)->set('plus_teams', 'on', null, 'test');
        app(Flags::class)->set('choir_seats', 'on', null, 'test');
        $this->get('/pricing')->assertOk()->assertSee($pointer)->assertSee('one trial per director')->assertDontSee('next rehearsal');
        // The home asks the pointer's question in bold and links its answer, so it's read as one line of words.
        $home = (string) preg_replace('/\s+/', ' ', strip_tags((string) $this->get('/')->assertOk()->getContent()));
        $this->assertStringContainsString($pointer, $home);
        $this->get('/for/organizations')->assertOk()->assertSee('One plan for the whole organization')->assertSee('/contact?topic=plans', false)->assertDontSee('A free year for every member');
        $this->get('/for')->assertOk()->assertSee('one plan for every choir and class, by invoice')->assertDontSee('a free year of Plus for every member');
        $this->get('/for/music-teachers')->assertOk()->assertSee('a free code for 5 students lets you try it.')->assertSee('contact us for a class license (about $99 a class a year, by purchase order)')->assertDontSee('a class licence covers up to 60 students for a year')->assertSee('Ask about a class license')->assertSee('can have one plan for every choir and class, by invoice.')->assertDontSee('a free year for every member')->assertSee('/contact?topic=plans', false);
        $this->get('/for/music-teachers?currency=gbp')->assertOk()->assertSee('(about £89 a class a year, by purchase order)');
        $this->get('/compare/choirmate')->assertOk()->assertSee('Choir plans: $149 a year for up to 25 singers, $249 for up to 60.');
        $this->get('/integrations/event-schedule')->assertOk()->assertSee('Singers join a choir group free')->assertDontSee('the warm-up builder and choir groups');
        $this->get('/features/choirs')->assertOk()->assertSee('Free to try, then one plan')->assertDontSee('Free for everyone');
        $this->get('/help/plus-and-billing')->assertOk()->assertSee('A choir group runs on its own choir plan.')->assertDontSee('and start choir groups');
        $this->get('/help/groups')->assertOk()->assertSee('for a larger choir, ask us');
        $this->assertStringContainsString('singing with friends', PlusFeatures::list());
        $this->get('/es/pricing')->assertOk()->assertSee('¿Diriges un coro? Planes para coros desde', false);
    }

    public function test_the_spanish_pages_say_it_in_spanish(): void
    {
        app(Flags::class)->set('lang_es', 'on', null, 'test');
        app(Flags::class)->set('choir_seats', 'on', null, 'test');
        $html = (string) $this->get('/es/pricing')->assertOk()->getContent();
        $this->assertStringContainsString('Después, un plan anual cubre a todo el mundo', $html);
        $this->assertStringContainsString('Coro 25, hasta 25 cantantes', $html);
        $this->assertStringNotContainsString('one yearly plan covers everyone', $html);
    }

    public function test_every_change_names_words_that_exist(): void
    {
        foreach (array_keys((array) __('seats')) as $key) {
            $this->assertTrue(Lang::has($key), $key.' changes words that no longer exist');
        }
    }

    public function test_pricing_quotes_the_choir_plans_only_while_the_switch_is_on(): void
    {
        // Off: the callout as it is, no plan prices.
        $off = (string) $this->get('/pricing')->assertOk()->getContent();
        $this->assertStringNotContainsString('s-seat-price', $off);
        $this->assertStringNotContainsString(e(__('pages.pricing.plans_free')), $off);

        // On: both plans' yearly prices in the visitor's currency, the trial and how to pay, what a plan covers, and the
        // way to how groups work.
        app(Flags::class)->set('choir_seats', 'on', null, 'test');
        $on = (string) $this->get('/pricing')->assertOk()->getContent();
        $this->assertStringContainsString(e(strtr(__('pages.pricing.plans_price'), ChoirPlans::prices('usd'))), $on);
        $this->assertStringContainsString('Choir 25, up to 25 singers, not counting you: $149 a year.', html_entity_decode($on, ENT_QUOTES | ENT_HTML5));
        $this->assertStringContainsString(e(__('pages.pricing.plans_free')), $on);
        $this->assertStringContainsString(e(__('pages.pricing.faq_seat_choir')), $on);
        $this->assertStringContainsString('href="/for/choir-directors?ref=for-choirs-pricing"', $on);
        $this->assertStringContainsString('£', (string) $this->get('/pricing?currency=gbp')->getContent());
    }
}
