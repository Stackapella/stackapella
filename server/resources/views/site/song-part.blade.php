{{-- A song's part page, /songs/<song>/<part> (docs/seo-growth-plan.md, item 1; SongPartPagesController gives
     $songPart, App\Support\Pages\SongParts): the part's name as the heading, its range and key, the frontend's player
     for a free song (the part alone, with the others, or sung with each note lit; js/public/song-part-page.js mounts
     it) or the app for a Plus one, then the song's About, the app band and the free tools. Hillel's form redesign
     (2026-11-28): the player card holds everything to learn the part (the parts as tabs, the player, the three steps,
     the way into the app); under it, Be the voice and the directors' line. Words: site.song_part. --}}
@php($s = $songPart['song'])
@php($p = $songPart['part'])
@php($melody = $p['key'] === ($s['melodyPart'] ?? null))
@php($fill = ['song' => $s['title'], 'part' => mb_strtolower($p['name']), 'key' => \App\Support\Languages\NoteNames::name($s['key']), 'low' => \App\Support\Languages\NoteNames::name($p['lowName']), 'high' => \App\Support\Languages\NoteNames::name($p['highName'])])
@php($heading = __($melody ? 'site.song_part.headline_melody' : 'site.song_part.headline', $fill))
{{-- In the page's title and description a round is named without its "(round)"; the description says round. --}}
@php($metaFill = [...$fill, 'song' => $songPart['round'] ? \App\Support\Pages\SongParts::searchTitle($s['title']) : $s['title']])
@php($partTitle = __($songPart['round'] ? 'site.song_part.title_round' : ($melody ? 'site.song_part.title_melody' : 'site.song_part.title'), $metaFill))
{{-- "...: Free Learning Track" (": Hear It Free" while tracks_plus is on, tracks.php) only where the whole title stays within 60 characters; else the part alone. --}}
@php($learnTitle = \App\Support\Site\Teams::text('site.song_part.title_learn', ['title' => $partTitle]))
@php($metaTitle = mb_strlen($learnTitle) <= 60 ? $learnTitle : $partTitle)
{{-- SATB named where it's true (docs/search-content-plan.md, item 4): choirs search it. --}}
@php($description = __($songPart['round'] ? 'site.song_part.description_round' : ($songPart['satb'] ? 'site.song_part.description_satb' : 'site.song_part.description'), $metaFill))
@extends('public.layout', ['title' => \App\Support\Site\SitePages::title($metaTitle)])

@section('arcade')
@endsection

@section('head')
    <meta name="description" content="{{ $description }}">
    <meta property="og:site_name" content="{{ __('meta.brand') }}">
    <meta property="og:title" content="{{ $metaTitle }}">
    <meta property="og:description" content="{{ $description }}">
    <meta property="og:url" content="{{ $songPart['canonical'] }}">
    <meta property="og:type" content="music.song">
    <meta property="og:image" content="{{ $image }}">
    <meta name="twitter:card" content="summary_large_image">
    <link rel="canonical" href="{{ $songPart['canonical'] }}">
    <x-site.json-ld :data="\App\Support\Site\StructuredData::songPart($songPart, $heading)" />
@endsection

@section('content')
    <x-site.header />
    <main>
        {{-- The top, two columns from 900 px (Hillel's form redesign, 2026-11-28): the trail, the heading and the lead at
             left; at right the part's own line and its facts in one ruled row. Then the player card, the parts as its tabs.
             A phone stacks it all in the same order. --}}
        <section class="s-wrap s-head s-spart" aria-labelledby="page-h">
            <div class="s-spart-hero">
                <div>
                    <nav class="s-crumb" aria-label="{{ __('site.song_part.crumb') }}"><a href="/songs">{{ __('site.song_part.songs') }}</a><span aria-hidden="true">/</span>@if ($songPart['home'] !== null)<a href="{{ $songPart['home']['path'] }}">{{ $songPart['home']['name'] }}</a><span aria-hidden="true">/</span>@endif<a href="{{ $s['pageUrl'] }}" translate="no">{{ $s['title'] }}</a><span aria-hidden="true">/</span><span aria-current="page">{{ $p['name'] }}</span></nav>
                    <h1 id="page-h">{{ $heading }}</h1>
                    <p class="s-lead">{{ __($melody ? 'site.song_part.lead_melody' : 'site.song_part.lead', $fill) }}</p>
                </div>
                <div class="s-spart-side">
                    {{-- Its versions, where the UK sings it another way (site._song-versions), above the part's own facts. --}}
                    @include('site._song-versions', ['versions' => $songPart['versions'] ?? [], 'song' => $s['pageSlug']])
                    @if (\Illuminate\Support\Facades\Lang::has('song_parts.'.$s['slug'].'.'.$p['key']))
                        <p class="s-spart-note">{{ __('song_parts.'.$s['slug'].'.'.$p['key']) }}</p>
                    @endif
                    <dl class="s-spart-facts">
                        <div><dt>{{ __('site.song_part.range') }}</dt><dd translate="no">{{ __('site.song_part.range_value', $fill) }}</dd></div>
                        <div><dt>{{ __('site.song_part.key') }}</dt><dd translate="no">{{ \App\Support\Languages\NoteNames::name($s['key']) }}</dd></div>
                        <div><dt>{{ __('site.song_part.voice') }}</dt><dd>
                            @if ($songPart['guide']['realVoice'])
                                @if ($songPart['guide']['credit'] !== null && $songPart['guide']['creditHandle'] !== null)
                                    <a href="{{ '/@'.$songPart['guide']['creditHandle'] }}" class="s-lk">{{ __('site.song_part.sung_by', ['name' => $songPart['guide']['credit']]) }}</a>
                                @elseif ($songPart['guide']['credit'] !== null)
                                    {{ __('site.song_part.sung_by', ['name' => $songPart['guide']['credit']]) }}
                                @else
                                    {{ __('site.song_part.sung_by_anon') }}
                                @endif
                            @elseif (($songPart['guide']['source'] ?? null) === 'ai')
                                @include('site._ai-voice', ['basedOn' => $songPart['guide']['aiBasedOn'] ?? null, 'wanted' => null]) <a href="/about/ai-voices" class="s-lk">{{ __('pages.song.ai.about') }}</a>
                            @else
                                {{ __('site.song_part.synth') }}
                            @endif
                        </dd></div>
                    </dl>
                </div>
            </div>

            <div class="s-spart-panel">
                {{-- Every part as a tab across the card's top: its colour, name and range, this one dark and not a link. --}}
                <h2 id="switch-h" class="sr-only">{{ __('site.song_part.switch') }}</h2>
                <ul class="s-spart-chips s-spart-tabs" aria-labelledby="switch-h">
                    @foreach ($songPart['parts'] as $other)
                        <li>
                            @if ($other['current'])
                                <span class="s-spart-chip s-v{{ $loop->iteration }}" aria-current="page"><b>{{ $other['name'] }}</b><span translate="no">{{ __('site.song_part.other_range', ['low' => \App\Support\Languages\NoteNames::name($other['lowName']), 'high' => \App\Support\Languages\NoteNames::name($other['highName'])]) }}</span>@if ($other['melody'])<span class="s-spart-tag">{{ __('site.song_part.melody_tag') }}</span>@endif</span>
                            @else
                                <a href="{{ $other['url'] }}" class="s-spart-chip s-v{{ $loop->iteration }}"><b>{{ $other['name'] }}</b><span translate="no">{{ __('site.song_part.other_range', ['low' => \App\Support\Languages\NoteNames::name($other['lowName']), 'high' => \App\Support\Languages\NoteNames::name($other['highName'])]) }}</span>@if ($other['melody'])<span class="s-spart-tag">{{ __('site.song_part.melody_tag') }}</span>@endif</a>
                            @endif
                        </li>
                    @endforeach
                </ul>
                @if ($s['free'])
                    <div class="s-spart-player" data-part-player></div>
                    <script type="application/json" data-part-player-data>@json(\App\Support\Pages\SongPartPage::player($songPart))</script>
                @endif
                {{-- How to learn it: the player's three ways as three steps in the card, the way playing now a white card
                     (js/public/song-part-page.js follows the player's choice). --}}
                <h2 id="how-h" class="sr-only">{{ __('site.song_part.how', $fill) }}</h2>
                @php($colour = (int) collect($songPart['parts'])->search(fn (array $other): bool => $other['current']) + 1)
                <ol class="s-spart-steps s-v{{ $colour }}" aria-labelledby="how-h" data-spart-steps>
                    @foreach ((array) \Illuminate\Support\Facades\Lang::get('site.song_part.steps') as $step)
                        <li @if ($s['free'] && $loop->first) data-current @endif data-step="{{ ['part', 'all', 'sing'][$loop->index] }}"><span class="s-spart-step-k">{{ __('site.song_part.step', ['n' => sprintf('%02d', $loop->iteration), 'name' => __('site.song_part.player.'.['hear', 'withOthers', 'sing'][$loop->index])]) }}</span><p>{{ $step }}</p></li>
                    @endforeach
                </ol>
                {{-- The card's foot, one row (the UX review, 2026-11-29: Learn is the page's job): what the app adds at left, with
                     Take your part with you as a link in its own offer line under it (tracks_plus, docs/plus-sales-plan.md, 3,
                     part_page; never self-hosted), the play-through line in the offer's place (js/public/part-plus.js, Not now
                     inline); Learn this part in the app and Share at right. One primary: the player's Play when it's here. --}}
                @php($take = $s['free'] && \App\Support\Pages\SongParts::plusLine())
                <div class="s-spart-foot" @if ($take) data-pp-take @endif>
                    <div class="s-spart-foot-text">
                        <p>{{ __($s['free'] ? 'site.song_part.foot' : (($songPart['withheld'] ?? false) ? 'site.song_part.withheld_note' : 'site.song_part.plus_note')) }}</p>
                        @if ($take)
                            <p class="s-spart-take-line"><a href="{{ $songPart['startUrl'] }}&amp;take=louder" class="s-lk s-spart-take-go" data-pp-take-go><x-site.icon name="headphones" size="16" /> {{ __('site.song_part.take') }}</a> <span class="s-spart-take-offer" data-pp-take-offer>{{ __('site.song_part.take_offer') }}</span></p>
                            <p class="s-spart-take-offer s-spart-plus" role="status" data-pp-plus hidden>{{ __('site.song_part.plus_line', ['part' => mb_strtolower($p['name']), 'song' => $s['title']]) }} <button type="button" class="s-spart-plus-not" data-pp-plus-not>{{ __('site.song_part.plus_not') }}</button></p>
                        @endif
                    </div>
                    <div class="s-spart-foot-go">
                        <a href="{{ $songPart['startUrl'] }}" @class(['btn-secondary' => $s['free'], 'btn-primary' => ! $s['free']])>{{ __('site.song_part.start') }} <x-site.icon name="arrow" size="18" /></a>
                        @include('site._share', ['surface' => 'page-part', 'url' => $songPart['canonical'], 'title' => $s['title'], 'text' => __('site.share.text_part', ['part' => mb_strtolower($p['name']), 'song' => $s['title']])])
                    </div>
                </div>
            </div>
        </section>

        {{-- Under the card, one row: Be the voice (its bold ask and why) at left; the directors' line at right, on every part
             page but a round's (its tag is the song pages' own, config counts.sources). --}}
        @php($directors = ! $songPart['round'])
        @if ($directors || (! $songPart['guide']['realVoice'] && \App\Support\Pages\SongParts::lendVoice()))
            <div class="s-wrap s-spart-under">
                {{-- The app's own voice sings it so far: the true ask (pages.song.be_voice_note; Hillel). --}}
                @php($ai = ($songPart['guide']['source'] ?? null) === 'ai')
                @if (! $songPart['guide']['realVoice'] && \App\Support\Pages\SongParts::lendVoice())
                    <p class="s-spart-be"><a href="{{ $songPart['startUrl'] }}" class="s-lk" data-be-voice="{{ $p['key'] }}">{{ $ai ? __('pages.song.ai.wanted') : __('pages.song.be_voice', ['part' => mb_strtolower($p['name'])]) }}</a> <span>{{ __($ai ? 'pages.song.ai.note' : 'pages.song.be_voice_note') }}</span> <a href="/features/real-voices" class="s-lk">{{ __('pages.landing.guide.more') }}</a></p>
                @endif
                @if ($directors)
                    <p class="s-carols-link s-directors-link"><a href="/for/choir-directors?ref=for-choirs-songs" class="s-lk"><x-site.arrow-end :text="__('pages.songs.for_choirs')" spaced /></a></p>
                @endif
            </div>
        @endif

        {{-- About the song, two columns from 900 px: its name and credits at left, its story and the ways on at right. --}}
        @if (($s['about'] ?? null) !== null || $s['description'] !== '')
            @include('site._song-about', ['heading' => __('site.song_part.about', $fill), 'credits' => $s['credits'], 'text' => $s['about'] ?? $s['description'], 'songPage' => [$s['pageUrl'], __('site.song_part.song_page', $fill)], 'home' => $songPart['home']])
        @endif

        @include('site.tools._about', ['tie' => __('site.song_part.tie'), 'tryLink' => __('site.song_part.try_link'), 'try' => $songPart['startUrl'], 'links' => ['app' => \App\Support\Http\Hosts::app('/')]])
        @include('site.tools._directory', ['directory' => \App\Support\Site\SitePages::directory(), 'plain' => true])
    </main>
    <x-site.footer />
    @if ($s['free'])
        <script type="module" src="/js/public/song-part-page.js"></script>
    @endif
    @if (($songPart['versions'] ?? []) !== [])
        <script type="module" src="/js/public/song-version.js"></script>
    @endif
@endsection
