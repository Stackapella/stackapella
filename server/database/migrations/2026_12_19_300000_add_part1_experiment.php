<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * part1 (docs/part1-test-plan.md), started by the deploy that runs this: Hillel's "Yes, both" to the plan (2026-12-19,
 * through the coordinator). New devices that come from a song or part link, drawn in Home's openLinked, in their first
 * week (his yes covers that). It enrols until 2027-02-10 and is read a week later, at a fixed horizon. It excludes harm1,
 * the next test, so no device is in both. Safe to run again: an existing part1 is left as it is.
 */
return new class extends Migration
{
    public function up(): void
    {
        // Production's registry only, as short1's start was: tests and dev databases keep theirs as their migrations made
        // them, so no test or local flow is drawn into an arm by surprise.
        if (! app()->isProduction()) {
            return;
        }

        if (DB::table('experiments')->where('key', 'part1')->exists()) {
            return;
        }

        DB::table('experiments')->insert([
            'key' => 'part1',
            'what' => 'From a song or part link: today\'s app (A), or straight to Sing on that part, and the song leading Home from the first open (B)',
            'hypothesis' => 'Going straight to the part they came for, with their song leading Home, brings more of them back in their first week.',
            'arms' => json_encode([['arm' => 'a', 'weight' => 50], ['arm' => 'b', 'weight' => 50]]),
            'metric' => 'f_week1',
            'guardrails' => json_encode(['f_account', 'f_plus']),
            'audience' => json_encode(['new' => true, 'firstWeek' => true]),
            'excludes' => json_encode(['harm1']),
            'planned_per_arm' => 410,
            'starts_on' => now()->toDateString(),
            'ends_on' => '2027-02-10',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        Cache::forget('experiments.all');
        Cache::forget('funnel.current');
    }

    public function down(): void
    {
        // Left in place: its counts belong to it, and stopping it is the registry's job.
    }
};
