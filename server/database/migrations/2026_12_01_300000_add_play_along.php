<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Play along (docs/play-along-plan.md, Hillel's yes of 2026-12-01): a take recorded while playing guitar or ukulele
 * (stars, live pitch and the bleed check off for it), and the account's "I play" (the instrument and left-handed).
 * Nothing to fill: every take so far was sung alone, and no one has chosen an instrument.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('takes', function (Blueprint $table): void {
            if (! Schema::hasColumn('takes', 'played')) {
                $table->boolean('played')->default(false)->after('sha256');
            }
        });

        Schema::table('users', function (Blueprint $table): void {
            if (! Schema::hasColumn('users', 'play')) {
                $table->json('play')->nullable()->after('back_on');
            }
        });
    }

    public function down(): void
    {
        Schema::table('takes', function (Blueprint $table): void {
            $table->dropColumn('played');
        });

        Schema::table('users', function (Blueprint $table): void {
            $table->dropColumn('play');
        });
    }
};
