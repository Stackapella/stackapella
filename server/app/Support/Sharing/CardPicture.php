<?php

declare(strict_types=1);

namespace App\Support\Sharing;

use App\Models\Harmony;
use App\Services\Sharing\FlightCard;
use App\Services\Sharing\PaperCard;
use App\Services\Sharing\ShareCard;
use App\Services\Sharing\SongCard;

/**
 * The picture a share's link shows: its words and its parts' waveform on the songs' torn paper, as the site's own link pictures are
 * (plain, on dark, where a title is too long for the sheet or in letters its type hasn't), or for a flight of Fly the Song the song's own watercolor with the stars it won. A
 * flight that met something rare, or whose song has no sheet of its own, has the land it was flown over and its rings.
 */
final class CardPicture
{
    public function __construct(private readonly ShareCard $card, private readonly PaperCard $paper, private readonly FlightCard $flightCard, private readonly SongCard $songCard, private readonly HarmonyFacts $facts) {}

    public function of(Harmony $harmony): string
    {
        $flight = $harmony->flight;

        if ($flight === null) {
            return $this->recording($harmony);
        }

        $words = array_values($this->facts->drawn($harmony, Lettering::ALEGREYA));

        $moment = FlightPainting::known($flight['moment'] ?? null);
        $sheet = $moment === null ? SongSheet::path($harmony->templateVersion) : null;

        return $sheet !== null
            ? $this->songCard->render($sheet, $words[0], $words[1], Flight::won($flight))
            : $this->flightCard->render(...$words, stars: Flight::stars($flight, $harmony->templateVersion), painting: FlightPainting::path($harmony->templateVersion, $moment));
    }

    private function recording(Harmony $harmony): string
    {
        ['title' => $title, 'singers' => $singers, 'song' => $song] = $this->facts->drawn($harmony);
        // The small line on top is the song, unless it only says the title again.
        $label = str_starts_with(mb_strtolower($song), mb_strtolower($title)) ? '' : $song;
        $card = new LinkCard('sunset', $label, $title, $singers);

        return $card->writable() && $this->paper->holds($card, $harmony->tracks)
            ? $this->paper->render($card, PartShades::on($harmony->tracks, light: true))
            : $this->card->render($title, $singers, $song, PartShades::on($harmony->tracks, light: false));
    }
}
