<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The class licence (docs/class-license-plan.md): a teacher's licence, one a class a year, paid by card or by invoice
 * through its own Cashier subscription (type school_<id>). Its state is the subscription's; this keeps what Stripe last
 * said of its period and its open invoice, and how it was bought. Nothing to fill: none has been sold self-serve.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('school_licenses')) {
            return;
        }

        Schema::create('school_licenses', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('teacher_id')->constrained('users')->cascadeOnDelete();
            $table->string('method', 8);
            $table->char('currency', 3);
            $table->string('organisation', 200)->nullable();
            $table->timestamp('renews_at')->nullable();
            $table->timestamp('invoice_due_at')->nullable();
            $table->timestamps();
            $table->index(['teacher_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('school_licenses');
    }
};
