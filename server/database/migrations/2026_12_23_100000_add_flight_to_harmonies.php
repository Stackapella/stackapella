<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A shared flight of Fly the Song (docs/fly-replay-plan.md, step 2): the singer's pitch line and what it was flown by, beside
 * the harmony's mix. Null for every share that isn't a flight, so nothing is filled. Safe to run again.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('harmonies', 'flight')) {
            Schema::table('harmonies', static function (Blueprint $table): void {
                $table->json('flight')->nullable()->after('tracks');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('harmonies', 'flight')) {
            Schema::table('harmonies', static function (Blueprint $table): void {
                $table->dropColumn('flight');
            });
        }
    }
};
