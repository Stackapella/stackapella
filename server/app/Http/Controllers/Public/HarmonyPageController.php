<?php

declare(strict_types=1);

namespace App\Http\Controllers\Public;

use App\Http\Controllers\Controller;
use App\Http\Middleware\SecurityHeaders;
use App\Models\ChoirGalleryItem;
use App\Models\Harmony;
use App\Support\Flags;
use App\Support\Http\Hosts;
use App\Support\Pages\YourChoirStage;
use App\Support\Sharing\Flight;
use App\Support\Sharing\FlightPainting;
use App\Support\Sharing\HarmonyFacts;
use App\Support\Sharing\SharedPage;
use App\Support\Templates\FlySong;
use App\Support\Usage\Plans;
use App\Support\Web\AppShell;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/**
 * /h/<sqid>: a shared harmony's page (contract/api.md, "Public pages"). No session and no cookies;
 * in its visitor's language (VisitorLanguage), so only their own browser keeps it; never indexed while unlisted. The frontend agent writes the markup
 * (resources/views/public/), this the data.
 */
final class HarmonyPageController extends Controller
{
    private const HEADERS = ['Cache-Control' => 'private, max-age=300', 'X-Robots-Tag' => 'noindex'];

    public function __invoke(Request $request, string $harmony, HarmonyFacts $facts, AppShell $shell, Flags $flags, Plans $plans): Response
    {
        $found = Harmony::query()->with('user', 'templateVersion.template')->where('public_id', $harmony)->first();

        // A choir from the choir gallery (docs/choir-gallery-plan.md, 2): gone, it says it isn't in the gallery any more
        // (the same words whoever removed it); held after a report, it's not available right now.
        $gallery = $found !== null ? ChoirGalleryItem::query()->where('harmony_id', $found->id)->latest('id')->first() : null;
        $back = ['app' => '/', 'gallery' => '/'.YourChoirStage::GALLERY['en']];

        if ($found === null || ! $found->isLive() || $found->media_audio_key === null) {
            if ($gallery !== null) {
                return response()->view('public.harmony-gone', ['reason' => 'gallery_removed', 'links' => $back], 410, self::HEADERS);
            }
            $removed = $found !== null && $found->removed_at !== null;

            return response()->view('public.harmony-gone', ['reason' => $removed ? 'removed' : 'missing', 'links' => ['app' => '/']], $removed ? 410 : 404, self::HEADERS);
        }

        if ($gallery !== null && $gallery->status === ChoirGalleryItem::HELD) {
            return response()->view('public.harmony-gone', ['reason' => 'gallery_held', 'links' => $back], 404, self::HEADERS);
        }

        // A shared song's page, opened (an anonymous count by surface: SharedPage). A browser keeps it five
        // minutes, so one visitor's looks in a row count once.
        SharedPage::opened($request, 'song');
        $id = $found->public_id;
        $ref = 'h-'.$id;
        $page = $facts->page($found);
        $title = $page['title'];
        $song = $page['song'];

        // A flight of Fly the Song flies again on its page; without its sharer's switch, it's a harmony like any other.
        $flies = $page['flight'] !== null;
        $open = $flags->on(Flight::FLAG) && $flags->on(FlySong::FLAG);
        $request->attributes->set(SecurityHeaders::FLIGHT_PAGE, $flies);

        return response()->view($flies ? 'public.flight' : 'public.harmony', [
            'harmony' => $page,
            'meta' => [
                'title' => $title,
                'description' => $facts->description($found),
                'image' => $page['cardUrl'],
                'imageWidth' => 1200,
                'imageHeight' => 630,
                'imageAlt' => $facts->imageAlt($found),
                'url' => $page['pageUrl'],
                'audio' => $page['audioUrl'],
                // ES and other sites play it in place (contract/api.md, "/embed/h/<id>").
                'oembed' => Hosts::public('oembed?'.http_build_query(['url' => $page['pageUrl'], 'format' => 'json'])),
            ],
            'links' => [
                'learn' => $song !== null ? Hosts::app('/?'.http_build_query(['song' => $song['slug'], 'ref' => $ref])) : null,
                'app' => Hosts::app('/?'.http_build_query(['ref' => $ref])),
                // Into the game from a flight, once sharing one and the game itself (fly_song) are both on for everyone, turned on in
                // either order: until then these would lead to a page a friend can't have. To sing along, its singer has Plus too (harmonies.flight). Its
                // song is said only for what the game opens on (web/js/fly-paper.js): what's sung is what was shared.
                ...($flies ? [
                    'sing' => $open && $plans->sharedOpen($found->user) ? Hosts::app('/fly-the-song?'.http_build_query(['with' => $id, 'song' => $song['slug'] ?? null, 'ref' => $ref])) : null,
                    'fly' => $song !== null && $open ? Hosts::app('/fly-the-song?'.http_build_query(['song' => $song['slug'], 'part' => $page['flight']['part'], 'ref' => $ref])) : null,
                ] : []),
                // Report goes to the app's API, across origins when the hosts are apart.
                'api' => Hosts::split() ? Hosts::appUrl() : null,
            ],
            'report' => ['harmonyId' => $id],
            ...($flies ? ['sharer' => $facts->sharerName($found), 'importMap' => $shell->importMap(), 'painting' => FlightPainting::urls($found->templateVersion)] : []),
        ], 200, self::HEADERS);
    }
}
