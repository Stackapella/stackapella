{{-- A song's chord page, /songs/<song>/chords (docs/play-along-plan.md, section 6; ChordPagesController gives $chordPage,
     App\Support\Pages\ChordPages): the song's Easy chords over its words, the key and the capo each instrument suits, the
     shapes for guitar, ukulele or baritone ukulele (js/public/song-chords.js draws them, left-handed too), Play along in
     the app while play_along is on, and Print. Everything the picker changes is here for all three instruments
     (data-for, and each chord's names in data-<instrument>), so the script only shows one and draws the shapes. Indexed
     only once a musician has played the chords through (playChecked). Words: site.song_chords (ai-marketing's). --}}
@php($s = $chordPage['song'])
@php($instruments = \App\Support\Pages\EasyChords::INSTRUMENTS)
@extends('public.layout', ['title' => \App\Support\Site\SitePages::title($chordPage['metaTitle'])])

@section('arcade')
@endsection

@unless ($chordPage['checked'])
    @section('robots')
        <meta name="robots" content="noindex">
    @endsection
@endunless

@section('head')
    <meta name="description" content="{{ $chordPage['description'] }}">
    <meta property="og:site_name" content="{{ __('meta.brand') }}">
    <meta property="og:title" content="{{ $chordPage['metaTitle'] }}">
    <meta property="og:description" content="{{ $chordPage['description'] }}">
    <meta property="og:url" content="{{ $chordPage['canonical'] }}">
    <meta property="og:type" content="music.song">
    <meta property="og:image" content="{{ $image }}">
    <meta name="twitter:card" content="summary_large_image">
    <link rel="canonical" href="{{ $chordPage['canonical'] }}">
    <x-site.json-ld :data="\App\Support\Site\StructuredData::songChords($chordPage, $chordPage['heading'], $chordPage['description'])" />
@endsection

@section('content')
    <x-site.header />
    <main class="s-chords" data-chords-page data-instrument="guitar">
        <section class="s-wrap s-head s-chords-head" aria-labelledby="page-h">
            <nav class="s-crumb" aria-label="{{ __('site.song_part.crumb') }}"><a href="/songs">{{ __('site.song_part.songs') }}</a><span aria-hidden="true">/</span><a href="{{ $s['pageUrl'] }}" translate="no">{{ $s['title'] }}</a><span aria-hidden="true">/</span><span aria-current="page">{{ __('site.song_chords.link') }}</span></nav>
            <h1 id="page-h">{{ $chordPage['heading'] }}</h1>
            {{-- "Key of A · Capo 2 · G shapes" or "Key of G · No capo", for each instrument; the guitar's shows first. --}}
            @foreach ($instruments as $instrument)
                <p class="s-chords-facts" data-for="{{ $instrument }}" @if ($instrument !== 'guitar') hidden @endif translate="no">{{ $chordPage['facts'][$instrument] }}</p>
            @endforeach
            @unless ($chordPage['checked'])
                <p class="s-chords-made">{{ __('site.song_chords.made') }}</p>
            @endunless

            <div class="s-chords-tools" data-chords-tools hidden>
                <div class="s-chords-pick" role="group" aria-labelledby="play-h">
                    <span id="play-h" class="s-kick">{{ __('site.song_chords.play') }}</span>
                    <div class="s-seg2 s-chords-seg">
                        @foreach ($instruments as $instrument)
                            <button type="button" class="s-chords-seg-b" data-instrument-pick="{{ $instrument }}" aria-pressed="{{ $instrument === 'guitar' ? 'true' : 'false' }}">{{ __('site.song_chords.instruments.'.$instrument) }}</button>
                        @endforeach
                    </div>
                    <label class="s-chords-left"><input type="checkbox" data-left-handed> {{ __('site.song_chords.left') }}</label>
                </div>
            </div>
            @foreach ($instruments as $instrument)
                @if ($chordPage['capoLines'][$instrument] !== null)
                    <p class="s-chords-capo" data-for="{{ $instrument }}" @if ($instrument !== 'guitar') hidden @endif>{{ $chordPage['capoLines'][$instrument] }}</p>
                @endif
            @endforeach
            <div class="s-chords-go">
                @if ($chordPage['playAlong'])
                    <a href="{{ $chordPage['apps']['guitar'] }}" class="btn-primary" data-chords-app @foreach ($instruments as $instrument) data-app-{{ $instrument }}="{{ $chordPage['apps'][$instrument] }}" @endforeach>{{ __('site.song_chords.app') }} <x-site.icon name="arrow" size="18" /></a>
                @endif
                <button type="button" class="btn-secondary" data-chords-print hidden>{{ __('site.song_chords.print') }}</button>
                @if ($chordPage['playAlong'])
                    <p class="s-chords-app-line">{{ __('site.song_chords.app_line') }}</p>
                @endif
            </div>
        </section>

        {{-- The shapes, then the words; from 900 px the words at left and the shapes beside them, staying in view. --}}
        <div class="s-wrap s-chords-body">
            <section class="s-chords-shapes" aria-labelledby="shapes-h">
                <h2 id="shapes-h">{{ __('site.song_chords.chords_h') }}</h2>
                <ul class="s-chords-grid">
                    @foreach ($chordPage['chords'] as $chord)
                        <li class="s-chords-card"><span class="s-chords-name" translate="no" @foreach ($instruments as $instrument) data-{{ $instrument }}="{{ $chord['shapes'][$instrument] }}" @endforeach>{{ $chord['shapes']['guitar'] }}</span><span class="s-chords-box" data-chord-box="{{ $loop->index }}"></span></li>
                    @endforeach
                </ul>
            </section>
            <section class="s-chords-words" aria-labelledby="words-h">
                <h2 id="words-h">{{ __('site.song_chords.words_h') }}</h2>
                @if ($chordPage['withheld'])
                    <p class="s-chords-made">{{ __('site.song_chords.withheld') }}</p>
                @else
                    <div class="s-chords-sheet">
                        @foreach ($chordPage['lines'] as $line)
                            <p class="s-chords-line">@foreach ($line as $word)<span class="s-chords-word">@foreach ($word as $syllable)<span @class(['s-chords-syl', 's-chords-rest' => $syllable['text'] === ''])><span class="s-chords-c" translate="no">@foreach ($syllable['chords'] as $c)<b data-root="{{ $c['root'] }}" data-quality="{{ $c['quality'] }}">{{ $c['name'] }}</b> @endforeach</span>@if ($syllable['text'] === '')<span class="s-chords-t" aria-hidden="true">·</span>@else<span class="s-chords-t">{{ $syllable['text'] }}</span>@endif</span>@endforeach</span> @endforeach</p>
                        @endforeach
                    </div>
                @endif
                @if ($s['credits'] !== [])
                    <p class="s-chords-credits">{{ implode(' · ', $s['credits']) }}</p>
                @endif
                @if (($forPage = \App\Support\Pages\ChordPages::forPage()) !== null)
                    <p class="s-chords-link"><a href="{{ $forPage }}" class="s-lk"><x-site.arrow-end :text="__('site.song_chords.for')" spaced /></a></p>
                @endif
            </section>
        </div>
    </main>
    <x-site.footer />
    <script type="application/json" data-chords-data>@json($chordPage['script'])</script>
    <script type="module" src="/js/public/song-chords.js"></script>
@endsection
