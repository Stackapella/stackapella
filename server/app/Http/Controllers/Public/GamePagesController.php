<?php

declare(strict_types=1);

namespace App\Http\Controllers\Public;

use App\Http\Controllers\Controller;
use App\Support\Http\Hosts;
use App\Support\Pages\FlyPage;
use App\Support\Pages\Landing;
use App\Support\Sharing\LinkCards;
use App\Support\Site\SitePages;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/**
 * The games' public pages (docs/fly-the-song-launch-page-plan.md): Fly the Song's, not found until the game is open to
 * everyone. Its first address goes on to it before this is asked (HostRouting). No list of games until there's a second one. No session; cached like the other public pages.
 */
final class GamePagesController extends Controller
{
    public function flyTheSong(Request $request, FlyPage $fly): Response
    {
        if (! FlyPage::live()) {
            return response()->view('public.page-gone', ['links' => ['app' => '/']], 404, [...SongPagesController::headers(), 'X-Robots-Tag' => 'noindex']);
        }

        $title = SitePages::title((string) __('games.fly.title'));

        return response()->view('site.fly-the-song', [
            'title' => $title,
            'meta' => ['title' => $title, 'description' => (string) __('games.fly.description'), 'url' => Hosts::publicUrl().FlyPage::path(), 'image' => LinkCards::ready('fly/fly-the-song') ?? LinkCards::fallback()],
            // Tagged even for a visitor with no ?ref= (one from search), so Start lesson 1 is counted.
            'links' => Landing::links(Landing::ref($request->query('ref')) ?? FlyPage::REF),
            ...$fly->view(),
        ], 200, SongPagesController::headers());
    }
}
