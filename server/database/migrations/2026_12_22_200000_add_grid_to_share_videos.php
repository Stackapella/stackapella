<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The grid video (docs/plus-value-plan.md, feature 4): a share video's layout, a grid's size, and whether it ends on our
 * card. The defaults are the video as it was, so nothing is filled. Safe to run again.
 */
return new class extends Migration
{
    public function up(): void
    {
        foreach ([
            'layout' => static fn (Blueprint $t) => $t->string('layout', 8)->default('strip'),
            'quality' => static fn (Blueprint $t) => $t->string('quality', 8)->default('standard'),
            'mark' => static fn (Blueprint $t) => $t->boolean('mark')->default(true),
        ] as $column => $add) {
            if (! Schema::hasColumn('share_videos', $column)) {
                Schema::table('share_videos', static function (Blueprint $t) use ($add): void {
                    $add($t);
                });
            }
        }
    }

    public function down(): void
    {
        foreach (['layout', 'quality', 'mark'] as $column) {
            if (Schema::hasColumn('share_videos', $column)) {
                Schema::table('share_videos', static function (Blueprint $t) use ($column): void {
                    $t->dropColumn($column);
                });
            }
        }
    }
};
