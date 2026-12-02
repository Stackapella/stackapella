<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * "What should we call you?" (Hillel, 2026-12-02, through ai-voice and ai-frontend): asked once on Home of an account
 * with no name, when it was answered or skipped. Nothing to fill: no account has been asked yet.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            if (! Schema::hasColumn('users', 'name_asked_at')) {
                $table->timestamp('name_asked_at')->nullable()->after('play');
            }
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->dropColumn('name_asked_at');
        });
    }
};
