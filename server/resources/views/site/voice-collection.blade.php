{{-- A collection by voice, /songs/alto-parts and the rest (VoiceCollectionPageController gives $slug, $key, $rows, $scale,
     $canonical and $try; App\Support\Pages\VoiceCollections): the trail, the heading with its last words in the italic
     serif, the lead naming the best-known songs, one song to try with this part lit, then every song's part in this
     voice, easiest first, as the voice-type pages list theirs (each a row to its part page, its range as a bar on the
     page's one scale), what the page is for, and the free tools. Words: site.voice_collections.<slug>. --}}
@php($words = 'site.voice_collections.'.$slug)
@php($shared = 'site.voice_collections')
@php($title = __($words.'.title'))
@extends('public.layout', ['title' => \App\Support\Site\SitePages::title($title)])

@section('arcade')
@endsection

@section('head')
    <meta name="description" content="{{ __($words.'.description') }}">
    <meta property="og:site_name" content="{{ __('meta.brand') }}">
    <meta property="og:title" content="{{ $title }}">
    <meta property="og:description" content="{{ __($words.'.description') }}">
    <meta property="og:url" content="{{ $canonical }}">
    <meta property="og:type" content="website">
    <meta property="og:image" content="{{ \App\Support\Site\SitePages::image($canonical) }}">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta property="og:image:alt" content="{{ $title }}">
    <meta name="twitter:card" content="summary_large_image">
    <link rel="canonical" href="{{ $canonical }}">
    <x-site.json-ld :data="\App\Support\Site\StructuredData::collection(__($words.'.crumb'), __($words.'.crumb'), $canonical, array_map(fn (array $row): array => ['title' => $row['title'].', '.$row['name'], 'url' => $row['url']], $rows))" />
@endsection

@section('content')
    <x-site.header />
    <main>
        <section class="s-xhero s-tone s-tone-song" aria-labelledby="page-h">
            <div @class(['s-wrap s-xhero-in s-xcoll-in', 's-xcoll-has-try' => $try !== null])>
                <div class="s-xhero-text">
                    <x-site.crumbs :trail="[[__('site.song_part.songs'), '/songs'], [__($words.'.crumb')]]" />
                    <h1 id="page-h">{{ __($words.'.headline') }} <em class="s-xserif">{{ __($words.'.headline_em') }}</em></h1>
                    <p class="s-lead">{{ __($words.'.lead', ['count' => count($rows)]) }}</p>
                    <div class="s-actions s-actions-row">
                        <a href="#parts" class="btn-primary btn-lg">{{ __($shared.'.pick') }} <span aria-hidden="true">↓</span></a>
                    </div>
                </div>
                {{-- Beside the heading from 900 px: the best-known song people search a part of, its opening in four parts
                     (x-site.mixer), this voice's part lit. --}}
                @if ($try !== null)
                    <div class="s-sh-try s-xcoll-try">
                        <x-site.mixer :song="$try" id="try-mixer"><span class="s-sh-try-k">{{ __('pages.songs.try') }}</span><x-slot:foot>{{ __('pages.songs.try_note') }}</x-slot:foot></x-site.mixer>
                    </div>
                @endif
            </div>
        </section>

        {{-- Every song's part in this voice, easiest first, as the voice-type pages list theirs. --}}
        <section id="parts" class="s-wrap s-sec2 s-vt-parts s-v{{ \App\Support\Pages\VoiceTypePage::COLOURS[$key] }}" aria-labelledby="parts-h">
            <div>
                <p class="s-kick">{{ trans_choice($shared.'.count', count($rows), ['count' => count($rows)]) }}</p>
                <h2 id="parts-h">{{ __($words.'.list') }}</h2>
                <p>{{ __($shared.'.list_lead') }}</p>
            </div>
            <div>
                <ul class="s-vt-songs">
                    @foreach ($rows as $row)
                        <li>
                            <a href="{{ $row['href'] }}">
                                <span><b translate="no">{{ $row['title'] }}</b>@if ($row['level'] !== null)<span>{{ __('site.carols.levels.'.$row['level']) }}</span>@endif</span>
                                <span class="s-vt-songrange" translate="no">{{ __('site.song_part.other_range', ['low' => $row['lowName'], 'high' => $row['highName']]) }}</span>
                                <span class="s-vt-track" aria-hidden="true"><span class="s-vt-bar" style="--l: {{ $row['left'] }}%; --w: {{ $row['width'] }}%"></span></span>
                                <x-site.icon name="arrow" size="16" />
                            </a>
                        </li>
                    @endforeach
                </ul>
                <p class="s-vt-note" translate="no">{{ __($shared.'.bars', ['low' => $scale['low'], 'high' => $scale['high']]) }}</p>
            </div>
        </section>

        {{-- What the page is for, its voice type's page, and a For choirs lead-in. --}}
        <section class="s-wrap s-sec2 s-xfrom" aria-labelledby="from-h">
            <h2 id="from-h">{{ __($shared.'.from') }} <em class="s-xserif">{{ __($shared.'.from_em') }}</em></h2>
            <div>
                @foreach ((array) \Illuminate\Support\Facades\Lang::get($words.'.intro') as $paragraph)
                    <p>{{ $paragraph }}</p>
                @endforeach
                <p class="s-xsee">{{ __($shared.'.see') }} <a href="/voice-types/{{ $key }}" class="s-lk">{{ __($words.'.type_link') }}</a>, <a href="/guides/find-your-voice-type" class="s-lk">{{ __($shared.'.find_link') }}</a></p>
                <p><a href="/for/choir-directors?ref=for-choirs-collection" class="s-lk"><x-site.arrow-end :text="__('pages.songs.for_choirs')" size="16" /></a></p>
            </div>
        </section>

        {{-- Fly the Song's card, only while the game is open to everyone (App\Support\Site\FlyPitch). --}}
        @include('site._fly-pitch', ['card' => \App\Support\Site\FlyPitch::card('songs')])
        @include('site.tools._about', ['tie' => __('site.carols.tie'), 'tryLink' => __($shared.'.try_link'), 'try' => \App\Support\Http\Hosts::app('/?ref=songs'), 'links' => ['app' => \App\Support\Http\Hosts::app('/')]])
        @include('site.tools._directory', ['directory' => \App\Support\Site\SitePages::directory()])
    </main>
    <x-site.footer />
@endsection

@section('scripts')
    <script type="module" src="/js/public/mixer.js"></script>
@endsection
