<?php

declare(strict_types=1);

namespace App\Http\Controllers\Public;

use App\Http\Controllers\Controller;
use App\Models\Template;
use App\Support\Http\Hosts;
use App\Support\Pages\Landing;
use App\Support\Pages\PageGone;
use App\Support\Pages\SongPage;
use App\Support\Pages\VoiceCollections;
use Illuminate\Http\Response;

/**
 * A collection by voice (/songs/alto-parts and the rest, App\Support\Pages\VoiceCollections): every open song's part in
 * that voice, easiest first, each a row to its part page with its range on one scale, and one song to try beside the
 * heading with that part lit. Too few parts, or the song pages shut: a real 404 that points to /songs. No session;
 * cached five minutes like the song pages.
 */
final class VoiceCollectionPageController extends Controller
{
    /** The song beside the heading, its part lit: the best-known of the searched ones ("hallelujah chorus alto part"). */
    public const TRY = 'hallelujah-chorus';

    public function __invoke(string $voice, VoiceCollections $collections): Response
    {
        $parts = $collections->parts($voice);

        if ($parts === []) {
            return PageGone::response('/songs');
        }

        // One scale for every bar on the page, from the lowest note to the highest, so the bars compare.
        $low = min(array_column($parts, 'low'));
        $high = max(array_column($parts, 'high'));
        $at = static fn (int $midi): float => round(($midi - $low) / max(1, $high - $low) * 100, 2);
        $rows = array_map(static fn (array $part): array => [
            ...$part,
            'href' => $part['url'].'?ref='.VoiceCollections::REF,
            'left' => $at($part['low']),
            'width' => max(2.0, $at($part['high']) - $at($part['low'])),
        ], $parts);

        $key = VoiceCollections::VOICES[$voice];
        $template = Template::query()->official()->with('currentVersion')->where('slug', self::TRY)->first();

        return response()->view(VoiceCollections::VIEW, [
            'slug' => $voice,
            'key' => $key,
            'rows' => $rows,
            'scale' => ['low' => SongPage::note($low), 'high' => SongPage::note($high)],
            'canonical' => Hosts::publicUrl().VoiceCollections::path($voice),
            'try' => $template === null ? null : Landing::line($template, null, $key),
        ], 200, SongPagesController::edgeHeaders());
    }
}
