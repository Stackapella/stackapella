<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Models\SchoolLicense;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<SchoolLicense>
 */
final class SchoolLicenseFactory extends Factory
{
    protected $model = SchoolLicense::class;

    public function definition(): array
    {
        return ['teacher_id' => User::factory(), 'method' => SchoolLicense::CARD, 'currency' => 'usd'];
    }
}
