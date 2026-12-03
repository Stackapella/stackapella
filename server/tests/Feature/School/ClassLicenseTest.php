<?php

declare(strict_types=1);

namespace Tests\Feature\School;

use App\Mail\Account\ClassLicenseInvoiceMail;
use App\Models\SchoolLicense;
use App\Models\SchoolTeacher;
use App\Models\User;
use App\Notifications\Admin\OpsAlert;
use App\Support\Flags;
use App\Support\Stats\DigestTables;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Notification;
use Tests\Support\Plus;
use Tests\TestCase;

/** The class licence, self-serve (docs/class-license-plan.md; Hillel's 2026-11-28 decision 3), behind class_license. */
final class ClassLicenseTest extends TestCase
{
    use Plus;
    use RefreshDatabase;

    private User $teacher;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        Notification::fake();
        Mail::fake();
        $this->fakeStripe();
        config(['admin.admin_google_ids' => ['g-hillel'], 'billing.choir.class_price' => 'price_school', 'counts.enabled' => true]);
        $this->admin = User::factory()->admin()->create(['google_id' => 'g-hillel']);
        app(Flags::class)->set('schools', 'on', null, 'test');
        app(Flags::class)->set('choir_seats', 'on', null, 'test');
        $this->teacher = User::factory()->create(['name' => 'Ms Lee', 'email' => 'lee@school.example.com', 'email_verified_at' => now(), 'birth_year' => 1980, 'birth_month' => 1, 'adult_confirmed_at' => now()]);
        // An approved teacher on the 5-seat try (choir plans on).
        SchoolTeacher::query()->create(['user_id' => $this->teacher->id, 'seat_allowance' => SchoolTeacher::TRY_ALLOWANCE])->forceFill(['approved_at' => now()])->save();
        $this->actingAs($this->teacher->fresh() ?? $this->teacher);
    }

    private function counted(string $kind): int
    {
        return (int) DB::table('usage_counts')->where('kind', $kind)->sum('count');
    }

    public function test_it_is_dark_until_the_switch_and_needs_an_approved_teacher(): void
    {
        $this->assertMatchesContract($this->getJson('/api/school/licenses'), 'school.licenses.list', 404);
        $this->assertMatchesContract($this->postJson('/api/school/licenses/checkout', ['currency' => 'usd', 'startNowConsent' => true]), 'school.licenses.checkout', 404);
        $this->getJson('/api/auth/config')->assertJsonPath('data.classLicense', false);

        app(Flags::class)->set('class_license', 'on', null, 'test');
        $this->getJson('/api/auth/config')->assertJsonPath('data.classLicense', true);
        $list = $this->getJson('/api/school/licenses');
        $this->assertMatchesContract($list, 'school.licenses.list', 200);
        $list->assertJsonPath('data.licences', [])->assertJsonPath('data.seatAllowance', SchoolTeacher::TRY_ALLOWANCE)->assertJsonPath('data.prices.0.price', '$99');

        // No price yet: paused. A teacher Admin hasn't approved: refused.
        config(['billing.choir.class_price' => '']);
        $this->assertMatchesContract($this->postJson('/api/school/licenses/checkout', ['currency' => 'usd', 'startNowConsent' => true]), 'school.licenses.checkout', 423);
        config(['billing.choir.class_price' => 'price_school']);
        SchoolTeacher::query()->where('user_id', $this->teacher->id)->update(['approved_at' => null]);
        $this->assertMatchesContract($this->postJson('/api/school/licenses/checkout', ['currency' => 'usd', 'startNowConsent' => true]), 'school.licenses.checkout', 403);
        $this->assertSame(1, $this->counted('checkout_refused:school_not_approved'));
    }

    public function test_a_card_licence_adds_60_students_and_is_never_plus(): void
    {
        app(Flags::class)->set('class_license', 'on', null, 'test');
        // On the 5-seat try, a 30-seat code is past the allowance.
        $this->postJson('/api/school/classes', ['name' => 'Year 9 choir', 'seats' => 30])->assertStatus(409)->assertJsonPath('code', 'school_seat_allowance');

        $checkout = $this->postJson('/api/school/licenses/checkout', ['currency' => 'usd', 'startNowConsent' => true]);
        $this->assertMatchesContract($checkout, 'school.licenses.checkout', 201);
        $license = SchoolLicense::query()->sole();
        $this->assertSame(['type' => 'school_'.$license->id, 'price' => 'price_school', 'kind' => 'school_class'], ['type' => $this->stripe->choirCheckouts[0]['type'], 'price' => $this->stripe->choirCheckouts[0]['price'], 'kind' => $this->stripe->choirCheckouts[0]['metadata']['kind']]);
        // Back to the teacher's class codes page (the app's /settings/classes).
        $this->assertStringEndsWith('/settings/classes?licence=bought', $this->stripe->choirCheckouts[0]['successUrl']);
        $this->assertSame([], $this->getJson('/api/school/licenses')->json('data.licences'), 'an unfinished Checkout is not a licence');

        $teacher = $this->teacher->fresh();
        $event = fn (): mixed => $this->stripeEvent('customer.subscription.created', [
            'id' => 'sub_school_1', 'customer' => $teacher?->stripe_id ?? 'cus_test_'.$this->teacher->id, 'status' => 'active', 'currency' => 'usd', 'collection_method' => 'charge_automatically',
            'metadata' => ['type' => 'school_'.$license->id, 'name' => 'school_'.$license->id],
            'items' => ['data' => [['id' => 'si_school_1', 'quantity' => 1, 'current_period_end' => now()->addYear()->getTimestamp(), 'price' => ['id' => 'price_school', 'product' => 'prod_school']]]],
        ])->assertOk();
        $this->teacher->forceFill(['stripe_id' => $teacher?->stripe_id ?? 'cus_test_'.$this->teacher->id])->save();
        $event();
        $event();

        $list = $this->getJson('/api/school/licenses');
        $this->assertMatchesContract($list, 'school.licenses.list', 200);
        $list->assertJsonPath('data.holding', 1)->assertJsonPath('data.licensedSeats', 60)->assertJsonPath('data.seatAllowance', 65)->assertJsonPath('data.licences.0.status', 'active');
        $this->postJson('/api/school/classes', ['name' => 'Year 9 choir', 'seats' => 30])->assertCreated();

        // Counted and told to the admins once; never Plus.
        $this->assertSame(1, $this->counted('class_license_card'));
        $this->assertSame(0, $this->counted('plus_started'));
        Notification::assertSentToTimes($this->admin, OpsAlert::class, 1);
        Notification::assertSentTo($this->admin, OpsAlert::class, static fn (OpsAlert $alert): bool => $alert->subject === 'Class licence bought by card: Ms Lee');
        $this->getJson('/api/billing')->assertJsonPath('data.plan', 'free');

        // Admin sees it on the teacher.
        $this->actingAsAdmin($this->admin);
        $this->getJson('/api/admin/school')->assertJsonPath('data.0.teacher.licences', 1)->assertJsonPath('data.0.teacher.licensedSeats', 60);
    }

    public function test_an_invoiced_licence_holds_from_the_request_mails_the_billing_contact_and_stops_when_overdue(): void
    {
        app(Flags::class)->set('class_license', 'on', null, 'test');
        $asked = $this->postJson('/api/school/licenses/invoice', ['currency' => 'eur', 'billingEmail' => 'office@school.example.com', 'organisation' => 'Hill School',
            'billingAddress' => ['country' => 'IE'], 'startNowConsent' => true]);
        $this->assertMatchesContract($asked, 'school.licenses.invoice', 201);
        $asked->assertJsonPath('data.holding', 1)->assertJsonPath('data.licences.0.method', 'invoice');
        $license = SchoolLicense::query()->sole();
        $this->assertSame(1, $this->counted('class_license_invoice_requested'));
        Notification::assertSentTo($this->admin, OpsAlert::class, static fn (OpsAlert $alert): bool => $alert->subject === 'Class licence by invoice asked for: Ms Lee'
            && ! str_contains((string) json_encode($alert->tables), 'office@school.example.com'));

        $invoice = ['id' => 'in_school_1', 'customer' => $this->teacher->fresh()?->stripe_id, 'collection_method' => 'send_invoice', 'amount_due' => 9900, 'amount_paid' => 0, 'currency' => 'eur',
            'hosted_invoice_url' => 'https://invoice.stripe.com/i/acct_test/in_school_1', 'due_date' => now()->addDays(30)->getTimestamp(),
            'subscription_details' => ['metadata' => ['type' => 'school_'.$license->id, 'billing_email' => 'office@school.example.com', 'organisation' => 'Hill School']], 'lines' => ['data' => []]];
        $this->stripeEvent('invoice.finalized', $invoice)->assertOk();
        Mail::assertQueued(ClassLicenseInvoiceMail::class, static fn (ClassLicenseInvoiceMail $mail): bool => str_contains($mail->render(), 'Ms Lee asked us to send this invoice to Hill School') && $mail->hasTo('office@school.example.com') && $mail->organisation === 'Hill School' && $mail->students === 60);

        // Past its due date unpaid: it adds nothing.
        $this->travel(31)->days();
        $this->getJson('/api/school/licenses')->assertJsonPath('data.holding', 0)->assertJsonPath('data.licences.0.status', 'unpaid');

        // Paid: no longer due, it holds again, and the admins hear of it once.
        $this->stripeEvent('invoice.paid', [...$invoice, 'amount_paid' => 9900, 'status_transitions' => ['paid_at' => now()->getTimestamp()]])->assertOk();
        $this->stripeEvent('invoice.paid', [...$invoice, 'amount_paid' => 9900])->assertOk();
        $this->assertNull($license->fresh()?->invoice_due_at);
        $this->getJson('/api/school/licenses')->assertJsonPath('data.holding', 1);
        $this->assertSame(1, $this->counted('class_license_invoice_paid'));
        Notification::assertSentTo($this->admin, OpsAlert::class, static fn (OpsAlert $alert): bool => $alert->subject === 'Class licence invoice paid: Ms Lee');
    }

    public function test_admins_revenue_and_the_digest_show_licences_only_while_the_switch_is_on(): void
    {
        $this->actingAsAdmin($this->admin);
        $this->getJson('/api/admin/revenue')->assertJsonPath('data.licences', null);
        $this->assertNotContains('Class licences bought by card', array_column(DigestTables::choirPlans(now()->subDay()->toDateString())['rows'], 0));

        app(Flags::class)->set('class_license', 'on', null, 'test');
        // One by card in euros, one by invoice in dollars with its invoice open, one overdue (adds nothing).
        foreach ([['card', 'eur', null], ['invoice', 'usd', now()->addDays(10)], ['invoice', 'usd', now()->subDay()]] as $i => [$method, $currency, $due]) {
            $licence = SchoolLicense::factory()->create(['teacher_id' => $this->teacher->id, 'method' => $method, 'currency' => $currency]);
            $licence->forceFill(['invoice_due_at' => $due])->save();
            $this->teacher->subscriptions()->create(['type' => $licence->type(), 'stripe_id' => 'sub_lic_'.$i, 'stripe_status' => 'active', 'stripe_price' => 'price_school', 'quantity' => 1]);
        }
        DB::table('usage_counts')->insert(['day' => now()->subDay()->toDateString(), 'kind' => 'class_license_card', 'audience' => 'account', 'country' => '', 'variant' => '', 'source' => '', 'count' => 2]);

        $revenue = $this->getJson('/api/admin/revenue');
        $this->assertMatchesContract($revenue, 'admin.revenue.show', 200);
        $revenue->assertJsonPath('data.licences', ['licences' => 2, 'card' => 1, 'invoice' => 1, 'invoiceOpen' => 1, 'arr' => [['currency' => 'eur', 'cents' => 9900], ['currency' => 'usd', 'cents' => 9900]]]);

        $rows = collect(DigestTables::choirPlans(now()->subDay()->toDateString())['rows'])->keyBy(0);
        $this->assertSame(['2', '0', '▲ +2 (new)'], array_slice($rows['Class licences bought by card'], 1));
        $this->assertSame('€99, $99', $rows["Class licences' revenue a year (now, 2 holding)"][1]);
    }
}
