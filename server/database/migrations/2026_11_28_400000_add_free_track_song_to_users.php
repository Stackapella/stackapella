<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Learning tracks (docs/plus-sales-plan.md section 2): the first song whose practice tracks an account took free, fixed
 * by its first download (tracks.claim).
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('users', 'free_track_song')) {
            Schema::table('users', function (Blueprint $table): void {
                $table->string('free_track_song', 80)->nullable();
            });
        }
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->dropColumn('free_track_song');
        });
    }
};
