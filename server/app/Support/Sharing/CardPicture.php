<?php

declare(strict_types=1);

namespace App\Support\Sharing;

use App\Models\Harmony;
use App\Services\Sharing\FlightCard;
use App\Services\Sharing\ShareCard;
use App\Services\Sharing\SongCard;

/**
 * The picture a share's link shows: its parts' waveform, or for a flight of Fly the Song the song's own watercolor with the stars it won. A
 * flight that met something rare, or whose song has no sheet of its own, has the land it was flown over and its rings.
 */
final class CardPicture
{
    public function __construct(private readonly ShareCard $card, private readonly FlightCard $flightCard, private readonly SongCard $songCard, private readonly HarmonyFacts $facts) {}

    public function of(Harmony $harmony): string
    {
        $words = [$this->facts->title($harmony), $this->facts->singersLine($harmony), $this->facts->songLine($harmony)];
        $flight = $harmony->flight;

        if ($flight === null) {
            return $this->card->render(...$words, tracks: $harmony->tracks);
        }

        $moment = FlightPainting::known($flight['moment'] ?? null);
        $sheet = $moment === null ? SongSheet::path($harmony->templateVersion) : null;

        return $sheet !== null
            ? $this->songCard->render($sheet, $words[0], $words[1], Flight::won($flight))
            : $this->flightCard->render(...$words, stars: Flight::stars($flight, $harmony->templateVersion), painting: FlightPainting::path($harmony->templateVersion, $moment));
    }
}
