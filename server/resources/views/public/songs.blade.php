{{-- /songs, the songbook (Hillel's "Songbook page rebuild", 2026-11-11, on his sampler, in his painted look since
     2026-12-24, docs/design-rules.md "The painted pages"; App\Support\Pages\SongsHub): in the morning's valley the promise,
     with a song to try beside it in lanes, and under them every collection as a chip and a search; what's coming up on a
     sheet of its own; the collection in season as a band of night; the other collections as sheets, each with four songs to
     play, its picture as a small torn photo and the way to all of them; then every song A to Z by letter on one sheet, to
     filter and search in place, every song a plain link (for people and for search). Kept out of the site's navigation
     (Hillel). Its layout: web/css/paper-songs.css. --}}
@extends('public.layout', ['title' => \App\Support\Site\SitePages::title($meta['title'])])

@section('paper', 'paper-songs')

@section('head')
    <meta name="description" content="{{ $meta['description'] }}">
    <meta property="og:title" content="{{ $meta['title'] }}">
    <meta property="og:description" content="{{ $meta['description'] }}">
    <meta property="og:url" content="{{ $meta['url'] }}">
    <meta property="og:type" content="website">
    <meta property="og:image" content="{{ \App\Support\Site\SitePages::image($meta['url']) }}">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta name="twitter:card" content="summary_large_image">
    <link rel="canonical" href="{{ $meta['url'] }}">
    {{-- Every open song as a list, and the page's trail (the SEO audit: /songs had no structured data). --}}
    <x-site.json-ld :data="\App\Support\Site\StructuredData::songbook(__('pages.songs.title'), $meta['url'], $index)" />
@endsection

{{-- The collections' colors, the four voices' by turns. --}}
@php($colors = array_map(static fn (int $i): int => $i % 4 + 1, array_flip(array_column($bands, 'key'))))
{{-- A band's words: the carols' own, else its collection's. --}}
@php($w = fn (string $key): string => $key === 'christmas' ? 'site.carols' : 'site.collections.'.$key)
@php($season = collect($bands)->firstWhere('season', true))
@php($panels = array_values(array_filter($bands, static fn (array $band): bool => ! $band['season'])))
@php($letters = collect($index)->groupBy('letter'))
@php($others = count(array_filter($index, static fn (array $entry): bool => $entry['in'] === ['other'])))

@section('content')
    <x-site.header />
    <main>
        {{-- Play and Stop for every sample card, drawn once (public/_songs-samples.blade.php). --}}
        {{ \App\Support\Site\Icons::sprite(['play', 'stop']) }}
        <section class="pp-top sh-top" aria-labelledby="page-h">
            <x-site.sky hour="morning" at="--dy:300;--mx:25%;--my:56%;--mw:44%;--mh:44%" />
            <div class="s-wrap sh-hero">
                <div>
                    <x-site.hub-eyebrow :words="__('pages.site.hub.songs.eyebrow')" :game="__('pages.site.hub.songs.game_eyebrow')" :count="$count" />
                    <h1 id="page-h" class="s-hub-h1"><span>{{ __('pages.songs.headline') }}</span> <em class="pp-row">{{ __('pages.songs.headline_em') }}</em></h1>
                    <p class="s-lede">{{ __('pages.songs.lead') }}</p>
                    @if ($rounds !== null)
                        <p class="sh-start"><a href="{{ $rounds }}" class="pp-lk"><x-site.arrow-end :text="__('pages.songs.start_round')" size="18" spaced /></a></p>
                    @endif
                </div>
                {{-- A song to try, its song page's own card (public/_song-score, js/public/score.js and mixer.js): the whole song
                     to play, a part a lane, its name to hear it alone; the song's name leads to its page, and Full score opens
                     there (Hillel, 2026-11-18, on staves; in lanes since his drawings of 2026-12-24). --}}
                @if ($try !== null)
                    <div class="sh-try" id="try-mixer" data-player role="group" aria-labelledby="song-mixer-title">
                        @include('public._song-score', ['line' => $try['line'], 'score' => $try['score'], 'scoreAlt' => $try['alt'], 'fullUrl' => $try['url'].'#song-full-score', 'downloads' => false, 'tryTitle' => $try['title'], 'tryUrl' => $try['url'], 'tryNote' => __('pages.songs.try_score_note')])
                    </div>
                @endif
            </div>
            {{-- The filter bar: All and each collection with its count (each a link to its page), then the search. On a computer
                 the first few, and a button for the rest (js/public/songbook.js); one scrolling row on a phone. --}}
            <div class="s-wrap sh-bar">
                <ul class="sh-chips" aria-label="{{ __('pages.songs.jump') }}" data-more-list @if (count($bands) > 5) data-short @endif>
                    <li><a href="#every-song" class="pp-chip" aria-current="true">{{ __('pages.site.courses_all') }}<span>{{ $count }}</span></a></li>
                    @foreach ($bands as $band)
                        <li @if ($loop->index >= 4) data-more-item @endif><a href="{{ $band['path'] }}" class="pp-chip s-v{{ $colors[$band['key']] }}"><i aria-hidden="true"></i>{{ __($w($band['key']).'.crumb') }}<span>{{ $band['count'] }}</span></a></li>
                    @endforeach
                    @if (count($bands) > 5)
                        <li class="sh-more" data-more><button type="button" class="pp-chip" aria-expanded="false"><x-site.icon name="plus" size="18" />{{ __('pages.songs.more_kinds', ['count' => count($bands) - 4]) }}<span class="sr-only">: {{ __('pages.songs.more_kinds_label') }}</span></button></li>
                    @endif
                </ul>
                {{-- Search: the A to Z narrows as you type (js/public/songbook.js); without the script, ?q= does it on the server. --}}
                <form class="sh-search" action="/songs#every-song" method="get" role="search" data-songbook-search>
                    <x-site.icon name="search" size="18" />
                    <input type="search" name="q" value="{{ $q }}" placeholder="{{ __('pages.songs.search_short', ['count' => $count]) }}" data-short="{{ __('pages.songs.search_short', ['count' => $count]) }}" aria-label="{{ __('pages.songs.search_label') }}" autocomplete="off">
                </form>
            </div>
        </section>

        {{-- Coming up (Hillel, 2026-11-12: "have the main songs page automatically highlight which section is coming up
             next"): the festival on now or nearest, as its own card in its collection's tone, and a second as a smaller
             line (App\Support\Pages\Festivals, SongsHub::next). The server shows its own day's; js/public/coming-up.js
             picks again on the visitor's day from every card here, and moves that collection's panel first. --}}
        @if ($next['cards'] !== [])
            <section class="s-wrap sh-next" aria-label="{{ __('pages.songs.next.label') }}" data-coming-up @if ($next['pick'] === null) hidden @endif>
                @foreach ($next['cards'] as $i => $card)
                    @include('site._festival-card', ['card' => $card, 'id' => 'next-'.$i, 'class' => 'pp-sheet', 'also' => $i === ($next['pick'] ?? 0) ? $next['cards'] : null, 'alsoAt' => $next['also'], 'hidden' => $i !== $next['pick']])
                @endforeach
            </section>
        @endif

        @if ($season !== null)
            @php($words = $w($season['key']))
            <section id="band-{{ $season['key'] }}" class="sh-season pp-night" aria-labelledby="band-{{ $season['key'] }}-h">
                <x-site.shore />
                <i class="pp-tear pp-tear-up" aria-hidden="true"></i><i class="pp-tear" aria-hidden="true"></i>
                <div class="s-wrap sh-season-in">
                    <div>
                        <p class="sh-kick">
                            <span class="pp-eb">{{ __($words.'.crumb') }}</span>
                            <span class="sh-now">{{ __('pages.songs.season') }}</span>@if ($until !== null) <span class="sh-now sh-until">{{ __('pages.songs.season_until', ['date' => $until]) }}</span>@endif
                        </p>
                        <h2 id="band-{{ $season['key'] }}-h" class="pp-t">{{ __($words.'.headline') }} <em>{{ __($words.'.headline_em') }}</em></h2>
                        <p class="sh-line">{{ __($words.'.lead') }}</p>
                    </div>
                    <div class="pp-sheet pp-day sh-season-songs">
                        @include('public._songs-samples', ['songs' => $season['samples']])
                    </div>
                    <a href="{{ $season['path'] }}" class="btn-primary btn-lg sh-all">{{ __($words.'.all', ['count' => $season['count']]) }} <x-site.icon name="arrow" size="18" /></a>
                </div>
            </section>
        @endif

        {{-- The other collections as a grid of panels, each a preview of its page. --}}
        @if ($panels !== [])
            <section class="s-wrap sh-sets" aria-labelledby="collections-h">
                <p class="pp-eb">{{ __('pages.songs.collections_kick') }}</p>
                <h2 id="collections-h" class="pp-t">{{ __('pages.songs.collections') }} <em>{{ __('pages.songs.collections_em') }}</em></h2>
                <div class="sh-sets-note">
                    <p>{{ __('pages.songs.collections_note') }}</p>
                    {{-- For choirs, led to from where a director reads (Hillel, 2026-11-12), counted by its place. --}}
                    <p><a href="/for/choir-directors?ref=for-choirs-songs" class="pp-lk"><x-site.arrow-end :text="__('pages.songs.for_choirs')" size="18" spaced /></a></p>
                </div>
                <div class="sh-grid" data-bands>
                    @foreach ($panels as $band)
                        @php($words = $w($band['key']))
                        {{-- The hymns, the largest, on a sheet across the page; the others two by two. Its name leads, one of its songs' watercolors beside it as a small torn photo, that song named at the foot
                             (Hillel, 2026-11-18: "pick one song/image from the category page for the main songs page"; his drawings,
                             2026-12-24; SongsHub::PICTURES). --}}
                        @php($shown = ($band['picture']['picture'] ?? null) !== null ? $band['picture'] : null)
                        <section id="band-{{ $band['key'] }}" @class(['pp-sheet pp-sheet-white sh-set', 'sh-pictured' => $shown !== null, 'sh-wide' => $band['key'] === 'hymns']) aria-labelledby="band-{{ $band['key'] }}-h" data-band="{{ $band['key'] }}" data-order="{{ $band['order'] ?? $loop->index }}" @if ($band['lead'] ?? false) data-lead @endif>
                            @if ($shown !== null)
                                @include('site._song-picture', ['picture' => $shown['picture'], 'song' => $shown, 'background' => true, 'credited' => false, 'class' => 'pp-sheet pp-sheet-white sh-photo', 'sizes' => $band['key'] === 'hymns' ? '(min-width: 900px) 250px, 148px' : '148px'])
                            @endif
                            <h3 id="band-{{ $band['key'] }}-h" class="pp-t">{{ __($words.'.band') }} <em>{{ __($words.'.band_em') }}</em></h3>
                            <p class="sh-line">{{ __($words.'.band_line') }}</p>
                            @include('public._songs-samples', ['songs' => $band['samples']])
                            <div class="sh-foot">
                                @if ($shown !== null)
                                    <p class="sh-of"><x-site.icon name="note" size="15" /><span>{{ \Illuminate\Support\Str::before(__('pages.songs.pictured'), ':song') }}<a href="{{ $shown['url'] }}" translate="no">{{ $shown['title'] }}</a>{{ \Illuminate\Support\Str::after(__('pages.songs.pictured'), ':song') }}@include('site._picture-credit', ['picture' => $shown['picture'], 'before' => '. '])</span></p>
                                @endif
                                <a href="{{ $band['path'] }}" class="pp-lk sh-set-all" aria-label="{{ __($words.'.all', ['count' => $band['count']]) }}"><x-site.arrow-end :text="__('pages.songs.all_short', ['count' => $band['count']])" size="18" spaced /></a>
                            </div>
                        </section>
                    @endforeach
                </div>
            </section>
        @endif

        {{-- Every song by letter, each a plain link; the chips and the search narrow it in place (js/public/songbook.js). --}}
        {{-- Fly the Song's card, only while the game is open to everyone (App\Support\Site\FlyPitch). --}}
        @include('site._fly-pitch', ['card' => \App\Support\Site\FlyPitch::card('songs')])
        <section id="every-song" class="s-wrap sh-index" aria-labelledby="every-song-h" data-songbook-index>
            <div class="sh-index-head">
                <div>
                    <p class="pp-eb">{{ __('pages.songs.index_kick') }}</p>
                    <h2 id="every-song-h" class="pp-t">{{ __('pages.songs.index') }}</h2>
                </div>
                <label class="sh-search">
                    <x-site.icon name="search" size="18" />
                    <input type="search" value="{{ $q }}" placeholder="{{ __('pages.songs.index_search') }}" aria-label="{{ __('pages.songs.search_label') }}" autocomplete="off" data-index-search>
                </label>
            </div>
            <div class="sh-filters" role="group" aria-label="{{ __('pages.songs.jump') }}">
                <button type="button" class="pp-chip" data-filter="" aria-pressed="true">{{ __('pages.songs.all_songs') }}<span>{{ $count }}</span></button>
                @foreach ($bands as $band)
                    <button type="button" class="pp-chip s-v{{ $colors[$band['key']] }}" data-filter="{{ $band['key'] }}" aria-pressed="false"><i aria-hidden="true"></i>{{ __($w($band['key']).'.crumb') }}<span>{{ $band['count'] }}</span></button>
                @endforeach
                @if ($others > 0)
                    <button type="button" class="pp-chip" data-filter="other" aria-pressed="false">{{ __('pages.songs.other') }}<span>{{ $others }}</span></button>
                @endif
                <p class="sh-shown" role="status" data-shown data-one="{{ trans_choice('pages.songs.shown', 1, ['count' => 1]) }}" data-many="{{ trans_choice('pages.songs.shown', 2, ['count' => ':count']) }}">{{ trans_choice('pages.songs.shown', $count, ['count' => $count]) }}</p>
            </div>
            <div class="pp-sheet pp-sheet-white sh-list">
            <div class="sh-letters">
                @foreach ($letters as $letter => $entries)
                    <div class="sh-letter" data-letter>
                        <h3 class="pp-t" aria-hidden="true">{{ $letter }}</h3>
                        <ul>
                            @foreach ($entries as $entry)
                                <li data-in="{{ implode(' ', $entry['in']) }}" data-title="{{ $entry['search'] }}" @if ($q !== '' && ! str_contains($entry['search'], mb_strtolower($q))) hidden @endif><a href="{{ $entry['url'] }}" translate="no">{{ $entry['title'] }}</a></li>
                            @endforeach
                        </ul>
                    </div>
                @endforeach
            </div>
            <p class="sh-none" data-none hidden>{{ __('pages.songs.none') }}</p>
            </div>
            {{-- Every part for your voice (App\Support\Pages\VoiceCollections): each voice's page, while it's one. --}}
            @if (($voices ?? []) !== [])
                <p class="sh-pd">{{ __('site.voice_collections.line') }} @foreach ($voices as $voice)<a href="{{ $voice['path'] }}" class="s-lk">{{ $voice['name'] }}</a>@if (! $loop->last), @endif @endforeach</p>
            @endif
            {{-- Where every song here comes from: the public domain roll (App\Support\Pages\PublicDomain), its makers and their dates. --}}
            <p class="sh-pd">{{ __('site.public_domain.hub_line') }} <a href="{{ \App\Support\Pages\PublicDomain::PATH }}" class="s-lk"><x-site.arrow-end :text="__('site.public_domain.hub_link')" size="16" /></a></p>
        </section>

        <x-site.close-band page="songs" :href="\App\Support\Http\Hosts::app('/learn/1-comfortable?ref=songs')" />
    </main>
    <x-site.footer />
@endsection

@section('scripts')
    <script type="module" src="/js/public/mixer.js"></script>
    {{-- The song to try's score (public/_song-score), engraved once the fonts are in. --}}
    <script type="module" src="/js/public/score-soon.js"></script>
    <script type="module" src="/js/public/carols.js"></script>
    <script type="module" src="/js/public/hanukkiah.js"></script>
    <script type="module" src="/js/public/coming-up.js"></script>
    <script type="module" src="/js/public/songbook.js"></script>
@endsection
