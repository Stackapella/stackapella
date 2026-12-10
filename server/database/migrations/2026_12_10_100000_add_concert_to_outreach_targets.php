<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * An organization's upcoming concert, for the repertoire angle (docs/targeted-marketing-plan.md, item 2): its title, day
 * and published page, and the library songs it sings, each with the page that says so.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasColumn('outreach_targets', 'concert_title')) {
            return;
        }

        Schema::table('outreach_targets', function (Blueprint $table): void {
            $table->string('concert_title', 200)->nullable()->after('timing_note');
            $table->date('concert_on')->nullable()->after('concert_title');
            $table->string('concert_url', 500)->nullable()->after('concert_on');
            $table->json('concert_pieces')->nullable()->after('concert_url');
        });
    }

    public function down(): void
    {
        Schema::table('outreach_targets', function (Blueprint $table): void {
            $table->dropColumn(['concert_title', 'concert_on', 'concert_url', 'concert_pieces']);
        });
    }
};
