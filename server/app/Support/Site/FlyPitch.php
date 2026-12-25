<?php

declare(strict_types=1);

namespace App\Support\Site;

use App\Support\Pages\FlyPage;
use App\Support\Templates\FlySong;

/**
 * Fly the Song's one card on the public pages (site/_fly-pitch.blade.php), wherever new people come in: the first line of Twinkle
 * flown over the game's own land, and the same words under a line of the page's own (lang site.fly_pitch.lines). A song's page opens
 * the game on that song, and a part's page on that part of it (Hillel, 2026-12-25); every other page on Twinkle, an easy first
 * flight. At most one a page, after what the visitor came for, and only while the game is open to everyone (the fly_song switch). Never on an embedded tool, a legal page, a
 * comparison, or a page that sells a director something else.
 */
final class FlyPitch
{
    /** The page families that carry it. Each is a count's name (fly_pitch_shown:<family>), and ref() is its link's. */
    public const FAMILIES = ['part', 'song', 'home', 'tool', 'course', 'guide', 'songs', 'reference', 'warmup', 'for'];

    /**
     * How each family shows it (the designer's second pass, 2026-12-25): the painting across the page (`band`), the same one turned round, from
     * the sunset into the night (`mirror`), or a paper ticket with the flight as a postcard (`ticket`), where a band would stand right above the
     * night the page ends in. A family not named has the ticket.
     */
    private const FORMS = ['home' => 'band', 'song' => 'band', 'songs' => 'band', 'part' => 'mirror', 'tool' => 'mirror'];

    /** The tools whose line is their own; any other tool says 'plane'. */
    private const TOOLS = [
        'vocal-range-test' => 'range', 'vocal-key-finder' => 'key',
        'pitch-matching' => 'match', 'tuner' => 'voice', 'voice-tuner' => 'voice', 'just-intonation-tuner' => 'voice',
        'guitar-tuner' => 'strings', 'bass-tuner' => 'strings', 'ukulele-tuner' => 'strings', 'violin-tuner' => 'strings',
        'banjo-tuner' => 'strings', 'mandolin-tuner' => 'strings', 'cello-tuner' => 'strings', 'viola-tuner' => 'strings',
        'pitch-pipe' => 'note', 'tuning-forks' => 'note', '432-hz-tuning-fork' => 'note', 'drone' => 'note', 'tanpura' => 'note',
        'mic-test' => 'mic', 'audio-latency-test' => 'mic', 'metronome' => 'time', 'tap-tempo' => 'time',
        'interval-ear-training' => 'ear', 'chord-ear-training' => 'ear',
    ];

    /** The guides whose line is their own; any other guide says 'guide'. */
    private const GUIDES = [
        'singing-in-tune' => 'pitch', 'practise-intonation-with-a-drone' => 'pitch', 'ear-training' => 'pitch',
        'hold-your-part' => 'hold', 'practise-a-choir-part' => 'hold', 'find-your-part' => 'hold',
        'sight-reading-for-singers' => 'read', 'find-your-voice-type' => 'range',
    ];

    /**
     * The card for a page of this family: its line and its link. `$key` picks the line where a family has more than one (a tool's or
     * a guide's slug, or a line's own name). `$to` is the game's address for the page's own song or part (FlySong::link and part),
     * where it has one; `$form` another of the three ways to show it. Null while the game isn't open to everyone.
     *
     * @return array{family: string, form: string, title: string, url: string}|null
     */
    public static function card(string $family, ?string $key = null, ?string $to = null, ?string $form = null): ?array
    {
        if (! FlyPage::live()) {
            return null;
        }
        $name = match ($family) {
            'tool' => self::TOOLS[$key] ?? 'plane',
            'guide' => self::GUIDES[$key] ?? 'guide',
            default => $key ?? $family,
        };

        return [
            'family' => $family,
            'form' => $form ?? self::FORMS[$family] ?? 'ticket',
            'title' => (string) __('site.fly_pitch.lines.'.$name),
            'url' => $to ?? FlyPage::game([], self::ref($family)),
        ];
    }

    /** The source a family's card carries into the app (config counts.sources). */
    public static function ref(string $family): string
    {
        return match ($family) {
            'song' => FlySong::SOURCE,
            'part' => FlySong::PART,
            default => 'fly-'.$family,
        };
    }
}
