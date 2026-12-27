<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Support\Languages\Languages;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\App;
use Symfony\Component\HttpFoundation\Response;

/**
 * A page with one address for everybody, sent from one person to another (/h/<id>): in the language its visitor picked in
 * the site's menu, else the best of their browser's among those open to everyone, else English, as the game it leads to is.
 * It isn't under /<lang>/ (SiteLanguage), since a link goes to friends in any language. It reads differently by visitor, so
 * no shared cache may keep it. A link preview's crawler names no language and gets English.
 */
final class VisitorLanguage
{
    public function __construct(private readonly Languages $languages) {}

    public function handle(Request $request, Closure $next): Response
    {
        $before = App::getLocale();
        App::setLocale(RequestLanguage::visitors($request, $this->languages));

        try {
            $response = $next($request);
            $response->setVary(['Accept-Language', 'Cookie'], false);

            return $response;
        } finally {
            App::setLocale($before);
        }
    }
}
