<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A choir plan's renewal, as Stripe says it (the UX review's item 8, 2026-12-01): the subscription's currency and the end
 * of its current period, kept from its webhooks, so the plan card can say "Renews December 13, 2027 at $249". Nothing
 * to fill: no plan was live before (choir_seats off), and the next webhook fills any.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('groups', function (Blueprint $table): void {
            if (! Schema::hasColumn('groups', 'plan_currency')) {
                $table->string('plan_currency', 3)->nullable()->after('invoice_due_at');
            }

            if (! Schema::hasColumn('groups', 'plan_renews_at')) {
                $table->timestamp('plan_renews_at')->nullable()->after('plan_currency');
            }
        });
    }

    public function down(): void
    {
        Schema::table('groups', function (Blueprint $table): void {
            $table->dropColumn(['plan_currency', 'plan_renews_at']);
        });
    }
};
