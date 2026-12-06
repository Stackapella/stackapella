<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * The emails a person turned off (Hillel, 2026-12-06: "Make sure we don't email them any more"): a list of
 * App\Support\Mail\MailKinds::OFFABLE, null for none. The two switches that came before it (choir_email, idea_emails)
 * stay, kept in step; an account that had turned either off starts with it in the list. Only rows not yet filled.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            if (! Schema::hasColumn('users', 'emails_off')) {
                $table->json('emails_off')->nullable()->after('choir_email');
            }
        });

        DB::table('users')->whereNull('emails_off')->where(fn ($q) => $q->where('choir_email', false)->orWhere('idea_emails', false))
            ->orderBy('id')->select(['id', 'choir_email', 'idea_emails'])
            ->chunkById(500, function ($rows): void {
                foreach ($rows as $row) {
                    $off = array_values(array_filter([$row->choir_email ? null : 'choir', $row->idea_emails ? null : 'ideas']));
                    DB::table('users')->where('id', $row->id)->whereNull('emails_off')->update(['emails_off' => json_encode($off)]);
                }
            });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->dropColumn('emails_off');
        });
    }
};
