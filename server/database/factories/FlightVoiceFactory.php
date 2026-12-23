<?php

declare(strict_types=1);

namespace Database\Factories;

use App\Models\BetaSubmission;
use App\Models\FlightVoice;
use App\Models\TemplateVersion;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<FlightVoice>
 */
final class FlightVoiceFactory extends Factory
{
    protected $model = FlightVoice::class;

    public function definition(): array
    {
        return [
            'template_version_id' => TemplateVersion::factory(),
            'part_key' => 'soprano',
            'transpose' => -3,
            'beta_submission_id' => BetaSubmission::factory(),
            'media_key' => 'flight-voices/'.fake()->uuid().'.m4a',
            'sample_rate' => 48000,
            'frames' => 48000 * 36,
            'offset_frames' => 0,
            'published_at' => now(),
        ];
    }
}
