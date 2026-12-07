<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The Stripe Checkout last opened for a choir's plan, and for a class licence (ai-voice, 2026-12-07), so a second closes
 * it and the two can't both be paid. Nothing to fill: one open before this closes itself within a day.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('groups', function (Blueprint $table): void {
            if (! Schema::hasColumn('groups', 'plan_checkout_id')) {
                $table->string('plan_checkout_id', 128)->nullable()->after('plan_until');
            }

            if (! Schema::hasColumn('groups', 'plan_checkout_at')) {
                $table->timestamp('plan_checkout_at')->nullable()->after('plan_checkout_id');
            }
        });

        Schema::table('school_licenses', function (Blueprint $table): void {
            if (! Schema::hasColumn('school_licenses', 'stripe_checkout_id')) {
                $table->string('stripe_checkout_id', 128)->nullable()->after('organisation');
            }
        });
    }

    public function down(): void
    {
        Schema::table('groups', function (Blueprint $table): void {
            $table->dropColumn(['plan_checkout_id', 'plan_checkout_at']);
        });
        Schema::table('school_licenses', function (Blueprint $table): void {
            $table->dropColumn('stripe_checkout_id');
        });
    }
};
