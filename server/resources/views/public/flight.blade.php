{{-- A flight of Fly the Song at /h/<id> (docs/fly-replay-plan.md, step 2; contract/api.md, `flight`): a painting and one button; then the
     singer's voice, their plane flown to it as they flew it, and a firework for each ring (js/public/flight-page.js). The page's own look is the
     game's paper cards over the sky, set here (js/views/kite.js has the same). It plays without the script too, by the browser's own player.
     Unlisted: never indexed. --}}
@extends('public.layout', ['title' => $meta['title']])

@section('head')
    @include('public._harmony-head')
    {{-- The app's own import map, for the pinned three.js: before any module. Allowed on this page alone (SecurityHeaders::FLIGHT_PAGE). --}}
    {!! $importMap !!}
@endsection

@php
    $flight = $harmony['flight'];
    $stars = substr_count($flight['rings'].($flight['forks'] ?? ''), 'c');
    $face = "font-family: 'Figtree', 'Figtree Fallback', ui-sans-serif, system-ui, sans-serif; letter-spacing: 0; text-transform: none; text-shadow: none;";
    $card = $face.' background: rgba(247, 240, 225, 0.95); color: #3b2c2a; border-radius: 18px; box-shadow: 0 8px 30px rgba(60, 40, 50, 0.28);';
    $pill = $face.' display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; min-height: 48px; padding: 0 16px; border-radius: 999px; font-size: 16px; font-weight: 700; text-decoration: none; cursor: pointer;';
    $primary = $pill.' border: none; background: #3b2c2a; color: #f7f0e1;';
    $secondary = $pill.' border: 1.5px solid rgba(59, 44, 42, 0.45); background: transparent; color: #3b2c2a;';
    $disc = 'display: grid; place-items: center; width: 44px; height: 44px; border: none; border-radius: 50%; background: rgba(20, 16, 30, 0.42); color: #fffaf0; cursor: pointer;';
    $foot = 'position: absolute; left: 0; right: 0; bottom: max(20px, env(safe-area-inset-bottom)); justify-content: center; padding: 0 16px;';
    // "Learn this song" until the game is open to everyone: then a friend may sing harmony with them, or fly it.
    $on = $links['learn'] ?? $links['app'];
    $sing = $sharer !== null ? __('sharing.page.flight.sing', ['name' => $sharer]) : __('sharing.page.flight.sing_this');
@endphp

@section('content')
    <x-site.header :app-url="$links['app']" />
    <main>
        <section aria-labelledby="title" style="position: relative; overflow: hidden; height: calc(100svh - 72px); min-height: 460px; background: linear-gradient(#4b3a6b, #b8627a 55%, #f0b27a 75%, #4c6b52 76%, #2f4a45);" data-flight="ready" data-now-color="#b4472e" data-word-color="#3b2c2a">
            @if ($painting !== null)
                <picture>
                    <source media="(orientation: portrait)" srcset="{{ $painting['tall'] }}">
                    <img src="{{ $painting['wide'] }}" alt="" style="position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover;">
                </picture>
            @endif
            <canvas role="img" aria-label="{{ __('sharing.page.flight.sky') }}" style="position: absolute; inset: 0; display: block; width: 100%; height: 100%; opacity: 0; transition: opacity 0.7s ease;" data-sky></canvas>

            {{-- While it plays: start over and pause, and nothing else over the picture. --}}
            <div style="display: none; position: absolute; top: 16px; right: 16px; gap: 8px;" data-controls data-shown="flex">
                <button type="button" style="{{ $disc }}" aria-label="{{ __('sharing.page.flight.over') }}" data-again><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v4.5h4.5"/></svg></button>
                <button type="button" style="{{ $disc }}" aria-label="{{ __('sharing.page.pause') }}" data-toggle data-says-play="{{ __('sharing.page.play') }}" data-says-pause="{{ __('sharing.page.pause') }}">
                    <svg style="display: none;" data-icon-play data-shown="block" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>
                    <svg data-icon-pause data-shown="block" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor"/></svg>
                </button>
            </div>
            <div style="{{ $foot }} display: none;" data-words data-shown="flex"><p style="{{ $card }} margin: 0; padding: 8px 16px; border-radius: 14px; text-align: center; font-size: 20px; font-weight: 600; line-height: 1.25;" translate="no"></p></div>

            {{-- As the game's own start: the title in the sky, Play at the foot, and the plane on its grass between them. --}}
            <div style="position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: space-between; gap: 12px; padding: 24px 16px max(20px, env(safe-area-inset-bottom));" data-cover data-shown="flex">
                <div style="{{ $card }} max-width: 384px; padding: 14px 24px; text-align: center;">
                    <p style="margin: 0; font-size: 14px; font-weight: 700;">{{ __('sharing.page.flight.eyebrow') }}</p>
                    <h1 id="title" style="{{ $face }} margin: 2px 0 0; color: #3b2c2a; font-size: 26px; font-weight: 700; line-height: 1.2; text-wrap: balance;" translate="no">{{ $harmony['title'] }}</h1>
                    <p style="margin: 4px 0 0; font-size: 16px; font-weight: 600;"><span translate="no">{{ $harmony['creditLine'] }}</span>@if ($harmony['song'])<br><span>{{ $harmony['part'] ? __('sharing.just_part', ['part' => $harmony['part'], 'song' => $harmony['song']['title']]) : __('sharing.song_line', ['song' => $harmony['song']['title']]) }}</span>@endif</p>
                    <p style="margin: 4px 0 0; font-size: 14px;">{{ __('sharing.page.flight.how') }}</p>
                </div>
                <div style="display: grid; gap: 8px; width: 100%; max-width: 384px;">
                    <button type="button" style="{{ $primary }} display: none;" data-play data-shown="flex"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>{{ __('sharing.page.flight.play') }}</button>
                    @if ($links['sing'])
                        <a href="{{ $links['sing'] }}" style="{{ $secondary }} border: none; background: rgba(247, 240, 225, 0.95);" data-sing>{{ $sing }}</a>
                    @endif
                </div>
            </div>
            <div style="{{ $foot }} display: none;" data-end data-shown="flex">
                <div style="{{ $card }} width: 100%; max-width: 384px; padding: 20px; text-align: center;">
                    <p style="margin: 0; font-size: 20px; font-weight: 700; line-height: 1.25;" translate="no">{{ $harmony['title'] }}</p>
                    <p style="margin: 4px 0 0; font-size: 16px; font-weight: 600;" data-stars>{{ __('sharing.page.flight.stars', ['stars' => $stars, 'rings' => strlen($flight['rings'])]) }}</p>
                    <div style="display: grid; gap: 8px; margin-top: 16px;">
                        @if ($links['sing'])
                            <a href="{{ $links['sing'] }}" style="{{ $primary }}" data-sing>{{ $sing }}</a>
                            @if ($links['fly'])
                                <a href="{{ $links['fly'] }}" style="{{ $secondary }}" data-fly>{{ __('sharing.page.flight.fly') }}</a>
                            @endif
                        @else
                            <a href="{{ $on }}" style="{{ $primary }}" data-learn>{{ __($links['learn'] ? 'sharing.page.flight.learn' : 'sharing.page.make') }}</a>
                        @endif
                        <button type="button" style="{{ $secondary }}" data-again>{{ __('sharing.page.flight.again') }}</button>
                    </div>
                </div>
            </div>
            <p role="status" style="{{ $card }} display: none; position: absolute; top: 45%; left: 50%; transform: translateX(-50%); margin: 0; padding: 12px 20px; font-size: 18px; font-weight: 600; text-align: center;" data-note data-shown="block" data-failed="{{ __('sharing.page.flight.failed') }}" data-painting="{{ __('sharing.page.flight.painting') }}"></p>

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
