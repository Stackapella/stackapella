<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * "Sung by" on one share (Hillel, 2026-12-24): the name its page, card and preview show for its sharer, a nickname allowed, in
 * place of their account's. Null for every share there is, which go on showing the account's name, so nothing is filled. Safe to run again.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('harmonies', 'sung_by')) {
            Schema::table('harmonies', static function (Blueprint $table): void {
                $table->string('sung_by', 80)->nullable()->after('title');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('harmonies', 'sung_by')) {
            Schema::table('harmonies', static function (Blueprint $table): void {
                $table->dropColumn('sung_by');
            });
        }
    }
};
