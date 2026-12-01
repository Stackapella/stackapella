<?php

declare(strict_types=1);

namespace Tests\Feature\Groups;

use App\Support\Pages\Prices;
use App\Support\Site\ChoirPlans;
use Tests\TestCase;

/** The flat choir plans' prices (docs/plus-sales-plan.md section 1), one source for the app and the site. */
final class ChoirPlanPricesTest extends TestCase
{
    public function test_each_currency_has_both_plans(): void
    {
        $this->assertSame(['currency' => 'usd', 'choir25' => '$149', 'choir60' => '$249', 'choir25Singers' => 25, 'choir60Singers' => 60, 'taxIncluded' => false], Prices::choirPlans('usd'));
        $this->assertNotNull(Prices::choirPlans('eur'));
        $this->assertNotNull(Prices::choirPlans('gbp'));
        $this->assertNull(Prices::choirPlans('jpy'));
    }

    public function test_a_whole_amount_has_no_cents_in_any_language_and_an_email_names_its_own(): void
    {
        // An email's language, whatever the request's: a Spanish director's prices from an English run.
        $this->assertSame(["149\u{A0}US$", "219\u{A0}£"], [Prices::choirPlans('usd', 'es')['choir25'] ?? null, Prices::choirPlans('gbp', 'es')['choir60'] ?? null]);
        // The site's words take the same prices: pounds as Stripe charges them, never the dollar figures.
        $this->assertSame([':choir25_price' => '£129', ':choir60_price' => '£219'], ChoirPlans::prices('gbp'));
        $this->assertSame(['$149', '$161.29', "161,29\u{A0}US$"], [Prices::format(14900, 'usd'), Prices::format(16129, 'usd'), Prices::format(16129, 'usd', 'es')]);
        // Pounds with their sign in every language (ICU writes "GBP" in Spanish), and the class license's own amounts.
        $this->assertSame(["4,49\u{A0}£", '£89', '€99', '$99'], [Prices::format(449, 'gbp', 'es'), Prices::schoolClass('gbp'), Prices::schoolClass('eur'), Prices::schoolClass('usd')]);
    }
}
