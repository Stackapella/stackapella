<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Guided capture (the guided_capture switch, 2026-11-28): a clip of held notes keeps its notes, from which its labels are
 * built (App\Support\OwnChoir\ClipTune::guidedVersion).
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('own_choir_requests', 'clip_guided')) {
            Schema::table('own_choir_requests', function (Blueprint $table): void {
                $table->json('clip_guided')->nullable()->after('clip_template_version_id');
            });
        }
    }

    public function down(): void
    {
        Schema::table('own_choir_requests', function (Blueprint $table): void {
            $table->dropColumn('clip_guided');
        });
    }
};
