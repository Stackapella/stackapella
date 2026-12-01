<?php

declare(strict_types=1);

namespace Tests\Feature\Groups;

use App\Actions\Groups\FoundingInvoice;
use App\Models\ChoirTrial;
use App\Models\Group;
use App\Models\User;
use App\Notifications\Admin\OpsAlert;
use App\Support\Flags;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Notification;
use Tests\Support\Plus;
use Tests\TestCase;

/**
 * A choir plan's sale, to the admins (ai-voice, 2026-12-01): chosen by card, an invoice requested, its first payment,
 * and the founding season paid; each once, with the plan, the amount, the organization, the trial's end and when the
 * paid year starts, the group's size, and the Plus sale's tables about the director. Never the billing email.
 */
final class ChoirSaleEmailTest extends TestCase
{
    use Plus;
    use RefreshDatabase;

    private User $admin;

    private User $director;

    private Group $group;

    protected function setUp(): void
    {
        parent::setUp();
        Notification::fake();
        $this->fakeStripe();
        config(['admin.admin_google_ids' => ['g-hillel'], 'billing.choir.plans.choir_25.price' => 'price_choir_25', 'billing.choir.plans.choir_60.price' => 'price_choir_60', 'counts.enabled' => true]);
        app(Flags::class)->set('choir_seats', 'on', null, 'test');
        $this->admin = User::factory()->admin()->create(['google_id' => 'g-hillel']);
        $this->director = User::factory()->create(['name' => 'Ana Ruiz', 'email' => 'ana@example.com', 'ref' => 'reddit-choir', 'heard_from' => 'A choir forum', 'email_verified_at' => now()]);
        $this->actingAs($this->director->fresh() ?? $this->director);
        $this->postJson('/api/groups', ['name' => 'Thursday Singers', 'adult' => true])->assertCreated();
        $this->group = Group::query()->where('director_id', $this->director->id)->firstOrFail();
    }

    /**
     * Each alert's cells, by row name.
     *
     * @return Collection<int, Collection<string, string>>
     */
    private function sent(): Collection
    {
        $alerts = collect();
        Notification::assertSentTo($this->admin, OpsAlert::class, function (OpsAlert $alert) use ($alerts): bool {
            $alerts->push(collect($alert->tables)->flatMap(static fn (array $t): array => $t['rows'])->mapWithKeys(static fn (array $r): array => [$r[0] => $r[1]])->put('subject', $alert->subject));

            return true;
        });

        return $alerts;
    }

    public function test_a_plan_chosen_by_card_in_the_trial_tells_the_admins_once(): void
    {
        $end = ChoirTrial::query()->firstOrFail()->ends_at;
        $this->postJson('/api/groups/'.$this->group->sqid().'/plan/checkout', ['plan' => 'choir_25', 'currency' => 'usd', 'startNowConsent' => true])->assertCreated();
        $event = fn (): mixed => $this->stripeEvent('customer.subscription.created', [
            'id' => 'sub_choir_1', 'customer' => $this->director->fresh()?->stripe_id, 'status' => 'trialing', 'currency' => 'usd', 'trial_end' => $end->getTimestamp(), 'collection_method' => 'charge_automatically',
            'metadata' => ['type' => 'choir_'.$this->group->id, 'name' => 'choir_'.$this->group->id],
            'items' => ['data' => [['id' => 'si_1', 'quantity' => 1, 'current_period_end' => $end->getTimestamp(), 'price' => ['id' => 'price_choir_25', 'product' => 'prod_choir']]]],
        ])->assertOk();
        $event();
        $event();

        Notification::assertSentToTimes($this->admin, OpsAlert::class, 1);
        $cells = $this->sent()->first();
        $this->assertSame([
            'Choir plan chosen: Choir 25 for Thursday Singers', 'Choir 25', '$149 a year, plus tax', 'USD', '-', $end->toFormattedDateString(), $end->toFormattedDateString(),
            'Thursday Singers, 0 of 25 singers', 'ana@example.com', 'reddit-choir', 'A choir forum',
        ], [$cells['subject'], $cells['Plan'], $cells['Amount'], $cells['Currency'], $cells['Organization billed'], $cells['Free trial ends'], $cells['Paid year starts'],
            $cells['Choir group'], $cells['Email'], $cells['Signed up from (ref)'], $cells['Heard about us from']]);
    }

    public function test_an_invoice_requested_and_then_paid_tells_the_admins_each_once_without_the_billing_email(): void
    {
        $this->postJson('/api/groups/'.$this->group->sqid().'/plan/invoice', ['plan' => 'choir_60', 'currency' => 'eur', 'billingEmail' => 'office@choir.example.com', 'organisation' => "St Paul's Church",
            'billingAddress' => ['country' => 'IE'], 'startNowConsent' => true])->assertOk();
        $paid = fn (string $id, int $cents): mixed => $this->stripeEvent('invoice.paid', ['id' => $id, 'customer' => $this->director->fresh()?->stripe_id, 'amount_paid' => $cents, 'currency' => 'eur',
            'subscription_details' => ['metadata' => ['type' => 'choir_'.$this->group->id, 'organisation' => "St Paul's Church"]], 'lines' => ['data' => []]], 'invoice')->assertOk();
        // Stripe's $0 opening invoice for the trial: no sale.
        $paid('in_0', 0);
        Notification::assertSentToTimes($this->admin, OpsAlert::class, 1);
        $paid('in_1', 24900);
        $paid('in_1', 24900);

        Notification::assertSentToTimes($this->admin, OpsAlert::class, 2);
        [$requested, $settled] = $this->sent()->all();
        $this->assertSame(['Choir plan invoice requested: Choir 60 for Thursday Singers', '€249 a year', "St Paul's Church"], [$requested['subject'], $requested['Amount'], $requested['Organization billed']]);
        $this->assertSame(['Choir plan invoice paid: Choir 60 for Thursday Singers', '€249 paid', "St Paul's Church"], [$settled['subject'], $settled['Amount'], $settled['Organization billed']]);
        $this->assertStringNotContainsString('office@choir.example.com', (string) json_encode($this->sent()->all()));
    }

    public function test_the_founding_season_paid_tells_the_admins_once(): void
    {
        $this->group->forceFill(['founding_invoice_id' => 'in_founding_1', 'founding_invoice_status' => 'open'])->save();
        $invoice = ['id' => 'in_founding_1', 'amount_paid' => 8900, 'currency' => 'gbp', 'metadata' => ['kind' => 'choir_founding', 'organisation' => 'St Mary Choir']];

        app(FoundingInvoice::class)->paid($this->group->id, 'in_founding_1', $invoice);
        app(FoundingInvoice::class)->paid($this->group->id, 'in_founding_1', $invoice);

        Notification::assertSentToTimes($this->admin, OpsAlert::class, 1);
        $cells = $this->sent()->first();
        $this->assertSame(['Founding season paid: Thursday Singers', 'Founding season', '£89 paid', 'St Mary Choir'], [$cells['subject'], $cells['Plan'], $cells['Amount'], $cells['Organization billed']]);
    }
}
