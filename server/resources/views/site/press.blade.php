{{-- The press kit (/press), in Hillel's 2026-12 redesign: who to write to first, Stackapella in a sentence and a
     paragraph (each with Copy), the facts at a glance, the logo on light and dark with its files, and the screenshots of
     the site (the landing, a song page, the courses page; light, dark and game) and the app (the user guide's, light and
     dark), wide ones first, then those on a phone. --}}
@extends('public.layout')

@section('head')
    @include('pages._head')
@endsection

@section('content')
    <x-site.header :app-url="$links['app']" />
    <main>
        @component('site.r._hero', ['eyebrow' => __('meta.brand'), 'title' => __('site.press.headline'), 'lede' => __('site.press.lead'), 'size' => 'hub'])
            <a href="mailto:{{ config('site.contact_email') }}" class="btn-primary btn-lg s-press-contact">{{ __('site.press_words.contact') }}: {{ config('site.contact_email') }}</a>
        @endcomponent
        {{-- Stackapella in a sentence and a paragraph, each with Copy (js/public/copy-text.js). --}}
        <section class="s-wrap sp-press-copy" aria-label="{{ __('site.press.headline') }}">
            @foreach (['one_liner' => 'press-sentence', 'short' => 'press-paragraph'] as $key => $id)
                <article class="sp-copy-card">
                    <div class="sp-copy-head">
                        <h2 class="sx-label">{{ __('site.press_words.'.$key) }}</h2>
                        <button type="button" class="sp-copy-btn" data-copy="{{ $id }}" data-copied="{{ __('site.press_words.copied') }}" aria-live="polite">{{ __('site.press_words.copy') }}</button>
                    </div>
                    <p id="{{ $id }}">{{ __('site.press.'.$key) }}</p>
                </article>
            @endforeach
        </section>
        {{-- The facts, read from data (SitePagesController::press: the price, the code's address), never typed here. --}}
        <section class="s-wrap sx-sec sr-split" aria-labelledby="facts-h">
            <div><p class="sx-label">{{ __('site.press_words.facts') }}</p><h2 id="facts-h" class="sp-h2">{{ __('site.press_words.glance') }}</h2></div>
            @include('site.r._facts', ['facts' => $facts])
        </section>
        {{-- The logo on light and on dark, then its files. --}}
        <section class="s-wrap sx-sec sr-split" aria-labelledby="logo-h">
            <div><p class="sx-label">{{ __('site.press_words.logo') }}</p><h2 id="logo-h" class="sp-h2">{{ __('site.press_words.files') }}</h2></div>
            <div class="sp-press-logo">
                <div class="sp-press-tiles" aria-hidden="true">
                    <span class="sp-press-tile sp-press-tile-light">{{ \App\Support\Site\Icons::mark(40) }}<b>{{ __('meta.brand') }}</b></span>
                    <span class="sp-press-tile sp-press-tile-dark">{{ \App\Support\Site\Icons::mark(40) }}<b>{{ __('meta.brand') }}</b></span>
                </div>
                @include('site.r._link-grid', ['links' => $files])
            </div>
        </section>
        {{-- Real screenshots (the site's own pages, then the user guide's), wide ones first, then those shot on a phone;
             each downloads in light, dark and, for the site, game mode. --}}
        @if ($shots !== [])
            <section class="s-wrap sx-sec" aria-labelledby="shots-h">
                <div class="sp-split-head">
                    <div><p class="sx-label">{{ __('site.press_words.screenshots') }}</p><h2 id="shots-h" class="sp-h2">{{ __('site.press_words.screenshots') }}</h2></div>
                    <p class="sp-lede">{{ __('site.press_words.screenshots_lead') }}</p>
                </div>
                @foreach ($shotGroups as $group => $these)
                    @if ($these !== [])
                        @if ($group === 'phone')<p class="sp-press-phone">{{ __('site.press_words.on_phone') }}</p>@endif
                        <ul @class(['sp-press-shots', 'sp-press-wide' => $group === 'wide'])>
                            @foreach ($these as $shot)
                                <li>
                                    <figure>
                                        <img src="{{ $shot['files']['light']['png'] }}" alt="{{ $shot['caption'] }}" width="{{ $shot['files']['light']['width'] }}" height="{{ $shot['files']['light']['height'] }}" loading="lazy" decoding="async">
                                        <figcaption>{{ $shot['caption'] }}</figcaption>
                                    </figure>
                                    @include('site.r._chips', ['label' => $shot['caption'], 'chips' => $shot['downloads']])
                                </li>
                            @endforeach
                        </ul>
                    @endif
                @endforeach
            </section>
        @endif
        <script type="module" src="/js/public/copy-text.js"></script>
    </main>
    <x-site.footer />
@endsection
