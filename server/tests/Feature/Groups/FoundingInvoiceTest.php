<?php

declare(strict_types=1);

namespace Tests\Feature\Groups;

use App\Mail\Account\ChoirInvoiceMail;
use App\Models\Group;
use App\Models\User;
use App\Support\Flags;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Tests\Support\Plus;
use Tests\TestCase;

/** The founding season's invoice (Hillel, 2026-11-30: "automatci is good"), sent from Admin, one per choir. */
final class FoundingInvoiceTest extends TestCase
{
    use Plus;
    use RefreshDatabase;

    private User $director;

    private Group $group;

    protected function setUp(): void
    {
        parent::setUp();
        $this->fakeStripe();
        config(['billing.choir.founding.price' => 'price_founding', 'counts.enabled' => true]);
        app(Flags::class)->set('choir_seats', 'on', null, 'test');
        $this->director = User::factory()->create(['name' => 'Ana Ruiz', 'email_verified_at' => now()]);
        $this->actingAs($this->director->fresh() ?? $this->director);
        $this->postJson('/api/groups', ['name' => 'Thursday Singers', 'adult' => true])->assertCreated();
        $this->group = Group::query()->where('director_id', $this->director->id)->firstOrFail();
    }

    /**
     * @param  array<string, mixed>  $with
     * @return array<string, mixed>
     */
    private static function body(array $with = []): array
    {
        return ['currency' => 'usd', 'billingEmail' => 'office@choir.example.com', 'po' => 'PO-77', 'organisation' => "St Paul's Church", 'billingAddress' => ['country' => 'US', 'postalCode' => '02139'], 'reason' => 'Hillel emailed them', ...$with];
    }

    /**
     * Stripe's word on the founding invoice, as its webhook sends it.
     *
     * @param  array<string, mixed>  $with
     */
    private function invoiceEvent(string $type, array $with = []): void
    {
        $this->stripeEvent($type, ['id' => 'in_founding_1', 'object' => 'invoice', 'customer' => $this->director->fresh()?->stripe_id, 'collection_method' => 'send_invoice',
            'hosted_invoice_url' => 'https://invoice.stripe.com/i/test/founding_1', 'amount_due' => 9900, 'amount_paid' => 9900, 'currency' => 'usd', 'due_date' => now()->addDays(30)->getTimestamp(),
            'metadata' => ['kind' => 'choir_founding', 'group' => $this->group->sqid(), 'group_id' => (string) $this->group->id, 'billing_email' => 'office@choir.example.com', 'organisation' => "St Paul's Church"],
            'lines' => ['data' => []], ...$with])->assertOk();
    }

    public function test_staff_send_it_once_and_paid_it_starts_the_season_never_plus(): void
    {
        Mail::fake();
        $admin = $this->actingAsAdmin();
        $url = '/api/admin/groups/'.$this->group->sqid().'/founding';

        $this->postJson($url, self::body(['billingAddress' => ['country' => 'US']]))->assertStatus(422)->assertJsonValidationErrors('billingAddress.postalCode');
        $sent = $this->postJson($url, self::body());
        $this->assertMatchesContract($sent, 'admin.groups.founding.create', 201);
        $sent->assertJsonPath('data.founding.status', 'open')->assertJsonPath('data.founding.invoiceId', 'in_founding_1')->assertJsonPath('data.override', null);
        $this->assertSame(['price_founding', 'usd', 'office@choir.example.com', 'PO-77', "St Paul's Church", 30], [
            $this->stripe->foundingInvoices[0]['price'], $this->stripe->foundingInvoices[0]['currency'], $this->stripe->foundingInvoices[0]['billingEmail'],
            $this->stripe->foundingInvoices[0]['po'], $this->stripe->foundingInvoices[0]['organisation'], $this->stripe->foundingInvoices[0]['daysUntilDue']]);
        $this->assertSame('choir_founding', $this->stripe->foundingInvoices[0]['metadata']['kind']);
        $this->assertSame(1, DB::table('audit_logs')->where('action', 'admin.groups.founding_invoice')->count());
        // One per choir while it's open.
        $this->assertMatchesContract($this->postJson($url, self::body()), 'admin.groups.founding.create', 409);

        // Stripe finalizes it: our email to the billing contact, the founding season's, its own "what" line (never "a year").
        $this->invoiceEvent('invoice.finalized');
        Mail::assertQueued(ChoirInvoiceMail::class, fn (ChoirInvoiceMail $mail): bool => $mail->hasTo('office@choir.example.com') && $mail->plan === 'founding' && $mail->singers === 60
            && str_contains($mail->render(), 'Ana Ruiz asked us to send this invoice to St Paul&#039;s Church') && ! str_contains($mail->render(), 'a year of practice')
            && str_contains($mail->render(), 'It&#039;s for the founding season: practice for the whole choir until June 30, 2027, up to 60 singers'));

        // Paid: the season starts, Choir 60's singers until 30 June 2027; counted once; never Plus.
        $this->invoiceEvent('invoice.paid');
        $this->invoiceEvent('invoice.paid');
        $shown = $this->actingAs($admin)->getJson('/api/admin/groups/'.$this->group->sqid().'/plan');
        $this->assertMatchesContract($shown, 'admin.groups.plan.show', 200);
        $shown->assertJsonPath('data.founding.status', 'paid')->assertJsonPath('data.override.plan', 'founding')->assertJsonPath('data.override.limit', 60);
        $this->assertStringStartsWith('2027-06-30', (string) $shown->json('data.override.until'));
        $this->assertSame(1, (int) DB::table('usage_counts')->where('kind', 'choir_paid:founding')->sum('count'));
        $this->assertNull($this->director->fresh()?->plus_paid_at);
    }

    public function test_voided_or_unpaid_changes_nothing_and_another_may_be_sent(): void
    {
        $this->actingAsAdmin();
        $url = '/api/admin/groups/'.$this->group->sqid().'/founding';
        $this->postJson($url, self::body())->assertCreated();

        $this->invoiceEvent('invoice.voided');
        $group = $this->group->fresh();
        $this->assertSame(['void', null], [$group?->founding_invoice_status, $group?->plan_override]);

        // A voided one may be sent again; an uncollectible one is only its state.
        $this->postJson($url, self::body())->assertCreated();
        $this->stripeEvent('invoice.marked_uncollectible', ['id' => 'in_founding_2', 'object' => 'invoice', 'customer' => $this->director->fresh()?->stripe_id, 'metadata' => ['kind' => 'choir_founding', 'group_id' => (string) $this->group->id]])->assertOk();
        $this->assertSame(['uncollectible', null], [$this->group->fresh()?->founding_invoice_status, $this->group->fresh()?->plan_override]);
    }

    public function test_dark_until_its_price_is_set(): void
    {
        config(['billing.choir.founding.price' => '']);
        $this->actingAsAdmin();

        $this->assertMatchesContract($this->postJson('/api/admin/groups/'.$this->group->sqid().'/founding', self::body()), 'admin.groups.founding.create', 423);
        $this->assertSame([], $this->stripe->foundingInvoices);
    }
}
