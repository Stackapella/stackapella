<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Http\Controllers\WebAppController;
use App\Support\Http\Hosts;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * One address, two pages: /fly-the-song is Fly the Song's page on the public site's host and the game itself everywhere else
 * (the app's host, and an install where one host serves both). The hosts are read from the config as a request comes, so this
 * can't be the route's own domain. First on its route, so the app's answer meets none of the site's middleware.
 */
final class FlySongSite
{
    public function handle(Request $request, Closure $next): Response
    {
        if (Hosts::onPublicHost($request)) {
            return $next($request);
        }

        abort_unless($request->is('fly-the-song'), 404);

        return app(WebAppController::class)($request);
    }
}
