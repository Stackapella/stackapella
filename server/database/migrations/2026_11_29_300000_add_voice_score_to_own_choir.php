<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A saved voice's score, and a weaker re-recording held for the singer's choice instead of replacing it (2026-11-29,
 * with ai-design and ai-modal): the numbers of the stretch each voice was cut from, the saved voice a clip job was
 * ranked against, and whether its song was made from that earlier voice.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('own_choir_voices', function (Blueprint $table): void {
            if (! Schema::hasColumn('own_choir_voices', 'fit')) {
                $table->decimal('fit', 4, 3)->nullable();
                $table->decimal('noise_below_db', 5, 1)->nullable();
                $table->decimal('score_seconds', 5, 1)->nullable();
            }
        });

        Schema::table('own_choir_requests', function (Blueprint $table): void {
            if (! Schema::hasColumn('own_choir_requests', 'against_voice_id')) {
                $table->foreignId('against_voice_id')->nullable()->constrained('own_choir_voices')->nullOnDelete();
                $table->boolean('voice_kept')->default(false);
                $table->string('clip_detail', 16)->nullable();
            }
        });
    }

    public function down(): void
    {
        Schema::table('own_choir_requests', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('against_voice_id');
            $table->dropColumn(['voice_kept', 'clip_detail']);
        });

        Schema::table('own_choir_voices', function (Blueprint $table): void {
            $table->dropColumn(['fit', 'noise_below_db', 'score_seconds']);
        });
    }
};
