<?php

declare(strict_types=1);

use App\Support\Stats\ReportDay;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * An account's own first day and the last day its return was counted (ai-voice, 2026-12-01; the data read's point 2): an
 * account back on another browser counted as a new device, so a signed-in return now counts against the account's first
 * day, once an account a day. One day each, never a list. Existing accounts start at their earliest of the day they were
 * made (in the report's zone) and the days they first tried a feature (tried, kept by their devices); only the unfilled.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            if (! Schema::hasColumn('users', 'first_day')) {
                $table->date('first_day')->nullable()->after('tried');
            }

            if (! Schema::hasColumn('users', 'back_on')) {
                $table->date('back_on')->nullable()->after('first_day');
            }
        });

        DB::table('users')->whereNull('first_day')->select(['id', 'created_at', 'tried'])->orderBy('id')->chunkById(500, function ($users): void {
            foreach ($users as $user) {
                $days = array_filter((array) json_decode((string) ($user->tried ?? 'null'), true), static fn (mixed $day): bool => is_string($day) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $day) === 1);

                if ($user->created_at !== null) {
                    $days[] = Carbon::parse((string) $user->created_at, 'UTC')->setTimezone(ReportDay::zone())->toDateString();
                }

                if ($days !== []) {
                    DB::table('users')->where('id', $user->id)->update(['first_day' => min($days)]);
                }
            }
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->dropColumn(['first_day', 'back_on']);
        });
    }
};
