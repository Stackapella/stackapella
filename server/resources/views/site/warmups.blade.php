{{-- The free warm-ups (/warmups, docs/seo-growth-plan.md item 8) in Hillel's 2026-12 design: each warm-up as a numbered
     card, the first one's player to start any of them in place, how to warm up in two columns, About Stackapella, the
     two-column FAQ and the free tools. Words: lang/en/site.php `warmups.index`. --}}
@extends('public.layout')

{{-- The arcade screen in the game skin (<html data-gs>): the warm-ups take the tools' full game look. --}}
@section('arcade')
@endsection

@section('head')
    @include('pages._head')
    <x-site.json-ld :data="$ld" />
@endsection

@php($ix = (array) \Illuminate\Support\Facades\Lang::get('site.tools.index'))

@section('content')
    @include('site.tools._brand-row', ['onTool' => true, 'toolName' => (string) $words['eyebrow'], 'toolSlug' => 'warmups', 'ref' => 'warmups'])
    <main>
        <section class="s-wrap s-thead s-thead-hub" aria-labelledby="page-h">
            <p class="s-eyebrow"><span class="s-dots" aria-hidden="true">@foreach ([1, 2, 3, 4] as $n)<b class="s-v{{ $n }}"></b>@endforeach</span>{{ $words['eyebrow'] }}</p>
            <h1 id="page-h">{{ $words['headline'] }}</h1>
            <p class="s-lede">{{ $words['lead'] }}</p>
        </section>

        {{-- The warm-ups as numbered cards (Hillel's 2026-12 design), each its page's link; each card's play button starts it in
             the player below, in place (js/public/warmups-index.js), the one playing outlined. --}}
        <section class="s-wrap wu-pick" aria-labelledby="page-h">
            <ol class="wu-cards">
                @foreach ($warmups as $warmup)
                    <li class="wu-tile">
                        <button type="button" class="sx-ref-row-play wu-play" data-ref-play="{{ $warmup['slug'] }}" aria-label="{{ __('site.warmups.index_play', ['name' => $warmup['name']]) }}" hidden><span aria-hidden="true"></span></button><a href="{{ $warmup['url'] }}" class="wu-card">
                            <span class="wu-n"><i class="s-v{{ $loop->index % 4 + 1 }}" aria-hidden="true"></i>{{ sprintf('%02d', $loop->iteration) }}</span>
                            <b>{{ $warmup['name'] }}</b>
                            <span class="wu-say">{{ $warmup['summary'] }}</span>
                        </a>
                    </li>
                @endforeach
            </ol>
        </section>

        {{-- The player: the first warm-up's own, as its page has it, mounted by page.js; its name heads it, linked to its page. --}}
        <section class="s-wrap sx-ref-player wu-player" aria-labelledby="player-h">
            <div class="sx-ref-player-head" data-ref-head>
                <h2 id="player-h"><a href="{{ $feature['url'] }}" data-ref-link>{{ $feature['name'] }}&nbsp;<span aria-hidden="true">&rarr;</span></a></h2>
            </div>
            <div class="s-tool" data-tool="warmups-{{ $feature['slug'] }}" data-src="/js/public/tools/warmup-player.js" data-mount="mountWarmupPlayer" data-keyed>
                <script type="application/json" data-tool-words>@json($card)</script>
                <script type="application/json" data-tool-data>@json($data)</script>
            </div>
            <p class="s-tool-say" role="status" data-tool-say hidden></p>
            <script type="application/json" data-ref-plays>@json($plays)</script>
        </section>

        {{-- How to warm up and how it follows your voice, in two ruled columns. --}}
        @if ((array) ($words['guide'] ?? []) !== [])
        <div class="s-wrap s-sec2 s-tool-guides sx-guide-cols wu-guide">
        @foreach ((array) ($words['guide'] ?? []) as $section)
            <section class="s-tool-guide" aria-labelledby="guide-{{ $loop->iteration }}">
                <h2 id="guide-{{ $loop->iteration }}">{{ $section['heading'] }}</h2>
                @foreach ((array) $section['body'] as $paragraph)
                    <p>{{ $paragraph }}</p>
                @endforeach
            </section>
        @endforeach
        </div>
        @endif

        {{-- Fly the Song's card, only while the game is open to everyone (App\Support\Site\FlyPitch). --}}
        @include('site._fly-pitch', ['card' => \App\Support\Site\FlyPitch::card('warmup')])
        @include('site.tools._about', ['tie' => $words['tie'], 'tryLink' => $words['try_link']])

        {{-- The two-column FAQ (Hillel's 2026-12 style). --}}
        @include('site.x._faq', ['faq' => (array) ($words['faq'] ?? []), 'label' => $ix['faq']])

        @if (\App\Support\Site\SitePages::hubLive())
            @include('site.tools._directory', ['directory' => \App\Support\Site\SitePages::directory()])
        @endif
        @include('site._ending', ['end' => 'warmups', 'button' => [$words['try_link'], $try]])
    </main>
    <x-site.footer :correct="false" />
    <script type="module" src="/js/public/tools/page.js"></script>
    <script type="module" src="/js/public/warmups-index.js"></script>
@endsection
