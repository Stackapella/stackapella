<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Models\ChoirTrial;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ChoirTrial>
 */
final class ChoirTrialFactory extends Factory
{
    protected $model = ChoirTrial::class;

    public function definition(): array
    {
        return [
            'user_id' => User::factory(),
            'started_at' => now(),
            'ends_at' => now()->addDays(30),
        ];
    }
}
