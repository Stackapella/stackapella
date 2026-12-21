<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * An experiment's `measures` (Hillel, 2026-12-21: "make sure we're tracking overall engagement with this test, not just do
 * they come back"): kinds counted per arm and shown beside the funnel, never what it is decided on. part1's are filled:
 * week one's days, takes and minutes in kept takes, its song (a part, two parts, another song) and the features used.
 * Counted from this deploy: earlier arrivals have none. Safe to run again.
 */
return new class extends Migration
{
    public const PART1 = [
        'w1_day', 'w1_take', 'w1_min',
        'f_song', 'f_song_parts', 'f_song_other',
        'f_choir', 'f_take', 'f_practice', 'ft:course', 'ft:warmup', 'f_plan', 'f_remind', 'f_share',
    ];

    public function up(): void
    {
        if (! Schema::hasColumn('experiments', 'measures')) {
            Schema::table('experiments', static function (Blueprint $table): void {
                $table->json('measures')->nullable()->after('guardrails');
            });
        }

        // Only a part1 that has none yet (production's; tests and dev databases have no part1 row).
        DB::table('experiments')->where('key', 'part1')->whereNull('measures')->update(['measures' => json_encode(self::PART1), 'updated_at' => now()]);

        Cache::forget('experiments.all');
    }

    public function down(): void
    {
        if (Schema::hasColumn('experiments', 'measures')) {
            Schema::table('experiments', static function (Blueprint $table): void {
                $table->dropColumn('measures');
            });
        }
    }
};
