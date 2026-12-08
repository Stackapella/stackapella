<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * "Your song is ready", one email a song request (Hillel, 2026-12-08): when it went, so it's never sent twice. It's a new
 * kind of email with its own switch, so whoever had turned every kind off has this one off too, from the start.
 */
return new class extends Migration
{
    private const BEFORE = ['sign_in', 'lessons', 'choir', 'ideas', 'billing', 'notices'];

    public function up(): void
    {
        Schema::table('song_requests', function (Blueprint $table): void {
            if (! Schema::hasColumn('song_requests', 'emailed_at')) {
                $table->timestamp('emailed_at')->nullable()->after('released_at');
            }
        });

        // Choir's and ideas' own columns say whether those are off (App\Support\Mail\MailPreferences).
        foreach (DB::table('users')->whereNotNull('emails_off')->where('choir_email', false)->where('idea_emails', false)->get(['id', 'emails_off']) as $user) {
            $off = (array) json_decode((string) $user->emails_off, true);

            if (array_diff(self::BEFORE, [...$off, 'choir', 'ideas']) === [] && ! in_array('requests', $off, true)) {
                DB::table('users')->where('id', $user->id)->update(['emails_off' => json_encode([...array_values($off), 'requests'])]);
            }
        }
    }

    public function down(): void
    {
        Schema::table('song_requests', function (Blueprint $table): void {
            $table->dropColumn('emailed_at');
        });
    }
};
