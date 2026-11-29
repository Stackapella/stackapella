<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Models\SetLink;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<SetLink>
 */
final class SetLinkFactory extends Factory
{
    protected $model = SetLink::class;

    public function definition(): array
    {
        $items = [['song' => 'silent-night', 'part' => 'alto'], ['song' => 'silent-night', 'part' => (string) Str::random(6)]];

        return [
            'code' => Str::random(8),
            'items' => $items,
            'items_hash' => SetLink::hashOf($items),
        ];
    }
}
