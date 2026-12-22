<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Two choices of a Plus member's (docs/plus-value-plan.md, feature 11): whether a shared song's page shows the Plus badge
 * beside their name (on by default, Hillel 2026-12-21), and whether features in early access appear for them (off).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            if (! Schema::hasColumn('users', 'show_plus_badge')) {
                $table->boolean('show_plus_badge')->default(true);
            }

            if (! Schema::hasColumn('users', 'early_access')) {
                $table->boolean('early_access')->default(false);
            }
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->dropColumn(['show_plus_badge', 'early_access']);
        });
    }
};
