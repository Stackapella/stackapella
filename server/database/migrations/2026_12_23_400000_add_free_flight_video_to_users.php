<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Fly the Song (Hillel, 2026-12-23): each account's first flight video is free. The take it was made of, fixed by the first
 * one told of (flightVideos.claim); null until then, for every account there is.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('users', 'free_flight_video')) {
            Schema::table('users', function (Blueprint $table): void {
                $table->string('free_flight_video', 36)->nullable();
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('users', 'free_flight_video')) {
            Schema::table('users', function (Blueprint $table): void {
                $table->dropColumn('free_flight_video');
            });
        }
    }
};
