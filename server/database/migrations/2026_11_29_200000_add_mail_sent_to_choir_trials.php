<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The choir trial's two emails to the director (docs/director-path-v2.md fix 9): when each went, so each goes once.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('choir_trials', function (Blueprint $table): void {
            if (! Schema::hasColumn('choir_trials', 'started_mail_at')) {
                $table->timestamp('started_mail_at')->nullable();
            }

            if (! Schema::hasColumn('choir_trials', 'ending_mail_at')) {
                $table->timestamp('ending_mail_at')->nullable();
            }
        });
    }

    public function down(): void
    {
        Schema::table('choir_trials', function (Blueprint $table): void {
            $table->dropColumn(['started_mail_at', 'ending_mail_at']);
        });
    }
};
