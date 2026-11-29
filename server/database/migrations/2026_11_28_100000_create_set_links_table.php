<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A director's set links (the set_links switch): a code and its songs, nothing about the choir (no name, no title,
 * no account, no address).
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('set_links')) {
            return;
        }

        Schema::create('set_links', function (Blueprint $table): void {
            $table->id();
            $table->char('code', 8)->unique();
            // [{song, part|null}], in the director's order.
            $table->json('items');
            // The same items in the same order are one set (sha256 of their JSON).
            $table->char('items_hash', 64)->unique();
            $table->timestamp('created_at')->useCurrent();
            // The last day it was opened, for pruning a set nobody opens for a year.
            $table->date('opened_on')->nullable()->index();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('set_links');
    }
};
