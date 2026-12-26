<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * "Want to hear when there's something new?" (Hillel, 2026-12-24; App\Support\Mail\NewsEmails): when they said yes, to which
 * wording and where, and that they've been asked at all, with no moment. For every account there is: not asked yet, and no news.
 */
return new class extends Migration
{
    public function up(): void
    {
        foreach (['news_emails_at' => fn (Blueprint $table) => $table->timestamp('news_emails_at')->nullable(),
            'news_emails_wording' => fn (Blueprint $table) => $table->string('news_emails_wording', 20)->nullable(),
            'news_emails_place' => fn (Blueprint $table) => $table->string('news_emails_place', 12)->nullable(),
            'news_emails_asked' => fn (Blueprint $table) => $table->boolean('news_emails_asked')->default(false)] as $column => $add) {
            if (! Schema::hasColumn('users', $column)) {
                Schema::table('users', function (Blueprint $table) use ($add): void {
                    $add($table);
                });
            }
        }
    }

    public function down(): void
    {
        foreach (['news_emails_at', 'news_emails_wording', 'news_emails_place', 'news_emails_asked'] as $column) {
            if (Schema::hasColumn('users', $column)) {
                Schema::table('users', function (Blueprint $table) use ($column): void {
                    $table->dropColumn($column);
                });
            }
        }
    }
};
