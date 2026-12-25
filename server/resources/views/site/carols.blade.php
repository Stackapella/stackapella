{{-- The Christmas carols page, /songs/christmas-carols, in Hillel's redesign (2026-11-10, shots-review/review-2026-11-10/
     carols-redesign, v2). CarolsPageController gives $carols (App\Support\Pages\Carols), $festive, $countdown, $tonight
     and $totals. The hero: the trail, the heading with its last words in the italic serif, the lead, Pick a carol and For
     choir directors, and, up to Christmas Day, a card counting the days with the songbook's totals and tonight's carol.
     Then the songbook: a card for each open carol (its number, where and when it comes from, its first line to play, its
     fact, its parts as tiles to their pages, and its song page), with an "I sing" filter that lights one part on every
     card (js/public/carols.js); the band for choir directors with how to send each section its part; the About panel
     and the free tools. While the carols are pushed ($festive: 1 November to 26 December) the page opens at night, with a
     string of lights and snow over the village; the rest of the year it opens in the morning, as the other collections
     (web/css/paper-songs.css). A carol joins by itself when it opens. Words: site.carols. --}}
@php($title = __('site.carols.title'))
@php($description = __('site.carols.description'))
@extends('public.layout', ['title' => \App\Support\Site\SitePages::title($title)])

@section('arcade')
@endsection

@section('paper', 'paper-songs')

@if ($festive)
    @section('sky', 'night')
@endif

@section('head')
    <meta name="description" content="{{ $description }}">
    <meta property="og:site_name" content="{{ __('meta.brand') }}">
    <meta property="og:title" content="{{ $title }}">
    <meta property="og:description" content="{{ $description }}">
    <meta property="og:url" content="{{ $canonical }}">
    <meta property="og:type" content="website">
    {{-- Its own link card (tool/link_cards.py, the page's theme), the landing's until it's drawn. --}}
    <meta property="og:image" content="{{ \App\Support\Site\SitePages::image($canonical) }}">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta property="og:image:alt" content="{{ $title }}">
    <meta name="twitter:card" content="summary_large_image">
    <link rel="canonical" href="{{ $canonical }}">
    <x-site.json-ld :data="\App\Support\Site\StructuredData::carols(__('site.carols.list'), $canonical, $carols)" />
@endsection


@section('content')
    <x-site.header />
    <main>
        <section @class(['pp-top sb-top', 'pp-night sb-eve' => $festive]) aria-labelledby="page-h">
            <x-site.sky :hour="$festive ? 'night' : 'morning'" />
            @if ($festive)
                @include('site._xmas-sky')
            @endif
            <div class="s-wrap sb-hero">
                <div class="sb-words">
                    <x-site.crumbs :trail="[[__('site.song_part.songs'), '/songs'], [__('site.carols.crumb')]]" />
                    <h1 id="page-h">{{ __('site.carols.headline') }} <em>{{ __('site.carols.headline_em') }}</em></h1>
                    <p class="s-lede">{{ __('site.carols.lead') }}</p>
                    @if ($weekly)
                        <p class="sb-sub">{{ __('site.carols.weekly') }}</p>
                    @endif
                    <div class="s-actions s-actions-row">
                        <a href="#songbook" class="btn-primary btn-lg">{{ __('site.carols.pick') }} <span aria-hidden="true">↓</span></a>
                        @include('site._share', ['surface' => 'page-carols', 'url' => $canonical, 'title' => $title, 'text' => __('site.share.text_carols'), 'lg' => true])
                        <a href="#choirs-h" class="btn-secondary btn-lg"><x-site.skin :game="__('site.carols.game.co_op_link')" :serious="__('site.carols.choirs_link')" /></a>
                    </div>
                </div>
                @if ($countdown !== null)
                    {{-- Up to Christmas Day; js/public/carols.js counts again in the visitor's own day and hides it after. On a
                         phone it's one line. --}}
                    <div class="sb-count" data-countdown>
                        <aside class="sb-count-card pp-sheet pp-day" aria-label="{{ __('site.carols.count_label') }}">
                            <p class="pp-eb"><span data-count-label data-count="{{ __('site.carols.count_label') }}" data-christmas="{{ __('site.carols.christmas_label') }}">{{ $countdown['christmas'] ? __('site.carols.christmas_label') : __('site.carols.count_label') }}</span></p>
                            <p class="sb-count-n">
                                <span class="pp-t" data-days>{{ $countdown['christmas'] ? 25 : $countdown['days'] }}</span>
                                <span data-days-unit data-one="{{ trans_choice('site.carols.days', 1) }}" data-many="{{ trans_choice('site.carols.days', 2) }}" data-christmas="{{ __('site.carols.christmas') }}">{{ $countdown['christmas'] ? __('site.carols.christmas') : trans_choice('site.carols.days', $countdown['days']) }}</span>
                            </p>
                            <p class="sb-count-totals">
                                <span><b>{{ $totals['carols'] }}</b> {{ trans_choice('site.carols.totals_carols', $totals['carols']) }}</span>
                                @if ($totals['each'] !== null)
                                    <span>{{ trans_choice('site.carols.totals_each', $totals['each'], ['count' => $totals['each']]) }}</span>
                                @endif
                            </p>
                            @if ($tonight !== null)
                                {{-- Tonight's carol plays its first line here: the page's one inviting play. --}}
                                <div class="sb-tonight" @if ($tonight['line'] !== null) data-player @endif>
                                    @if ($tonight['line'] !== null)
                                        <script type="application/json" data-song>@json($tonight['line'])</script>
                                        <button type="button" class="s-play" data-play aria-label="{{ __('site.carols.play', ['song' => $tonight['title']]) }}" data-label-play="{{ __('site.carols.play', ['song' => $tonight['title']]) }}" data-label-stop="{{ __('site.carols.stop', ['song' => $tonight['title']]) }}">
                                            <span class="s-i-play"><x-site.icon name="play" size="16" /></span><span class="s-i-stop"><x-site.icon name="stop" size="16" /></span>
                                        </button>
                                    @endif
                                    <a href="#carol-{{ $tonight['slug'] }}"><span><small><x-site.skin :game="__('site.carols.game.tonight')" :serious="__('site.carols.tonight')" /></small><b translate="no">{{ $tonight['title'] }}</b></span><x-site.icon name="arrow" size="18" /></a>
                                </div>
                            @endif
                        </aside>
                        <p class="sb-count-line">
                            <span data-line-days data-one="{{ trans_choice('site.carols.count_line', 1, ['count' => 1]) }}" data-many="{{ trans_choice('site.carols.count_line', 2, ['count' => ':count']) }}" data-christmas="{{ __('site.carols.christmas') }}">{{ $countdown['christmas'] ? __('site.carols.christmas') : trans_choice('site.carols.count_line', $countdown['days'], ['count' => $countdown['days']]) }}</span>
                            @if ($tonight !== null)
                                · <a href="#carol-{{ $tonight['slug'] }}" class="s-lk"><x-site.arrow-end :text="__('site.carols.tonight_line', ['song' => $tonight['title']])" spaced /></a>
                            @endif
                        </p>
                    </div>
                @endif
            </div>
        </section>

        {{-- How a carol is learnt here, in three steps. --}}
        <section class="s-wrap sb-steps" aria-label="{{ __('site.carols.steps_label') }}">
            <div class="pp-sheet pp-sheet-white pp-cells"><ol>
                @foreach ((array) \Illuminate\Support\Facades\Lang::get('site.carols.steps') as [$step, $line])
                    <li class="s-v{{ $loop->iteration }}"><span class="sb-step-n pp-t" aria-hidden="true"><x-site.skin :game="__('site.carols.game.level', ['n' => $loop->iteration])" :serious="$loop->iteration" /></span><span><b>{{ $step }}</b> {{ $line }}</span></li>
                @endforeach
            </ol></div>
        </section>

        @include('site._songbook', ['songs' => $carols, 'crumb' => __('site.carols.crumb'), 'heading' => __('site.carols.songbook'), 'sub' => __('site.carols.songbook_sub'), 'subPart' => __('site.carols.songbook_part'), 'places' => 'site.carols.places', 'tone' => 'christmas'])

        {{-- More to sing: the carols' nearest collections that are pages now (SongCollections::SEE_ALSO), the villancicos. --}}
        @php($seeAlso = app(\App\Support\Pages\SongCollections::class)->seeAlso('christmas-carols'))
        @if ($seeAlso !== [])
            <p class="s-wrap sb-see">{{ __('site.see_also') }} @foreach ($seeAlso as $other)<a href="{{ $other['url'] }}" class="pp-lk">{{ $other['name'] }}</a>@if (! $loop->last), @endif @endforeach</p>
        @endif

        <section class="s-wrap sb-choirs" aria-labelledby="choirs-h">
            <div class="pp-sheet sb-band">
                <div>
                    <h2 id="choirs-h" class="pp-t">{{ __('site.carols.choirs_title') }} <em>{{ __('site.carols.choirs_title_em') }}</em></h2>
                    <p>{{ \App\Support\Site\Teams::text('site.carols.choirs_body') }}</p>
                </div>
                <div class="sb-band-go">
                    <a href="{{ \App\Support\Http\Hosts::app('/groups?start=1&ref=carols') }}" class="btn-primary btn-lg"><x-site.skin :game="__('site.carols.game.co_op_start')" :serious="__('site.carols.choirs_start')" /> <x-site.icon name="arrow" size="18" /></a>
                    <a href="/for/choir-directors?ref=for-choirs-carols" class="pp-lk">{{ __('site.carols.choirs_more') }}</a>
                </div>
            </div>
        </section>

        {{-- Fly the Song's card, only while the game is open to everyone (App\Support\Site\FlyPitch). --}}
        @include('site._fly-pitch', ['card' => \App\Support\Site\FlyPitch::card('songs', form: 'mirror')])
        @include('site.tools._about', ['tie' => __('site.carols.tie'), 'tryLink' => __('site.carols.try_link'), 'try' => \App\Support\Http\Hosts::app('/?ref=carols'), 'links' => ['app' => \App\Support\Http\Hosts::app('/')]])
        @include('site.tools._directory', ['directory' => \App\Support\Site\SitePages::directory()])
        {{-- The page's own invitation: its opening line again, and back up to the songs. --}}
        @php($end = \App\Support\Pages\SongCollections::ending(__('site.carols.lead')))
        @include('site.x._dark-band', ['form' => 'row', 'id' => 'end-h', 'title' => $end[0], 'gold' => $end[1], 'button' => [__('site.carols.pick'), '#songbook']])
    </main>
    <x-site.footer :festive="$festive" />
@endsection

@section('scripts')
    <script type="module" src="/js/public/mixer.js"></script>
    <script type="module" src="/js/public/carols.js"></script>
@endsection
