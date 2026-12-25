{{-- A flight of Fly the Song at /h/<id> (docs/fly-replay-plan.md, step 2; contract/api.md, `flight`): a painting and one button; then the
     singer's voice, their plane flown to it as they flew it, and a firework for each ring (js/public/flight-page.js). It looks as the
     game does: its torn sheets, chips and buttons are the game's own (css/input.css, `.fly-*`); where they stand here, upright and on a phone on its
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
    $flight = $harmony['flight'];
    $stars = substr_count($flight['rings'].($flight['forks'] ?? ''), 'c');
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

            {{-- Held: the picture darkens under one big play sign, as in any video. The whole picture is its button (js/public/flight-page.js); the small one is for keys and screen readers. --}}
            <div class="fly-behind is-deep fs-held" aria-hidden="true" style="display: none;" data-held data-shown="flex"><span class="fs-big"><svg width="44" height="44" viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg></span></div>
            {{-- While it plays, the game's own bar: whose song and how far, start over and pause, and nothing else over the picture. --}}
            <div class="fly-bar fs-bar" style="display: none;" data-controls data-shown="flex">
                <div class="fly-chip fly-far" aria-hidden="true"><p><span class="fs-far-name" translate="no">{{ $harmony['title'] }}</span></p><div class="fly-done"><div style="width: 100%; transform: scaleX(0); transform-origin: 0 50%; transition: none;" data-far></div></div></div>
                <span class="fly-bar-gap"></span>
                <div class="fly-chip fly-hold">
                    <button type="button" class="fly-round is-soft" aria-label="{{ __('sharing.page.flight.over') }}" data-again><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v4.5h4.5"/></svg></button>
                    <button type="button" class="fly-round" aria-label="{{ __('sharing.page.pause') }}" data-toggle data-says-play="{{ __('sharing.page.play') }}" data-says-pause="{{ __('sharing.page.pause') }}">
                        <svg style="display: none;" data-icon-play data-shown="block" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>
                        <svg data-icon-pause data-shown="block" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor"/></svg>
                    </button>
                </div>
            </div>
            {{-- The words as they're sung, coming in along the staff, and as text for a screen reader (js/flight-words.js). --}}
            <div style="position: absolute; inset: 0; pointer-events: none;" data-words></div>

            {{-- As the game's own start: the title in the sky, Play at the foot, and the plane on its grass between them. --}}
            <div class="fs-cover" style="display: flex;" data-cover data-shown="flex">
                <div class="fly-sheet fs-name">
                    <p class="fly-name">{{ __('sharing.page.flight.eyebrow') }}</p>
                    <h1 id="title" class="fly-title" translate="no">{{ $harmony['title'] }}</h1>
                    <p class="fly-text"><span translate="no">@if ($harmony['plusBadge']){{ $harmony['creditParts'][0] }} <span class="fs-plus" data-plus-badge><span aria-hidden="true">{{ __('sharing.page.plus_badge') }}</span><span class="sr-only">({{ __('sharing.page.has_plus') }})</span></span>{{ $harmony['creditParts'][1] }}@else{{ $harmony['creditLine'] }}@endif</span>@if ($harmony['song'])<br><span>{{ $harmony['part'] && $harmony['song']['title'] === $harmony['title'] ? $harmony['part'] : ($harmony['part'] ? __('sharing.just_part', ['part' => $harmony['part'], 'song' => $harmony['song']['title']]) : __('sharing.song_line', ['song' => $harmony['song']['title']])) }}</span>@endif</p>
                    <p class="fly-small">{{ __('sharing.page.flight.how') }}</p>
                </div>
                {{-- The ring the plane flies through, with the main button's words under it: one button. --}}
                <button type="button" class="fs-watch" style="display: none;" data-play data-shown="grid"><span class="fs-ring" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7.6 4.9v14.2c0 .8.9 1.3 1.6.9l11-7.1c.6-.4.6-1.3 0-1.7l-11-7.1c-.7-.5-1.6 0-1.6.8z" fill="#3a2b28"/></svg></span><span class="fly-btn fs-play">{{ __('sharing.page.flight.play') }}</span></button>
                @if ($links['sing'])
                    <a href="{{ $links['sing'] }}" class="fly-chip fs-way" data-sing>@include('public._flight-icon', ['icon' => 'pair'])<span>{{ $sing }}</span></a>
                @elseif ($links['fly'])
                    <a href="{{ $links['fly'] }}" class="fly-chip fs-way" data-fly>@include('public._flight-icon', ['icon' => 'plane'])<span>{{ __('sharing.page.flight.fly') }}</span></a>
                @endif
            </div>
            <div class="fs-end" style="display: none;" data-end data-shown="flex">
                <div class="fly-sheet">
                    <p class="fly-title" translate="no" data-late>{{ $harmony['title'] }}</p>
                    <p class="fly-text fs-stars" data-told="rings" data-stars data-says="{{ __('sharing.page.flight.stars', ['stars' => '#', 'rings' => strlen($flight['rings'])]) }}">{{ __('sharing.page.flight.stars', ['stars' => $stars, 'rings' => strlen($flight['rings'])]) }}</p>
                    @if ($links['sing'])
                        <a href="{{ $links['sing'] }}" class="fly-btn" data-sing>@include('public._flight-icon', ['icon' => 'pair'])<span>{{ $sing }}</span></a>
                    @elseif ($links['fly'])
                        <a href="{{ $links['fly'] }}" class="fly-btn" data-fly>@include('public._flight-icon', ['icon' => 'plane'])<span>{{ __('sharing.page.flight.fly') }}</span></a>
                    @else
                        <a href="{{ $on }}" class="fly-btn" data-learn>@include('public._flight-icon', ['icon' => 'plane'])<span>{{ __($links['learn'] ? 'sharing.page.flight.learn' : 'sharing.page.make') }}</span></a>
                    @endif
                    <div class="fly-pair">
                        <button type="button" class="fly-btn is-soft" data-again>{{ __('sharing.page.flight.again') }}</button>
                        @if ($links['sing'] && $links['fly'])
                            <a href="{{ $links['fly'] }}" class="fly-btn is-soft" data-fly>{{ __('sharing.page.flight.fly') }}</a>
                        @endif
                    </div>
                </div>
            </div>
            <p role="status" class="fly-sheet fs-note" style="display: none;" data-note data-shown="block" data-failed="{{ __('sharing.page.flight.failed') }}" data-painting="{{ __('sharing.page.flight.painting') }}"></p>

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
