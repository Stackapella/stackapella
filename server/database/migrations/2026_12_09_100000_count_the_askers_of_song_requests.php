<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Whoever asked for a song counts among those who want it, even if they took their vote back (2026-12-08: the live
 * request read "0 want it"). App\Actions\Requests\SongRequests::recount keeps it so from here; safe to run again.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::update('update song_requests set votes_count = (select count(*) from song_request_votes v where v.song_request_id = song_requests.id)
            + (case when user_id is not null and not exists (select 1 from song_request_votes v where v.song_request_id = song_requests.id and v.user_id = song_requests.user_id) then 1 else 0 end)');
    }

    public function down(): void
    {
        // Only a number, counted afresh: nothing to take back.
    }
};
