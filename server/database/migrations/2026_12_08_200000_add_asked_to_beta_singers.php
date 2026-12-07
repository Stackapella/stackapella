<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Anyone can be asked to record, a volunteer too (Hillel, 2026-12-07): what Hillel asks for is marked on the assignment,
 * and a volunteer accepts the singers' agreement for it, kept apart from the volunteers' own they accepted before. Nothing
 * to fill: what volunteers have now they took themselves.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('beta_assignments', function (Blueprint $table): void {
            if (! Schema::hasColumn('beta_assignments', 'asked_at')) {
                $table->timestamp('asked_at')->nullable()->after('claimed_at');
            }
        });

        Schema::table('beta_singers', function (Blueprint $table): void {
            if (! Schema::hasColumn('beta_singers', 'asked_consent_version')) {
                $table->unsignedSmallInteger('asked_consent_version')->nullable()->after('consented_at');
            }

            if (! Schema::hasColumn('beta_singers', 'asked_consented_at')) {
                $table->timestamp('asked_consented_at')->nullable()->after('asked_consent_version');
            }
        });
    }

    public function down(): void
    {
        Schema::table('beta_assignments', function (Blueprint $table): void {
            $table->dropColumn('asked_at');
        });
        Schema::table('beta_singers', function (Blueprint $table): void {
            $table->dropColumn(['asked_consent_version', 'asked_consented_at']);
        });
    }
};
