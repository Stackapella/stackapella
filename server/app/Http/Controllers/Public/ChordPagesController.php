<?php

declare(strict_types=1);

namespace App\Http\Controllers\Public;

use App\Http\Controllers\Controller;
use App\Models\Template;
use App\Support\Pages\ChordPages;
use App\Support\Pages\PageGone;
use App\Support\Rights\RightsHere;
use App\Support\Sharing\SongCards;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/**
 * A song's chord page, /songs/<song>/chords (App\Support\Pages\ChordPages): not found while chord_pages is off, and for a
 * song with no part pages or no chords. No session; cached like the part pages. Where the song's copyright still runs
 * (docs/geo-rights-plan.md) there's no page, or where only its words are protected, the page keeps its chords but not the words.
 */
final class ChordPagesController extends Controller
{
    public function show(Request $request, string $slug, ChordPages $pages, SongCards $cards, RightsHere $rights): Response
    {
        $template = Template::query()->listed()->with('currentVersion')->where('slug', $slug)->first();
        $page = $template !== null ? $pages->page($template) : null;

        // Where its music is withheld here (docs/geo-rights-plan.md), no chords either; where only its words are, no words.
        $country = RightsHere::country($request);
        if ($template === null || $page === null || $rights->withheld($template, $country, ChordPages::MUSIC) !== null) {
            return PageGone::response('/songs/'.$slug);
        }

        $page['withheld'] = $rights->wordsWithheld($template, $country);

        return response()->view(ChordPages::VIEW, ['chordPage' => $page, 'image' => $cards->url($template, 'learn')], 200, SongPagesController::headersFor($template));
    }
}
