<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Flat choir plans (docs/plus-sales-plan.md section 1): one free trial per director, and a group's plan set by hand
 * (a larger choir's, or the founding season's) or paid by invoice.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('choir_trials')) {
            Schema::create('choir_trials', function (Blueprint $table): void {
                $table->id();
                // One per director, whichever group they start it with.
                $table->foreignId('user_id')->unique()->constrained()->cascadeOnDelete();
                $table->foreignId('first_group_id')->nullable()->constrained('groups')->nullOnDelete();
                $table->timestamp('started_at');
                $table->timestamp('ends_at');
                // The first rehearsal date set during it, which fixed its end.
                $table->date('rehearsal_on')->nullable();
                $table->timestamps();
            });
        }

        Schema::table('groups', function (Blueprint $table): void {
            if (! Schema::hasColumn('groups', 'plan_override')) {
                // larger or founding: set by hand (Admin, in sudo), with its singers and its end.
                $table->string('plan_override', 16)->nullable()->after('rehearsal_weekly');
                $table->unsignedSmallInteger('plan_limit')->nullable()->after('plan_override');
                $table->timestamp('plan_until')->nullable()->after('plan_limit');
            }

            if (! Schema::hasColumn('groups', 'invoice_due_at')) {
                // A plan paid by invoice: when its open invoice is due (cleared once Stripe says it's paid).
                $table->timestamp('invoice_due_at')->nullable()->after('plan_until');
            }
        });
    }

    public function down(): void
    {
        Schema::table('groups', function (Blueprint $table): void {
            $table->dropColumn(['plan_override', 'plan_limit', 'plan_until', 'invoice_due_at']);
        });
        Schema::dropIfExists('choir_trials');
    }
};
