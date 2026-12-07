<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * "Email me when my next part is ready" (docs/first-song-plan.md; Hillel's one exception to no recurring email): who
 * tapped it and where their song is, and each email that went. Three at most, ever, is the table's own rule: an email
 * is its account and its number, 1 to 3, so a fourth has no row to be.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('part_emails')) {
            Schema::create('part_emails', function (Blueprint $table): void {
                $table->id();
                $table->foreignId('user_id')->unique()->constrained()->cascadeOnDelete();
                // `first` (the first line of Amazing Grace) or a library song's slug.
                $table->string('song', 80);
                $table->unsignedTinyInteger('sung');
                // The next part's key; null once every part is sung (a library song), and always for `first`, which has its own order.
                $table->string('next_part', 40)->nullable();
                $table->timestamp('sung_at')->nullable();
                $table->timestamp('asked_at')->nullable();
                $table->timestamp('stopped_at')->nullable();
                $table->timestamps();
                $table->index('sung_at');
            });
        }

        if (! Schema::hasTable('part_email_sends')) {
            Schema::create('part_email_sends', function (Blueprint $table): void {
                $table->foreignId('user_id')->constrained()->cascadeOnDelete();
                $table->unsignedTinyInteger('number');
                $table->string('song', 80);
                $table->unsignedTinyInteger('sung');
                $table->timestamp('queued_at')->nullable();
                $table->timestamp('sent_at')->nullable();
                $table->primary(['user_id', 'number']);
                // The same part isn't ready twice.
                $table->unique(['user_id', 'song', 'sung']);
            });
            DB::statement('alter table part_email_sends add constraint part_email_sends_three check (number between 1 and 3)');
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('part_email_sends');
        Schema::dropIfExists('part_emails');
    }
};
