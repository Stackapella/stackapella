<?php

declare(strict_types=1);

namespace App\Support\Sharing;

use App\Models\Harmony;
use App\Services\Sharing\FlightCard;
use App\Services\Sharing\ShareCard;

/** The picture a share's link shows: its parts' waveform, or for a flight of Fly the Song the country it was flown over and its stars. */
final class CardPicture
{
    public function __construct(private readonly ShareCard $card, private readonly FlightCard $flightCard, private readonly HarmonyFacts $facts) {}

    public function of(Harmony $harmony): string
    {
        $words = [$this->facts->title($harmony), $this->facts->singersLine($harmony), $this->facts->songLine($harmony)];

        return $harmony->flight === null
            ? $this->card->render(...$words, tracks: $harmony->tracks)
            : $this->flightCard->render(...$words, stars: Flight::stars($harmony->flight, $harmony->templateVersion), painting: FlightPainting::path($harmony->templateVersion, $harmony->flight['moment'] ?? null));
    }
}
