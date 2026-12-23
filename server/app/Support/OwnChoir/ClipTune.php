<?php

declare(strict_types=1);

namespace App\Support\OwnChoir;

use App\Actions\OwnChoir\OwnChoirRequests;
use App\Models\Template;
use App\Models\TemplateVersion;
use App\Models\User;
use Illuminate\Validation\ValidationException;

/**
 * The tune a choir clip sings (Hillel, 2026-11-23: "let's go with Happy Birthday"): voice-capture by default (Happy
 * Birthday, then For He's a Jolly Good Fellow; hidden, listed nowhere), whatever song is being made, or another tune the
 * singer chose from the allow-list (Hillel, 2026-11-23).
 */
final class ClipTune
{
    /** Guided capture's clip (the guided_capture switch, Hillel 2026-11-28): six held notes, no song. */
    public const GUIDED = 'voice-capture-guided';

    /** Its held notes: how many, each vowel's seconds ("ah" then "oo" on one pitch), and the quiet between notes. */
    public const GUIDED_NOTES = 6;

    public const GUIDED_VOWEL_SECONDS = 1.5;

    public const GUIDED_GAP_SECONDS = 0.6;

    /** The guided clip's whole length: 6 x 3.0 + 5 x 0.6 = 21 seconds. */
    public static function guidedSeconds(): float
    {
        return self::GUIDED_NOTES * 2 * self::GUIDED_VOWEL_SECONDS + (self::GUIDED_NOTES - 1) * self::GUIDED_GAP_SECONDS;
    }

    /**
     * The template version a clip sings: one the singer chose from config `own_choir.clip_templates`, the recommended one
     * by default, or guided capture's held notes; else 422.
     *
     * @param  list<int>|null  $guided  the held notes' MIDI pitches, for a guided clip
     */
    public static function version(?string $clipTemplateId, TemplateVersion $song, ?array $guided = null): TemplateVersion
    {
        if ($clipTemplateId === self::GUIDED || $guided !== null) {
            if ($clipTemplateId !== self::GUIDED || $guided === null) {
                throw ValidationException::withMessages(['guided' => __('validation.required', ['attribute' => 'guided'])]);
            }

            return self::guidedVersion($guided);
        }

        $songSlug = (string) $song->template?->slug;
        $slug = $clipTemplateId ?? self::default();

        if (! array_key_exists($slug, (array) config('own_choir.clip_templates'))) {
            throw ValidationException::withMessages(['clipTemplateId' => __('validation.in', ['attribute' => 'clipTemplateId'])]);
        }

        // Hidden (withdrawn) from every listing, still served.
        if ($slug === $songSlug) {
            return $song;
        }

        return Template::query()->with('currentVersion')->where('slug', $slug)->whereNull('owner_id')->whereNull('deleted_at')->first()->currentVersion
            ?? throw new \LogicException("The clip template {$slug} is in the catalog.");
    }

    /**
     * The tunes a singer may choose, in the order shown: the recommended slow tune first (Amazing Grace all year; Hillel,
     * 2026-11-28: the quick Happy Birthday makes a robotic voice), then the rest
     * in config order, each with the beat it stops on (null: the whole tune). A song still hidden in the library is listed
     * for staff alone, who can open it there; voice-capture is hidden by design, and shown as Happy Birthday.
     *
     * @return list<array{templateId: string, stopBeat: float|null, songId: string, slow: bool, recommended: bool}>
     */
    public static function songs(?User $user = null): array
    {
        $recommended = self::recommended();
        $songs = [];
        $staff = $user !== null && ($user->is_admin || $user->is_editor);
        $hidden = $staff ? [] : Template::query()->whereIn('slug', array_keys((array) config('own_choir.clip_templates')))->whereNull('owner_id')->whereNotNull('withdrawn_at')->pluck('slug')->all();

        foreach ((array) config('own_choir.clip_templates') as $slug => $stop) {
            $slug = (string) $slug;

            if (in_array($slug, $hidden, true) && ! array_key_exists($slug, (array) config('own_choir.clip_songs'))) {
                continue;
            }

            $songs[] = ['templateId' => $slug, 'stopBeat' => $stop === null ? null : (float) $stop, 'songId' => self::choirSong($slug), 'slow' => in_array($slug, (array) config('own_choir.clip_slow'), true), 'recommended' => $slug === $recommended];
        }

        usort($songs, static fn (array $a, array $b): int => (int) $b['recommended'] <=> (int) $a['recommended']);

        return $songs;
    }

    /** The tune offered first (Amazing Grace, all year), if it's a clip tune; else none. */
    public static function recommended(): ?string
    {
        $pick = (string) config('own_choir.clip_recommended');

        return array_key_exists($pick, (array) config('own_choir.clip_templates')) ? $pick : null;
    }

    /**
     * The clip's template.json as sung: every part's guide notes starting before its stop beat, unchanged (the app trims
     * its copy by the same rule), transposed by the semitones the singer's first note moved it.
     *
     * @return array<string, mixed>
     */
    public static function sung(TemplateVersion $version, int $transpose = 0): array
    {
        $data = (array) $version->data;
        $stop = ((array) config('own_choir.clip_templates'))[(string) $version->template?->slug] ?? null;

        if ($stop === null && $transpose === 0) {
            return $data;
        }

        $data['parts'] = array_map(static function (mixed $part) use ($stop, $transpose): mixed {
            if (is_array($part) && is_array($part['guide']['notes'] ?? null)) {
                $kept = array_filter($part['guide']['notes'], static fn (mixed $n): bool => is_array($n) && ($stop === null || (float) ($n['beat'] ?? 0) < (float) $stop));
                // Transposed to the singer's first note: the notes they actually heard and sang.
                $part['guide']['notes'] = array_values(array_map(static fn (array $n): array => is_numeric($n['pitch'] ?? null) ? array_replace($n, ['pitch' => (int) $n['pitch'] + $transpose]) : $n, $kept));
            }

            return $part;
        }, (array) ($data['parts'] ?? []));

        return $data;
    }

    /**
     * Guided capture's clip as a template version (never saved): one part, each held note "ah" (a breath before it) then
     * "oo" on its pitch, at tempo 60 so a beat is a second, the next note after the quiet. The worker labels its reference
     * from it as from any clip tune (ai-modal, 2026-11-28: "ah" is en_AA1, "oo" en_UW1; a gap is a rest).
     *
     * @param  list<int>  $notes
     */
    public static function guidedVersion(array $notes): TemplateVersion
    {
        // The request checks six held notes before this (a clip with none is never guided).
        if ($notes === []) {
            throw new \InvalidArgumentException('A guided clip has its held notes.');
        }

        $guide = [];
        $beat = 0.0;

        foreach (array_values($notes) as $pitch) {
            $guide[] = ['beat' => round($beat, 3), 'length' => self::GUIDED_VOWEL_SECONDS, 'pitch' => (int) $pitch, 'lyric' => 'ah', 'br' => true];
            $guide[] = ['beat' => round($beat + self::GUIDED_VOWEL_SECONDS, 3), 'length' => self::GUIDED_VOWEL_SECONDS, 'pitch' => (int) $pitch, 'lyric' => 'oo'];
            $beat += 2 * self::GUIDED_VOWEL_SECONDS + self::GUIDED_GAP_SECONDS;
        }

        $pitches = array_map('intval', $notes);
        $version = new TemplateVersion;
        $version->forceFill(['version' => 1, 'data' => [
            'id' => self::GUIDED, 'version' => 1, 'title' => 'Held notes', 'tempo' => 60, 'timeSignature' => '4/4', 'pickupBeats' => 0,
            'parts' => [['key' => 'voice', 'name' => 'Voice', 'melody' => true, 'range' => ['low' => min($pitches), 'high' => max($pitches)], 'guide' => ['notes' => $guide]]],
        ]]);
        $template = new Template;
        $template->forceFill(['slug' => self::GUIDED, 'title' => 'Held notes']);
        $version->setRelation('template', $template);

        return $version;
    }

    /** The song a clip tune makes as the free song: Happy Birthday for voice-capture, else the tune's own song. */
    public static function choirSong(string $clipSlug): string
    {
        return (string) (((array) config('own_choir.clip_songs'))[$clipSlug] ?? $clipSlug);
    }

    /** A clip sent without a tune sings the recommended one (the config's default only when none is). */
    public static function default(): string
    {
        return self::recommended() ?? (string) config('own_choir.clip_template', 'happy-birthday');
    }

    /** The tune's melody key. */
    public static function melody(TemplateVersion $version): ?string
    {
        return OwnChoirRequests::melody((array) $version->data);
    }
}
