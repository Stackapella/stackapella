<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A song's real tune in keys other than its own, for Fly the Song only (docs/fly-easy-plan.md, "The tune in several keys"). A
 * table of its own, so nothing that reads a song's guides can pick one up. Nothing to fill, and safe to run twice.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('flight_voices')) {
            return;
        }

        Schema::create('flight_voices', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('template_version_id')->constrained()->cascadeOnDelete();
            $table->string('part_key', 20);
            $table->tinyInteger('transpose');
            $table->foreignId('beta_submission_id')->unique()->constrained()->cascadeOnDelete();
            $table->string('media_key', 255);
            $table->unsignedInteger('sample_rate');
            $table->unsignedBigInteger('frames');
            $table->integer('offset_frames')->default(0);
            $table->timestamp('published_at');
            $table->timestamps();

            // One voice for each part and key.
            $table->unique(['template_version_id', 'part_key', 'transpose']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('flight_voices');
    }
};
