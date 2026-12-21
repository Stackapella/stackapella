<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Where a take was sung (docs/kite-game-plan.md, "Flight as a take"; Hillel, 2026-12-21: "make sure we build it so any
 * song can be used and it acts like any other recording"): `source` on a take and on a board's score, `flight` for one
 * flown in Fly the Song. Null is Sing, as every take before this was, so nothing is filled. Safe to run again.
 */
return new class extends Migration
{
    public function up(): void
    {
        foreach (['takes' => 'played', 'part_scores' => 'output'] as $table => $after) {
            if (! Schema::hasColumn($table, 'source')) {
                Schema::table($table, static function (Blueprint $t) use ($after): void {
                    $t->string('source', 16)->nullable()->after($after);
                });
            }
        }
    }

    public function down(): void
    {
        foreach (['takes', 'part_scores'] as $table) {
            if (Schema::hasColumn($table, 'source')) {
                Schema::table($table, static function (Blueprint $t): void {
                    $t->dropColumn('source');
                });
            }
        }
    }
};
