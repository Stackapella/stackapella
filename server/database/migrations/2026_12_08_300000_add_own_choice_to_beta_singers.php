<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A singer Hillel invited can also choose songs themselves (Hillel, 2026-12-08), unpaid, under the volunteers' agreement:
 * their yes to it is kept beside the singers' one, never over it, and what they chose is marked on the assignment. Nothing
 * to fill: everything an invited singer has now, Hillel asked for.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('beta_singers', function (Blueprint $table): void {
            if (! Schema::hasColumn('beta_singers', 'volunteer_consent_version')) {
                $table->unsignedSmallInteger('volunteer_consent_version')->nullable()->after('asked_consented_at');
            }

            if (! Schema::hasColumn('beta_singers', 'volunteer_consented_at')) {
                $table->timestamp('volunteer_consented_at')->nullable()->after('volunteer_consent_version');
            }
        });

        Schema::table('beta_assignments', function (Blueprint $table): void {
            if (! Schema::hasColumn('beta_assignments', 'chosen_at')) {
                $table->timestamp('chosen_at')->nullable()->after('asked_at');
            }
        });
    }

    public function down(): void
    {
        Schema::table('beta_singers', function (Blueprint $table): void {
            $table->dropColumn(['volunteer_consent_version', 'volunteer_consented_at']);
        });
        Schema::table('beta_assignments', function (Blueprint $table): void {
            $table->dropColumn('chosen_at');
        });
    }
};
