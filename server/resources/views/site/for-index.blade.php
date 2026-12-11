{{-- Who it's for (/for; Hillel, 2026-11-24: "add a new whos it for page under products which covers all 3 for pages"),
     in Hillel's 2026-12 redesign: the headline and its lead; the three audiences as tabs, one panel at a time (a real
     picture on its tint beside who it suits, how it works, what you get, what it costs and a button in its colour; then
     real songs to play); everyone else as link rows; the questions; and the first lesson in the dark band. Without
     script every panel shows. Words: site.for.index (marketing's), landing.paths. --}}
@extends('public.layout')

@section('head')
    @include('pages._head')
@endsection


@section('content')
    <x-site.header :app-url="$links['app']" />
    <main class="s-aud s-v1">
        {{-- The headline's last phrase in rust, as Hillel's design has it (both parts escaped). --}}
        @component('site.r._hero', ['eyebrow' => __('site.for.index.hero.eyebrow'), 'title' => $headline, 'lede' => __('site.for.index.hero.lead'), 'size' => 'product'])
        @endcomponent

        {{-- The three ways in as tabs, one audience at a time (js/public/tabs.js; without it, each a jump to its own). --}}
        <nav class="s-wrap sp-tabs" data-tabs aria-label="{{ __('site.for.index.hero.eyebrow') }}">
            @foreach ($paths as $path)
                <a href="#{{ $path['card'] }}" class="sp-tab s-v{{ $path['n'] }}"><i class="sp-tab-dot" aria-hidden="true"></i>{{ $path['name'] }}</a>
            @endforeach
        </nav>

        {{-- Each audience: a real picture on its tint beside its words (who it suits, how it works in three steps true to
             the app, what you get, what it costs, a button in its colour), then real songs to play. The cards' words
             through Teams: the directors' cost line says what starting a group takes, as the questions do. --}}
        @foreach ($paths as $path)
            <section class="s-wrap sp-persona s-v{{ $path['n'] }}" id="{{ $path['card'] }}" aria-labelledby="{{ $path['card'] }}-h">
                <div class="sp-persona-panel">
                    <div class="sp-persona-pic" aria-hidden="true">
                        @if ($path['shot'] !== null)
                            <x-site.appshot :id="$path['shot']['id']" :alt="''" />
                        @else
                            {{-- The director's view, as a picture: each part and how far its singers have got. --}}
                            <span class="s-aud-board">
                                @foreach (['soprano' => 'started', 'alto' => 'none', 'tenor' => 'recorded', 'bass' => null] as $part => $status)
                                    <span class="s-aud-part s-v{{ $loop->iteration }}@if ($status === null) s-aud-wait @endif"><i class="s-aud-dot"></i>{{ __('pages.landing.hero.parts.'.$part) }}<small>{{ $status === null ? __('pages.site.choir_demo.nobody') : __('pages.site.choir_demo.status.'.$status) }}</small></span>
                                @endforeach
                            </span>
                        @endif
                    </div>
                    <div class="sp-persona-say">
                        <p class="sx-label"><i class="sp-tab-dot" aria-hidden="true"></i>{{ $path['name'] }}</p>
                        <h2 id="{{ $path['card'] }}-h">{{ __('landing.paths.'.$path['key'].'.who') }}</h2>
                        <p class="sp-persona-who">{{ $path['words']['who'] }}</p>
                        <p class="sx-label sp-persona-how">{{ __('pages.nav.how') }}</p>
                        <ol class="sp-persona-steps">
                            @foreach ($path['steps'] as $step)
                                <li><b aria-hidden="true">{{ $loop->iteration }}</b><span>{{ $step }}</span></li>
                            @endforeach
                        </ol>
                        @include('site.r._checks', ['items' => (array) $path['words']['gets']])
                        <p class="sp-persona-cost">{{ $path['words']['cost'] }}</p>
                        <a href="{{ $path['url'] }}" class="sp-persona-btn">{{ $path['words']['action'] }} <span aria-hidden="true">&rarr;</span></a>
                    </div>
                </div>
                {{-- Real songs to play here, in the site's own player (one plays at a time), each to its page. --}}
                @if (($songs[$path['card']] ?? []) !== [])
                    <div class="sp-persona-songs">
                        <p class="sx-label">{{ __('site.for.index.songs.label') }}</p>
                        <div class="s-hub-players sp-persona-players">
                            @foreach ($songs[$path['card']] as $song)
                                <div>
                                    <x-site.mixer :song="$song" id="for-{{ $path['card'] }}-{{ $loop->iteration }}" />
                                    <a href="/songs/{{ $song['song'] }}" class="s-arrow">{{ $song['title'] }} <x-site.icon name="arrow" size="16" /></a>
                                </div>
                            @endforeach
                            @if ($path['card'] === 'choir-directors')
                                <p class="s-hub-parts">{{ __('site.for.index.songs.directors') }} <a href="/songs" class="s-arrow">{{ __('site.for_directors.nogroup.browse') }} <x-site.icon name="arrow" size="16" /></a></p>
                            @endif
                        </div>
                    </div>
                @endif
            </section>
        @endforeach

        {{-- Everyone else with a page (or a place) of their own: who, then what's there for them, each row a link. A
             collection page only while it's a page (enough open songs); worship teams have their own page otherwise. --}}
        <section class="s-wrap sx-sec" aria-labelledby="also-h">
            <h2 id="also-h" class="sp-h2 sp-also-h">{{ $alsoHeading }}</h2>
            @include('site.r._link-grid', ['columns' => 2, 'links' => $alsoLinks])
        </section>

        {{-- A few questions, short and true to what's live (the home's own answers where they fit). --}}
        @include('site.x._faq', ['faq' => $faq, 'label' => __('pages.landing.faq_title'), 'id' => 'faq-h'])
        <x-site.json-ld :data="[['@context' => 'https://schema.org', '@type' => 'FAQPage', 'mainEntity' => array_map(static fn (array $qa): array => ['@type' => 'Question', 'name' => $qa[0], 'acceptedAnswer' => ['@type' => 'Answer', 'text' => $qa[1]]], $faq)]]" />

        @include('site.x._dark-band', ['form' => 'row', 'id' => 'end-h', 'title' => __('site.for.index.unsure.line'), 'button' => [__('site.for.index.unsure.action'), $links['start']]])
    </main>
    <x-site.footer />
@endsection

@section('scripts')
    <script type="module" src="/js/public/tabs.js"></script>
    @if (collect($songs)->flatten(1)->isNotEmpty())
        <script type="module" src="/js/public/mixer.js"></script>
    @endif
@endsection
