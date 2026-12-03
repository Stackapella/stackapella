<?php

declare(strict_types=1);

namespace App\Actions\School;

use App\Actions\Billing\SaleEmail;
use App\Models\SchoolLicense;
use App\Notifications\Admin\OpsAlert;
use App\Support\Admin\Admins;
use App\Support\Http\Hosts;
use App\Support\Pages\Prices;
use App\Support\School\ClassLicenses;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Notification;

/**
 * A class licence's sale, to the admins (the sale emails' list; docs/class-license-plan.md): one bought by card, one
 * asked for by invoice, and an invoice's payment. Each once. The amount, how it's paid, the school billed (never the
 * billing email), the teacher's licences and seats, then the Plus sale's own tables about the teacher.
 */
final class SchoolSaleEmail
{
    public const EVENTS = ['card', 'invoice', 'invoice_paid'];

    public function __construct(private readonly Admins $admins, private readonly SaleEmail $sale, private readonly ClassLicenses $licenses) {}

    /**
     * @param  'card'|'invoice'|'invoice_paid'  $event
     * @param  string  $once  what makes it this sale (a subscription's or an invoice's id)
     */
    public function send(string $event, SchoolLicense $license, int $cents, string $once): bool
    {
        if (! Cache::add('school-sale:'.$event.':'.$once, true, now()->addDays(60)) || ($recipients = $this->admins->all())->isEmpty()) {
            return false;
        }

        $teacher = $license->teacher;
        $t = static fn (string $key, array $with = []): string => (string) __('ops.school_sale.'.$key, $with);
        $row = static fn (string $key, string $value): array => [$t('rows.'.$key), $value === '' ? '-' : $value];
        [$who, $from, $use] = $this->sale->account($teacher);
        $tax = (bool) config('billing.choir.plan_amounts.'.$license->currency.'.tax_inclusive', true);
        $holding = $this->licenses->holding($teacher);

        Notification::send($recipients, new OpsAlert(
            $t('subject.'.$event, ['teacher' => $teacher->name]),
            $t('title.'.$event),
            [$t('kept')],
            [
                SaleEmail::table($t('sale'), [
                    $row('event', $t('events.'.$event)),
                    $row('amount', Prices::format($cents, $license->currency, 'en').($tax || $event === 'invoice_paid' ? '' : $t('plus_tax'))),
                    $row('currency', strtoupper($license->currency)),
                    $row('organisation', (string) $license->organisation),
                    $row('licences', $t('licences', ['count' => $holding, 'seats' => $holding * ClassLicenses::seatsEach(), 'taken' => SchoolCodes::seatsTaken($teacher->id)])),
                    $row('stripe', $teacher->stripe_id === null ? '' : 'https://dashboard.stripe.com/customers/'.$teacher->stripe_id),
                ]),
                $who,
                $from,
                $use,
            ],
            ['label' => $t('open'), 'url' => Hosts::appUrl().'/admin/people/'.$teacher->sqid()],
        ));

        return true;
    }
}
