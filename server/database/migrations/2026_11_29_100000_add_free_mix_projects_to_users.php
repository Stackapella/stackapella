<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Mix downloads (docs/plus-sales-plan.md section 7.4): the own songs whose mix an account downloaded free, at most the
 * free plan's `mixes` (mixes.claim). Device UUIDs, since a song may not be synced when it's downloaded.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('users', 'free_mix_projects')) {
            Schema::table('users', function (Blueprint $table): void {
                $table->json('free_mix_projects')->nullable();
            });
        }
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->dropColumn('free_mix_projects');
        });
    }
};
