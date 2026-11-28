<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A verification link remembers where the sign-up came from (a path in the app, checked by IntendedUrl::app when the
 * link is made), so a link opened in a new tab lands on that lesson, not Home. Links made before have none: `/`.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasColumn('email_tokens', 'intended')) {
            return;
        }

        Schema::table('email_tokens', function (Blueprint $table): void {
            $table->string('intended', 2000)->nullable()->after('browser_hash');
        });
    }

    public function down(): void
    {
        if (Schema::hasColumn('email_tokens', 'intended')) {
            Schema::table('email_tokens', fn (Blueprint $table) => $table->dropColumn('intended'));
        }
    }
};
