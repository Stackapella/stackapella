{{-- A flight of Fly the Song at /h/<id> (docs/fly-replay-plan.md, step 2; contract/api.md, `flight`): a painting and one button; then the
     singer's voice, their plane flown to it as they flew it, and a firework for each ring (js/public/flight-page.js). The page's own look is the
     game's paper cards and lettering over the sky, set here (js/flight-paper.js has the same); where they stand, upright and on a phone on its
     side, is css/flight.css. It plays without the script too, by the browser's own player.
     Unlisted: never indexed. --}}
@extends('public.layout', ['title' => $meta['title']])

@section('head')
    @include('public._harmony-head')
    {{-- The app's own import map, for the pinned three.js: before any module. Allowed on this page alone (SecurityHeaders::FLIGHT_PAGE). --}}
    {!! $importMap !!}
    <link rel="stylesheet" href="{{ \App\Support\Http\StaticVersions::url((string) config('app.web_path'), '/css/flight.css') }}">
    {{-- The game's lettering, for this page alone (css/input.css has the faces): asked for early, and the app's own face stands in until it comes. --}}
    <link rel="preload" as="font" type="font/woff2" href="/fonts/alegreya-latin-800.woff2" crossorigin>
    <link rel="preload" as="font" type="font/woff2" href="/fonts/alegreya-sans-latin-700.woff2" crossorigin>
@endsection

@php
    // The one switch: its buttons as the game's own painted rings (2026-12-24, css/flight.css); `false`, and they're the plain ones they were.
    $ringed = true;
    $flight = $harmony['flight'];
    $stars = substr_count($flight['rings'].($flight['forks'] ?? ''), 'c');
    $face = "font-family: 'Figtree', 'Figtree Fallback', ui-sans-serif, system-ui, sans-serif; letter-spacing: 0; text-transform: none; text-shadow: none;";
    $paper = ' background: #f8f1e2; color: #3b2c2a; box-shadow: 0 4px 9px rgba(50, 30, 40, 0.22);';
    $card = $face.$paper." border: 1px solid transparent; border-radius: 15px; border-image: url('/icons/fly/paper-edge.svg') 20 / 20px / 5px round;";
    $heading = "margin: 0; font: 800 var(--fs-title)/1.1 'Alegreya', 'Figtree', 'Figtree Fallback', ui-sans-serif, system-ui, sans-serif; letter-spacing: 0; text-transform: none; text-shadow: none; text-wrap: balance; overflow-wrap: anywhere; color: #3b2c2a;";
    $second = "margin: 0; font: 700 1.1875rem/1.25 'Alegreya Sans', 'Figtree', 'Figtree Fallback', ui-sans-serif, system-ui, sans-serif; letter-spacing: 0;";
    $pill = $face.' display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; min-height: var(--fs-button); padding: 0 16px; border-radius: 999px; font-size: 16px; font-weight: 700; text-decoration: none; cursor: pointer;';
    $primary = $pill.' border: none; background: #3b2c2a; color: #f7f0e1;';
    $secondary = $pill.' border: 1.5px solid rgba(59, 44, 42, 0.45); background: transparent; color: #3b2c2a;';
    $disc = 'display: grid; place-items: center; width: 44px; height: 44px; border: none; border-radius: 50%; background: rgba(20, 16, 30, 0.42); color: #fffaf0; cursor: pointer;';
    // "Learn this song" until the game is open to everyone: then a friend may sing harmony with them (while they have Plus), or fly it.
    $on = $links['learn'] ?? $links['app'];
    $sing = $sharer !== null ? __('sharing.page.flight.sing', ['name' => $sharer]) : __('sharing.page.flight.sing_this');
@endphp

@section('content')
    <x-site.header :app-url="$links['app']" />
    <main>
        <section aria-labelledby="title" class="fs-page" data-flight="ready">
            @if ($painting !== null)
                <picture>
                    <source media="(orientation: portrait)" srcset="{{ $painting['tall'] }}">
                    <img src="{{ $painting['wide'] }}" alt="" style="position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover;">
                </picture>
            @endif
            <canvas role="img" aria-label="{{ __('sharing.page.flight.sky') }}" style="position: absolute; inset: 0; display: block; width: 100%; height: 100%; opacity: 0; transition: opacity 0.7s ease;" data-sky></canvas>

            {{-- Held: a big play sign in the middle, as in any video. The whole picture is its button (js/public/flight-page.js); the small one is for keys and screen readers. --}}
            @if ($ringed)
                <div class="fs-held" aria-hidden="true" style="display: none;" data-held data-shown="grid">@include('public._flight-icon', ['icon' => 'play'])</div>
            @else
                <div aria-hidden="true" style="{{ $disc }} display: none; position: absolute; top: 50%; left: 50%; width: 88px; height: 88px; margin: -44px 0 0 -44px; pointer-events: none;" data-held data-shown="grid"><svg width="44" height="44" viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg></div>
            @endif
            {{-- While it plays: start over and pause, and nothing else over the picture. --}}
            <div class="fs-controls" style="display: none;" data-controls data-shown="flex">
                <button type="button" style="{{ $disc }}" aria-label="{{ __('sharing.page.flight.over') }}" data-again><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v4.5h4.5"/></svg></button>
                <button type="button" style="{{ $disc }}" aria-label="{{ __('sharing.page.pause') }}" data-toggle data-says-play="{{ __('sharing.page.play') }}" data-says-pause="{{ __('sharing.page.pause') }}">
                    <svg style="display: none;" data-icon-play data-shown="block" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>
                    <svg data-icon-pause data-shown="block" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor"/></svg>
                </button>
            </div>
            {{-- The words as they're sung, on the game's card (js/flight-words.js). --}}
            <div style="position: absolute; left: 0; right: 0; bottom: max(clamp(8px, 10vh - 31px, 20px), env(safe-area-inset-bottom)); padding: 0 12px; pointer-events: none;"><div data-words></div></div>

            {{-- As the game's own start: the title in the sky, Play at the foot, and the plane on its grass between them. --}}
            <div class="fs-cover" style="display: flex;" data-cover data-shown="flex">
                <div class="fs-name" style="{{ $card }} text-align: center;">
                    <p style="{{ $second }} color: #b4472e;">{{ __('sharing.page.flight.eyebrow') }}</p>
                    <h1 id="title" style="{{ $heading }} margin-top: 4px;" translate="no">{{ $harmony['title'] }}</h1>
                    <p style="{{ $second }} margin-top: 4px;"><span translate="no">@if ($harmony['plusBadge']){{ $harmony['creditParts'][0] }} <span style="padding: 1px 9px; border-radius: 12px; background: #5b3cc4; color: #fffbf3; font-size: 13px; font-weight: 700; white-space: nowrap;" data-plus-badge><span aria-hidden="true">{{ __('sharing.page.plus_badge') }}</span><span class="sr-only">({{ __('sharing.page.has_plus') }})</span></span>{{ $harmony['creditParts'][1] }}@else{{ $harmony['creditLine'] }}@endif</span>@if ($harmony['song'])<br><span>{{ $harmony['part'] ? __('sharing.just_part', ['part' => $harmony['part'], 'song' => $harmony['song']['title']]) : __('sharing.song_line', ['song' => $harmony['song']['title']]) }}</span>@endif</p>
                    <p style="margin: 4px 0 0; font-size: 14px;">{{ __('sharing.page.flight.how') }}</p>
                </div>
                @if ($ringed)
                    <button type="button" class="fs-watch" style="display: none;" data-play data-shown="grid">@include('public._flight-icon', ['icon' => 'play'])<span class="fs-slip" style="{{ $card }}">{{ __('sharing.page.flight.play') }}</span></button>
                    @if ($links['sing'])
                        <a href="{{ $links['sing'] }}" class="fs-tag" data-sing><span>{{ $sing }}</span></a>
                    @elseif ($links['fly'])
                        <a href="{{ $links['fly'] }}" class="fs-tag" data-fly><span>{{ __('sharing.page.flight.fly') }}</span></a>
                    @endif
                @else
                    <div class="fs-ways">
                        <button type="button" style="{{ $primary }} display: none;" data-play data-shown="flex"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>{{ __('sharing.page.flight.play') }}</button>
                        @if ($links['sing'])
                            <a href="{{ $links['sing'] }}" style="{{ $secondary }} border: none;{{ $paper }}" data-sing>{{ $sing }}</a>
                        @elseif ($links['fly'])
                            <a href="{{ $links['fly'] }}" style="{{ $secondary }} border: none;{{ $paper }}" data-fly>{{ __('sharing.page.flight.fly') }}</a>
                        @endif
                    </div>
                @endif
            </div>
            <div class="fs-end" style="display: none;" data-end data-shown="flex">
                <div style="{{ $card }} text-align: center;">
                    <p style="{{ $heading }}" translate="no">{{ $harmony['title'] }}</p>
                    <p style="{{ $second }} margin-top: 6px; color: #b4472e;" data-stars data-says="{{ __('sharing.page.flight.stars', ['stars' => '#', 'rings' => strlen($flight['rings'])]) }}">{{ __('sharing.page.flight.stars', ['stars' => $stars, 'rings' => strlen($flight['rings'])]) }}</p>
                    @if ($ringed)
                        <div class="fs-rings">
                            @if ($links['sing'])
                                <a href="{{ $links['sing'] }}" class="fs-first" data-sing>@include('public._flight-icon', ['icon' => 'pair'])<span>{{ $sing }}</span></a>
                            @elseif ($links['fly'])
                                <a href="{{ $links['fly'] }}" class="fs-first" data-fly>@include('public._flight-icon', ['icon' => 'plane'])<span>{{ __('sharing.page.flight.fly') }}</span></a>
                            @else
                                <a href="{{ $on }}" class="fs-first" data-learn>@include('public._flight-icon', ['icon' => 'plane'])<span>{{ __($links['learn'] ? 'sharing.page.flight.learn' : 'sharing.page.make') }}</span></a>
                            @endif
                            <div class="fs-others">
                                <button type="button" data-again>@include('public._flight-icon', ['icon' => 'again'])<span>{{ __('sharing.page.flight.again') }}</span></button>
                                @if ($links['sing'] && $links['fly'])
                                    <a href="{{ $links['fly'] }}" data-fly>@include('public._flight-icon', ['icon' => 'plane'])<span>{{ __('sharing.page.flight.fly') }}</span></a>
                                @endif
                            </div>
                        </div>
                    @else
                        <div class="fs-on">
                            @if ($links['sing'])
                                <a href="{{ $links['sing'] }}" style="{{ $primary }}" data-sing>{{ $sing }}</a>
                                @if ($links['fly'])
                                    <a href="{{ $links['fly'] }}" style="{{ $secondary }}" data-fly>{{ __('sharing.page.flight.fly') }}</a>
                                @endif
                            @elseif ($links['fly'])
                                <a href="{{ $links['fly'] }}" style="{{ $primary }}" data-fly>{{ __('sharing.page.flight.fly') }}</a>
                            @else
                                <a href="{{ $on }}" style="{{ $primary }}" data-learn>{{ __($links['learn'] ? 'sharing.page.flight.learn' : 'sharing.page.make') }}</a>
                            @endif
                            <button type="button" style="{{ $secondary }}" data-again>{{ __('sharing.page.flight.again') }}</button>
                        </div>
                    @endif
                </div>
            </div>
            <p role="status" style="{{ $card }} display: none; position: absolute; top: 45%; left: 50%; transform: translateX(-50%); {{ $second }} padding: 12px 20px; text-align: center;" data-note data-shown="block" data-failed="{{ __('sharing.page.flight.failed') }}" data-painting="{{ __('sharing.page.flight.painting') }}"></p>

            {{-- Without the script, the browser's own player. --}}
            <audio controls preload="metadata" style="position: absolute; bottom: 20px; left: 16px; right: 16px; width: calc(100% - 32px);" data-audio data-shown="block">
                <source src="{{ $harmony['audioUrl'] }}" type="{{ $harmony['audioType'] }}">
                <a href="{{ $harmony['audioUrl'] }}">{{ __('sharing.page.listen') }}</a>
            </audio>
            <script type="application/json" data-flown>@json($flight)</script>
        </section>

        <section class="s-wrap s-share-credits" aria-label="{{ __('pages.song.credits') }}">
            @if ($harmony['song'] && $harmony['song']['credits'])
                <p>{{ $harmony['song']['credits'] }}</p>
            @endif
            @include('public._harmony-voices')
            <button type="button" class="hidden btn-ghost s-report" data-report-open>{{ __('sharing.page.report') }}</button>
        </section>
        @include('public._harmony-report')
    </main>
    <x-site.footer />
@endsection

@section('scripts')
    <script type="module" src="/js/public/flight-page.js"></script>
    <script type="module" src="/js/public/harmony.js"></script>
@endsection
