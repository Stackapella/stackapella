<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The founding season's invoice (Hillel, 2026-11-30: "automatci is good"; docs/plus-sales-plan.md section 4): its
 * Stripe id, state and hosted page on the group, one per choir. Its billing email, PO and organisation stay on Stripe's side.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('groups', function (Blueprint $table): void {
            if (! Schema::hasColumn('groups', 'founding_invoice_id')) {
                $table->string('founding_invoice_id', 64)->nullable()->after('invoice_due_at');
            }

            if (! Schema::hasColumn('groups', 'founding_invoice_status')) {
                $table->string('founding_invoice_status', 16)->nullable()->after('founding_invoice_id');
            }

            // Stripe's hosted page for it, for Admin (staff only).
            if (! Schema::hasColumn('groups', 'founding_invoice_url')) {
                $table->string('founding_invoice_url', 512)->nullable()->after('founding_invoice_status');
            }
        });
    }

    public function down(): void
    {
        Schema::table('groups', function (Blueprint $table): void {
            $table->dropColumn(['founding_invoice_id', 'founding_invoice_status', 'founding_invoice_url']);
        });
    }
};
