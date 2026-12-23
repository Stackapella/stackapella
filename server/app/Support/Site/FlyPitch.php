<?php

declare(strict_types=1);

namespace App\Support\Site;

use App\Support\Pages\FlyPage;

/**
 * Fly the Song's one card on the public pages (site/_fly-pitch.blade.php), wherever new people come in: the same picture, the
 * same loop and the same words under it everywhere, with a line of the page's own over them (lang site.fly_pitch.lines). At most
 * one a page, after what the visitor came for, and only while the game is open to everyone (the fly_song switch). Never on an
 * embedded tool, a legal page, a comparison, or a page that sells a director something else.
 */
final class FlyPitch
{
    /** The page families that carry it. Each is a count's name (fly_pitch_shown:<family>) and its link's ref (fly-<family>). */
    public const FAMILIES = ['part', 'song', 'home', 'tool', 'course', 'guide', 'songs', 'reference', 'warmup', 'for'];

    /** The tools whose line is their own; any other tool says 'tool'. */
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
     * The card for a page of this family: its line, its button, its link. `$key` picks the line where a family has more than
     * one (a tool's or a guide's slug, or a line's own name), `$fill` fills it, `$url` opens the page's own song.
     *
     * @param  array<string, string>  $fill
     * @return array{family: string, title: string, line: string, go: string, url: string, loop: ?string, film: array{wide: string, tall: string}|null}|null
     */
    public static function card(string $family, ?string $key = null, array $fill = [], ?string $url = null, bool $account = false): ?array
    {
        if (! FlyPage::live()) {
            return null;
        }
        $name = match ($family) {
            'tool' => self::TOOLS[$key] ?? 'tool',
            'guide' => self::GUIDES[$key] ?? 'guide',
            default => $key ?? $family,
        };

        return [
            'family' => $family,
            'title' => (string) __('site.fly_pitch.lines.'.$name, $fill),
            'line' => (string) __($account ? 'site.fly_pitch.what_account' : 'site.fly_pitch.what'),
            'go' => (string) __($url === null ? 'site.fly_pitch.go' : 'site.fly_pitch.go_song'),
            'url' => $url ?? FlyPage::game([], self::ref($family)),
            'loop' => FlyFilm::loop(),
            'film' => FlyFilm::film(),
        ];
    }

    /** The source a family's card carries into the app (config counts.sources). */
    public static function ref(string $family): string
    {
        return 'fly-'.$family;
    }
}
