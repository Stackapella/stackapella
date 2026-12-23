<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Support\Http\AppRoutes;
use App\Support\Http\Hosts;
use App\Support\Pages\FlyPage;
use App\Support\Pages\PageGone;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Each page on its own host (docs/app-subdomain-plan.md): a public page asked for on the app's
 * host goes to the public site, and an app page asked for on the public site goes to the app,
 * keeping the path and query (301 for GET and HEAD, 308 otherwise, so a POST stays a POST).
 * Health, the webhooks and the error tunnel answer on either. Until the beta's old installs have
 * moved, the API answers on the public site too, and an app page there shows the moving page
 * (the frontend's `public.moving`), which brings the device's songs along.
 */
final class HostRouting
{
    /** App pages that are never an old install's: these always just redirect. */
    private const REDIRECTED = ['admin', 'admin/*', 'auth/*', 'signin', 'verify', 'reset', 'email/*', 'notice', 'notices', 'beta/*', 'record/*', 'early/*', 'invite/*', 'preview/*', 'join/*', 'choir/*', 'teacher/*', 'class', 'class/*', 'plus/return', 'connect/*', 'warmup'];

    public function handle(Request $request, Closure $next): Response
    {
        if (! Hosts::split() || $request->is(...Hosts::SHARED_PATHS)) {
            return $next($request);
        }

        // The public site's old host (beta.stackapella.com after launch): its public pages (and the
        // landing) move to the public site; the API and the moving page stay for old installs.
        if (Hosts::onOldPublicHost($request)) {
            if ($request->is('api', 'api/*')) {
                return $next($request);
            }

            $appPage = ! ($request->path() === '/' && ! $request->query->has('app')) && ! Hosts::isPublicPath($request);

            if ($appPage && $request->isMethod('GET') && ! $request->is(...self::REDIRECTED) && ! $request->expectsJson() && is_file(resource_path('views/public/moving.blade.php'))) {
                return response()->view('public.moving', ['appUrl' => Hosts::appUrl().$request->getRequestUri()], 200, ['Cache-Control' => 'no-store', 'X-Robots-Tag' => 'noindex']);
            }

            return $this->away($appPage ? Hosts::appUrl() : Hosts::publicUrl(), $request);
        }

        if (Hosts::onPublicHost($request)) {
            // An old install opens `/?app` (its start_url): that's the app, not the landing.
            if (($request->path() === '/' && ! $request->query->has('app')) || Hosts::isPublicPath($request) || $request->is('api', 'api/*')) {
                return $next($request);
            }

            // Fly the Song's own name typed on the site: its page, while the game is open to everyone (302: the switch may go
            // off again). One that asks for a song or a flight goes to the game itself, below.
            if ($request->isMethod('GET') && $request->path() === 'fly-the-song' && ! $request->hasAny(['song', 'with', 'flown']) && FlyPage::live()) {
                return redirect()->away(Hosts::publicUrl().FlyPage::PATH.(($query = $request->getQueryString()) !== null ? '?'.$query : ''), 302, ['Cache-Control' => 'no-store']);
            }

            // An address that is neither a page of the site nor one of the app's: a real 404, never a
            // 200 that search engines would keep (the moving page, or the app's shell).
            // A file's address is left as it was: in production nginx answers the app's files first.
            if (($request->isMethod('GET') || $request->isMethod('HEAD')) && ! AppRoutes::is($request) && preg_match('#\.[A-Za-z0-9]{1,8}$#', $request->path()) !== 1) {
                return PageGone::response();
            }

            if ($request->isMethod('GET') && ! $request->is(...self::REDIRECTED) && ! $request->expectsJson() && is_file(resource_path('views/public/moving.blade.php'))) {
                return response()->view('public.moving', ['appUrl' => Hosts::appUrl().$request->getRequestUri()], 200, ['Cache-Control' => 'no-store', 'X-Robots-Tag' => 'noindex']);
            }

            return $this->away(Hosts::appUrl(), $request);
        }

        if (Hosts::onAppHost($request) && Hosts::isPublicPath($request)) {
            return $this->away(Hosts::publicUrl(), $request);
        }

        return $next($request);
    }

    private function away(string $base, Request $request): Response
    {
        return redirect()->away($base.$request->getRequestUri(), $request->isMethod('GET') || $request->isMethod('HEAD') ? 301 : 308);
    }
}
