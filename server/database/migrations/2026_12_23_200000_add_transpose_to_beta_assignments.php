<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A part asked for in another key (Hillel, 2026-12-22): how many half steps from the song's own, 0 for every part asked
 * for so far. The same part may be asked for in its own key and in another, so the key joins the unique index. Nothing to
 * fill, and safe to run twice.
 */
return new class extends Migration
{
    private const OLD = 'beta_assignments_beta_singer_id_template_id_part_key_unique';

    private const NEW = 'beta_assignments_singer_part_transpose_unique';

    public function up(): void
    {
        if (! Schema::hasColumn('beta_assignments', 'transpose')) {
            Schema::table('beta_assignments', function (Blueprint $table): void {
                $table->tinyInteger('transpose')->default(0)->after('part_key');
            });
        }

        // The new one first: the singer's foreign key needs an index that starts with it all along.
        if (! Schema::hasIndex('beta_assignments', self::NEW)) {
            Schema::table('beta_assignments', function (Blueprint $table): void {
                $table->unique(['beta_singer_id', 'template_id', 'part_key', 'transpose'], self::NEW);
            });
        }

        if (Schema::hasIndex('beta_assignments', self::OLD)) {
            Schema::table('beta_assignments', function (Blueprint $table): void {
                $table->dropUnique(self::OLD);
            });
        }
    }

    public function down(): void
    {
        Schema::table('beta_assignments', function (Blueprint $table): void {
            $table->unique(['beta_singer_id', 'template_id', 'part_key'], self::OLD);
        });
        Schema::table('beta_assignments', function (Blueprint $table): void {
            $table->dropUnique(self::NEW);
            $table->dropColumn('transpose');
        });
    }
};
