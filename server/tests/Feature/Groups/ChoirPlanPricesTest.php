<?php

declare(strict_types=1);

namespace Tests\Feature\Groups;

use App\Support\Pages\Prices;
use Tests\TestCase;

/** The flat choir plans' prices (docs/plus-sales-plan.md section 1), one source for the app and the site. */
final class ChoirPlanPricesTest extends TestCase
{
    public function test_each_currency_has_both_plans(): void
    {
        $this->assertSame(['currency' => 'usd', 'choir25' => '$149.00', 'choir60' => '$249.00', 'choir25Singers' => 25, 'choir60Singers' => 60, 'taxIncluded' => false], Prices::choirPlans('usd'));
        $this->assertNotNull(Prices::choirPlans('eur'));
        $this->assertNotNull(Prices::choirPlans('gbp'));
        $this->assertNull(Prices::choirPlans('jpy'));
    }
}
