{{-- /songs, the songbook (Hillel's "Songbook page rebuild", 2026-11-11, on his sampler; App\Support\Pages\SongsHub):
     the promise, a search and every collection as a chip, with a song to try beside it, each part switchable; the
     collection in season as a full-width band in its page's look; the other collections as a grid of panels in their
     palettes, each with four songs to play and the way to all of them; then every song A to Z by letter, to filter and
     search in place, every song a plain link (for people and for search). Kept out of the site's navigation (Hillel). --}}
@extends('public.layout', ['title' => \App\Support\Site\SitePages::title($meta['title'])])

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
        <section class="s-wrap s-sh-hero" aria-labelledby="page-h">
            <div>
                <x-site.hub-eyebrow :words="__('pages.site.hub.songs.eyebrow')" :game="__('pages.site.hub.songs.game_eyebrow')" :count="$count" />
                <h1 id="page-h" class="s-hub-h1"><span>{{ __('pages.songs.headline') }}</span> <em class="s-hl-em">{{ __('pages.songs.headline_em') }}</em></h1>
                <p class="s-lede">{{ __('pages.songs.lead') }}</p>
                @if ($rounds !== null)
                    <p class="s-sh-start"><a href="{{ $rounds }}" class="s-lk"><x-site.arrow-end :text="__('pages.songs.start_round')" size="16" /></a></p>
                @endif
            </div>
            {{-- A song to try, on staves (Hillel, 2026-11-18: "at the top of the songs page we show bars, let's show music
                 staff notes by default instead"): its song page's own score card (public/_song-score, js/public/score.js
                 and mixer.js), the whole song to play, a letter at each staff to hear that part alone; its name leads to
                 its page, and Full score opens there. --}}
            @if ($try !== null)
                <div class="s-sh-try s-sh-try-score s-tone-{{ $try['tone'] }}" id="try-mixer" data-player role="group" aria-labelledby="song-mixer-title">
                    <p class="s-sh-try-head"><span class="s-sh-try-k">{{ __('pages.songs.try') }}</span> <a href="{{ $try['url'] }}" class="s-lk" translate="no">{{ $try['title'] }}</a></p>
                    @include('public._song-score', ['line' => $try['line'], 'score' => $try['score'], 'scoreAlt' => $try['alt'], 'fullUrl' => $try['url'].'#song-full-score', 'downloads' => false, 'paged' => true])
                    <p class="s-sh-try-note">{{ __('pages.songs.try_score_note') }}</p>
                </div>
            @endif
        </section>
        {{-- The filter bar (the five pages' kit, piece 3): All and each collection with its count (each a link to its page),
             then the search; one scrolling row on a phone. --}}
        <div class="s-fbar">
            <div class="s-wrap s-fbar-in">
                <ul class="s-sh-chips s-fbar-chips" aria-label="{{ __('pages.songs.jump') }}">
                    <li><a href="#every-song" class="s-sh-chip2 s-fchip is-on" aria-current="true">{{ __('pages.site.courses_all') }}<span>{{ $count }}</span></a></li>
                    @foreach ($bands as $band)
                        <li><a href="{{ $band['path'] }}" class="s-sh-chip2 s-fchip s-tone-{{ $band['key'] }}"><i aria-hidden="true"></i>{{ __($w($band['key']).'.crumb') }}<span>{{ $band['count'] }}</span></a></li>
                    @endforeach
                </ul>
                {{-- Search: the A to Z narrows as you type (js/public/songbook.js); without the script, ?q= does it on the server. --}}
                <form class="s-sh-search s-fbar-search" action="/songs#every-song" method="get" role="search" data-songbook-search>
                    <x-site.icon name="search" size="18" />
                    <input type="search" name="q" value="{{ $q }}" placeholder="{{ __('pages.songs.search_short', ['count' => $count]) }}" data-short="{{ __('pages.songs.search_short', ['count' => $count]) }}" aria-label="{{ __('pages.songs.search_label') }}" autocomplete="off">
                </form>
            </div>
        </div>

        {{-- Coming up (Hillel, 2026-11-12: "have the main songs page automatically highlight which section is coming up
             next"): the festival on now or nearest, as its own card in its collection's tone, and a second as a smaller
             line (App\Support\Pages\Festivals, SongsHub::next). The server shows its own day's; js/public/coming-up.js
             picks again on the visitor's day from every card here, and moves that collection's panel first. --}}
        @if ($next['cards'] !== [])
            <section class="s-wrap s-sh-next" aria-label="{{ __('pages.songs.next.label') }}" data-coming-up @if ($next['pick'] === null) hidden @endif>
                @foreach ($next['cards'] as $i => $card)
                    @include('site._festival-card', ['card' => $card, 'id' => 'next-'.$i, 'class' => 's-tone-'.$card['band'].' s-sh-next-card', 'hidden' => $i !== $next['pick'], 'lamp' => false])
                @endforeach
                @foreach ($next['cards'] as $i => $card)
                    <p class="s-sh-next-also" data-also="{{ $i }}" @if ($i !== $next['also']) hidden @endif>{{ __('pages.songs.next.also') }} <a href="{{ $card['link']['url'] }}" class="s-lk">{{ $card['name'] }}</a>, <span data-when>{{ $card['on'] ? $card['untilLine'] : $card['when'] }}</span></p>
                @endforeach
            </section>
        @endif

        @if ($season !== null)
            @php($words = $w($season['key']))
            <section id="band-{{ $season['key'] }}" class="s-sh-band s-tone s-tone-{{ $season['key'] }} s-sh-season" aria-labelledby="band-{{ $season['key'] }}-h">
                @include('site._xmas-sky')
                <div class="s-sh-band-in">
                    <div class="s-sh-words">
                        <p class="s-sh-kick">
                            <span>{{ __($words.'.crumb') }}</span>
                            <span class="s-sh-chip"><span>{{ __('pages.songs.season') }}</span>@if ($until !== null)<span>{{ __('pages.songs.season_until', ['date' => $until]) }}</span>@endif</span>
                        </p>
                        <h2 id="band-{{ $season['key'] }}-h">{{ __($words.'.headline') }} <em class="s-xserif">{{ __($words.'.headline_em') }}</em></h2>
                        <p class="s-sh-line">{{ __($words.'.lead') }}</p>
                    </div>
                    @include('public._songs-samples', ['songs' => $season['samples']])
                    <a href="{{ $season['path'] }}" class="btn-primary s-sh-all">{{ __($words.'.all', ['count' => $season['count']]) }} <x-site.icon name="arrow" size="18" /></a>
                </div>
            </section>
        @endif

        {{-- The other collections as a grid of panels, each a preview of its page. --}}
        @if ($panels !== [])
            <section class="s-wrap s-sec s-sh-grid-sec" aria-labelledby="collections-h">
                <div class="s-sh-grid-head">
                    <div>
                        <p class="s-kick">{{ __('pages.songs.collections_kick') }}</p>
                        <h2 id="collections-h">{{ __('pages.songs.collections') }} <em class="s-xserif">{{ __('pages.songs.collections_em') }}</em></h2>
                    </div>
                    <div class="s-sh-grid-note">
                        <p>{{ __('pages.songs.collections_note') }}</p>
                        {{-- For choirs, led to from where a director reads (Hillel, 2026-11-12), counted by its place. --}}
                        <p class="s-sh-choirs"><a href="/for/choir-directors?ref=for-choirs-songs" class="s-lk"><x-site.arrow-end :text="__('pages.songs.for_choirs')" size="16" /></a></p>
                    </div>
                </div>
                <div class="s-sh-grid">
                    @foreach ($panels as $band)
                        @php($words = $w($band['key']))
                        <section id="band-{{ $band['key'] }}" class="s-sh-panel s-tone s-tone-{{ $band['key'] }}" aria-labelledby="band-{{ $band['key'] }}-h" data-band="{{ $band['key'] }}" data-order="{{ $band['order'] ?? $loop->index }}">
                            {{-- Its title leads, over one of its songs' featured pictures as quiet atmosphere (Hillel, 2026-11-18: "pick one
                                 song/image from the category page for the main songs page", then "Lets make the phots more of a background
                                 element"; SongsHub::PICTURES), the song named and linked; in place of a drawn motif. --}}
                            @php($pictured = ($band['picture']['picture'] ?? null) !== null)
                            @if ($pictured)
                                <div class="s-sh-pic-wrap">
                                    @include('site._song-picture', ['picture' => $band['picture']['picture'], 'song' => $band['picture'], 'tone' => $band['key'], 'background' => true, 'class' => 's-sh-pic', 'sizes' => '(min-width: 1200px) 592px, (min-width: 900px) 48vw, 240px'])
                                    <a href="{{ $band['picture']['url'] }}" class="s-sh-pic-song" translate="no">{{ $band['picture']['title'] }}</a>
                                </div>
                            @endif
                            <div @class(['s-sh-panel-in', 's-sh-panel-pictured' => $pictured])>
                                <div class="s-sh-panel-top">
                                    <h3 id="band-{{ $band['key'] }}-h">{{ __($words.'.band') }} <em class="s-xserif">{{ __($words.'.band_em') }}</em></h3>
                                    <a href="{{ $band['path'] }}" class="s-sh-panel-all" aria-label="{{ __($words.'.all', ['count' => $band['count']]) }}"><x-site.arrow-end :text="__('pages.songs.all_short', ['count' => $band['count']])" size="16" spaced /></a>
                                </div>
                                <p class="s-sh-line">{{ __($words.'.band_line') }}</p>
                                @include('public._songs-samples', ['songs' => $band['samples']])
                            </div>
                        </section>
                    @endforeach
                </div>
            </section>
        @endif

        {{-- Every song by letter, each a plain link; the chips and the search narrow it in place (js/public/songbook.js). --}}
        {{-- Fly the Song's card, only while the game is open to everyone (App\Support\Site\FlyPitch). --}}
        @include('site._fly-pitch', ['card' => \App\Support\Site\FlyPitch::card('songs')])
        <section id="every-song" class="s-wrap s-sec s-sh-index" aria-labelledby="every-song-h" data-songbook-index>
            <div class="s-sh-index-head">
                <div>
                    <p class="s-kick">{{ __('pages.songs.index_kick') }}</p>
                    <h2 id="every-song-h">{{ __('pages.songs.index') }}</h2>
                </div>
                <label class="s-sh-search s-sh-search-sm">
                    <x-site.icon name="search" size="16" />
                    <input type="search" value="{{ $q }}" placeholder="{{ __('pages.songs.index_search') }}" aria-label="{{ __('pages.songs.search_label') }}" autocomplete="off" data-index-search>
                </label>
            </div>
            <div class="s-sh-filters" role="group" aria-label="{{ __('pages.songs.jump') }}">
                <button type="button" class="s-sh-filter s-fchip" data-filter="" aria-pressed="true">{{ __('pages.songs.all_songs') }}<span>{{ $count }}</span></button>
                @foreach ($bands as $band)
                    <button type="button" class="s-sh-filter s-fchip s-tone-{{ $band['key'] }}" data-filter="{{ $band['key'] }}" aria-pressed="false"><i aria-hidden="true"></i>{{ __($w($band['key']).'.crumb') }}<span>{{ $band['count'] }}</span></button>
                @endforeach
                @if ($others > 0)
                    <button type="button" class="s-sh-filter s-fchip s-tone-other" data-filter="other" aria-pressed="false"><i aria-hidden="true"></i>{{ __('pages.songs.other') }}<span>{{ $others }}</span></button>
                @endif
                <p class="s-sh-shown" role="status" data-shown data-one="{{ trans_choice('pages.songs.shown', 1, ['count' => 1]) }}" data-many="{{ trans_choice('pages.songs.shown', 2, ['count' => ':count']) }}">{{ trans_choice('pages.songs.shown', $count, ['count' => $count]) }}</p>
            </div>
            <div class="s-sh-letters">
                @foreach ($letters as $letter => $entries)
                    <div class="s-sh-letter" data-letter>
                        <h3 class="s-xserif" aria-hidden="true">{{ $letter }}</h3>
                        <ul>
                            @foreach ($entries as $entry)
                                <li data-in="{{ implode(' ', $entry['in']) }}" data-title="{{ $entry['search'] }}" @if ($q !== '' && ! str_contains($entry['search'], mb_strtolower($q))) hidden @endif><a href="{{ $entry['url'] }}"><i class="s-tone-{{ $entry['dot'] }}" aria-hidden="true"></i><span translate="no">{{ $entry['title'] }}</span></a></li>
                            @endforeach
                        </ul>
                    </div>
                @endforeach
            </div>
            <p class="s-sh-none" data-none hidden>{{ __('pages.songs.none') }}</p>
            {{-- Every part for your voice (App\Support\Pages\VoiceCollections): each voice's page, while it's one. --}}
            @if (($voices ?? []) !== [])
                <p class="s-sh-pd">{{ __('site.voice_collections.line') }} @foreach ($voices as $voice)<a href="{{ $voice['path'] }}" class="s-lk">{{ $voice['name'] }}</a>@if (! $loop->last), @endif @endforeach</p>
            @endif
            {{-- Where every song here comes from: the public domain roll (App\Support\Pages\PublicDomain), its makers and their dates. --}}
            <p class="s-sh-pd">{{ __('site.public_domain.hub_line') }} <a href="{{ \App\Support\Pages\PublicDomain::PATH }}" class="s-lk"><x-site.arrow-end :text="__('site.public_domain.hub_link')" size="16" /></a></p>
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
