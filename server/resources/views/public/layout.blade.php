{{-- The public pages' frame (the frontend's; contract/api.md "Public pages"): no session, no
     cookies, the app's styles and fonts, scripts only from 'self' (never inline). A page sets
     `title`, its <head> extras in @section('head'), its body in @section('content'), and its
     script in @section('scripts'). --}}
<!DOCTYPE html>
{{-- A page on the app's arcade screen (data-gs: the same layer and tokens as the app's game mode; it shows only in
     the game skin): the landing, How it works, Pricing and Help (Hillel, 2026-10-31), the songs (/songs, each song's
     page, its parts, the carols) and the comparisons (game's arcade pass, 2026-11-10), About, the "for" pages, the
     guides and What's new (the next pass, 2026-11-10), and any page that opts in with @section('arcade'). A calm page
     among them (a help article, a guide) keeps its reading type under the arcade header. The legal pages stay off it
     (docs/decisions.md). A page in another language (/es/guides/...) is matched by its English path, so it takes the
     same screen (it didn't: game mode's Spanish pages had the arcade header but not its screen). --}}
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}" dir="{{ __('meta.dir') }}" @hasSection('sky') data-sky="@yield('sky')" @endif @if (\Illuminate\Support\Str::is(['/', 'how-it-works', 'pricing', 'help', 'help/*', 'features', 'features/*', 'courses', 'courses/*', 'songs', 'songs/*', 'compare', 'compare/*', 'about', 'for/*', 'guides', 'guides/*', 'whats-new'], ltrim(\App\Support\Languages\SiteLanguages::englishPath(request()->getPathInfo(), app()->getLocale()), '/') ?: '/') || $__env->hasSection('arcade')) data-gs @endif @if ($__env->hasSection('calm') && ! request()->is('help')) data-calm @endif class="pp">
<head>
    <meta charset="utf-8">
    {{-- Every public page's Open Graph locale (the Spanish parity pass, 2026-11-13: only the landing, courses and tools had
         one); the other languages' are added beside its hreflang links (SiteLanguage). --}}
    <meta property="og:locale" content="{{ \App\Support\Languages\SiteLanguages::ogLocale(app()->getLocale()) }}">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    {{-- Kept out of search until the launch (SITE_INDEXING); a page can say so for itself (@section('robots')). --}}
    @hasSection('robots')
        @yield('robots')
    @elseif (! config('ops.indexing'))
        <meta name="robots" content="noindex">
    @endif
    <title>{{ $title }}</title>
    <link rel="icon" href="/icons/favicon.svg" type="image/svg+xml">
    {{-- Figtree for reading, from our own address (css/input.css). Its Latin half comes with the page (GamePreload, below); the
         others load as a page uses them. --}}
    <meta name="theme-color" content="#17120f">
    {{-- The theme the person chose anywhere (mode, colour and accent), before the page paints: shared
         with the app's host by a cookie on this domain (hosts.pass_domain; host-only without it). --}}
    @if (config('hosts.pass_domain'))
        <meta name="theme-cookie-domain" content="{{ config('hosts.pass_domain') }}">
    @endif
    {{-- Each file asked for with its content's hash (?v=): nginx keeps this build's exact address a year, in the browser
         and at the edge, as its bytes can't change under it; a new deploy's file has a new address
         (App\Support\Http\StaticVersions, which also writes nginx's map). --}}
    @php($web = (string) config('app.web_path'))
    {{-- The page's family's sheet (docs/css-split-plan.md, step 4): site.css less the rules no page of its family can use (the
         landing, the songs, the tools, the reference pages, the courses, the rest), in its own order, /site-css/<family>.css;
         the whole site.css when the page shows a class its family's manifest lacks (App\Support\Site\SiteCss). Read from what
         the page renders, as the course sheet is. --}}
    @php($siteCss = \App\Support\Site\SiteCss::url($web, '/'.ltrim(request()->path(), '/'), $__env->yieldContent('content').$__env->yieldContent('head')))
    <meta name="css-family" content="{{ \App\Support\Site\SiteCss::family('/'.ltrim(request()->path(), '/')) }}">
    {{-- What the first screen draws with starts downloading here (App\Support\Site\GamePreload; inline, allowed by its CSP hash). --}}
    {{ \App\Support\Site\GamePreload::tag() }}
    <script src="{{ \App\Support\Http\StaticVersions::url($web, '/js/theme-boot.js') }}"></script>
    {{-- A tap before the page's modules are up is kept for them. --}}
    <script src="{{ \App\Support\Http\StaticVersions::url($web, \App\Support\Http\StaticVersions::EARLY_PRESS) }}"></script>
    <link rel="stylesheet" href="{{ $siteCss }}">
    {{-- The course pages' own rules (.cp-*), only where the page shows one (a course page, or a course demo on a "for",
         guide or feature page) and only the courses it shows: /course-css/<prefixes>.css, courses.css less the other
         courses' rules, in its order (App\Support\Site\CourseCss, docs/css-split-plan.md); the whole css/courses.css if
         that ever fails. Read from what the page renders, so no view has to ask. --}}
    @php($courseCss = \App\Support\Site\CourseCss::url($web, $__env->yieldContent('content').$__env->yieldContent('head')))
    @if ($courseCss !== null)
        <link rel="stylesheet" href="{{ $courseCss }}">
    @endif
    {{-- The painted look (Hillel's drawings, 2026-12-24): the pieces every public page shares, over the site's own sheet. A page with a
         layout of its own names the sheet that has both, as in section('paper', 'paper-songs') (HomeCss::SHEETS): still one request. --}}
    <link rel="stylesheet" href="{{ \App\Support\Site\HomeCss::url($web, trim($__env->yieldContent('paper', 'paper'))) }}">
    @yield('head')
</head>
{{-- The arcade look on every public page; a page where people read or decide (help, legal, a guide)
     says @section('calm') and keeps the colours without the HUD type, glow or scanlines. --}}
{{-- Help's index is where people pick a topic, so it takes the arcade look; its articles, where people read, stay calm. --}}
{{-- A course page names its course on the body (data-course), so its own look reaches the shared parts below its <main>: the
     lesson list and the footer (Hillel's course redesigns, 2026-11-18). --}}
<body @class(['min-h-dvh bg-ink font-sans text-cream antialiased s-arcade', 's-calm' => $__env->hasSection('calm') && ! request()->is('help')]) @hasSection('course') data-course="@yield('course')" @endif>
    {{-- Someone who came by an organization's outreach link (a known o- tag; Landing::links): one quiet
         line to the partner offer, above everything else. Nobody else sees it. --}}
    @if (is_string($links['partner'] ?? null) && ! request()->is('for/organizations'))
        <p class="s-partnerbar"><span>{{ __('pages.site.partner_line') }}</span> <a href="{{ $links['partner'] }}" class="s-lk">{{ __('pages.site.partner_link') }}</a></p>
    @endif
    @yield('content')
    {{-- The play controls' words while they load (js/public/play-state.js), once for the page. --}}
    <template id="s-play-words" data-loading="{{ __('pages.site.play_loading') }}" data-slow="{{ __('pages.site.play_slow') }}" data-failed="{{ __('pages.site.play_failed') }}"></template>
    @yield('scripts')
</body>
</html>
