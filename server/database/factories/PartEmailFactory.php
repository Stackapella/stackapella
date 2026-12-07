<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Models\PartEmail;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<PartEmail>
 */
final class PartEmailFactory extends Factory
{
    protected $model = PartEmail::class;

    public function definition(): array
    {
        return ['user_id' => User::factory(), 'song' => 'first', 'sung' => 1, 'next_part' => null, 'sung_at' => now(), 'asked_at' => now()];
    }
}
