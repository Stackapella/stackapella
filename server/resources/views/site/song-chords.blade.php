{{-- A song's chord page, /songs/<song>/chords (docs/play-along-plan.md, section 6; ChordPagesController gives $chordPage,
     App\Support\Pages\ChordPages): the song's Easy chords over its words, the key and the capo each instrument suits, the
     shapes for guitar, ukulele or baritone ukulele (js/public/song-chords.js draws them, left-handed too), Play along in
     the app while play_along is on, and Print. Everything the picker changes is here for all three instruments
     (data-for, and each chord's names in data-<instrument>), so the script only shows one and draws the shapes. A song no
     musician has played through yet (playChecked) says so. Words: site.song_chords (ai-marketing's). --}}
@php($s = $chordPage['song'])
@php($instruments = \App\Support\Pages\EasyChords::INSTRUMENTS)
@extends('public.layout', ['title' => \App\Support\Site\SitePages::title($chordPage['metaTitle'])])

@section('arcade')
@endsection

@section('paper', 'paper-songs')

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
    <main class="ch-page" data-chords-page data-instrument="guitar">
        {{-- The top in the golden hour (to practice a song), as its song's page is; then the picker, the shapes and the words, each on a
             sheet over the painting's foot: a wide screen has the words at left and the rest beside them, in view while they scroll
             (web/css/paper-songs.css, ch-). --}}
        <section class="pp-top ch-top" aria-labelledby="page-h">
            <x-site.sky hour="golden" flip at="--fx:10%;--z:1.25;--mx:24%;--my:50%;--mw:44%;--mh:42%;--ma:.86" />
            <div class="ch-words">
                <nav class="s-crumb" aria-label="{{ __('site.song_part.crumb') }}"><a href="/songs">{{ __('site.song_part.songs') }}</a><span aria-hidden="true">/</span><a href="{{ $s['pageUrl'] }}" translate="no">{{ $s['title'] }}</a><span aria-hidden="true">/</span><span aria-current="page">{{ __('site.song_chords.link') }}</span></nav>
                <h1 id="page-h" @class(['sg-long' => mb_strlen($chordPage['heading']) > 30])>{{ \App\Support\Site\Title::last($chordPage['heading']) }}</h1>
                {{-- "Key of A · Capo 2 · G shapes" or "Key of G · No capo", for each instrument; the guitar's shows first. --}}
                @foreach ($instruments as $instrument)
                    <p class="ch-facts" data-for="{{ $instrument }}" @if ($instrument !== 'guitar') hidden @endif translate="no">{{ $chordPage['facts'][$instrument] }}</p>
                @endforeach
                @unless ($chordPage['checked'])
                    <p class="ch-made">{{ __('site.song_chords.made') }}</p>
                @endunless
            </div>

            <div class="ch-body">
                <div class="ch-side">
                    <div class="pp-sheet ch-pick">
                        <div data-chords-tools hidden>
                            <p id="play-h" class="pp-eb">{{ __('site.song_chords.play') }}</p>
                            <div class="pp-switch" role="group" aria-labelledby="play-h">
                                @foreach ($instruments as $instrument)
                                    <button type="button" data-instrument-pick="{{ $instrument }}" aria-pressed="{{ $instrument === 'guitar' ? 'true' : 'false' }}">{{ __('site.song_chords.instruments.'.$instrument) }}</button>
                                @endforeach
                            </div>
                            <label class="ch-left"><input type="checkbox" data-left-handed> {{ __('site.song_chords.left') }}</label>
                        </div>
                        @foreach ($instruments as $instrument)
                            @if ($chordPage['capoLines'][$instrument] !== null)
                                <p class="ch-capo" data-for="{{ $instrument }}" @if ($instrument !== 'guitar') hidden @endif>{{ $chordPage['capoLines'][$instrument] }}</p>
                            @endif
                        @endforeach
                        <div class="ch-go">
                            @if ($chordPage['playAlong'])
                                <a href="{{ $chordPage['apps']['guitar'] }}" class="btn-primary btn-lg" data-chords-app @foreach ($instruments as $instrument) data-app-{{ $instrument }}="{{ $chordPage['apps'][$instrument] }}" @endforeach>{{ __('site.song_chords.app') }} <x-site.icon name="arrow" size="18" /></a>
                            @endif
                            <button type="button" class="btn-secondary btn-lg" data-chords-print hidden>{{ __('site.song_chords.print') }}</button>
                        </div>
                        @if ($chordPage['playAlong'])
                            <p class="ch-app-line">{{ __('site.song_chords.app_line') }}</p>
                        @endif
                    </div>
                    <section class="pp-sheet pp-sheet-white ch-shapes" aria-labelledby="shapes-h">
                        <h2 id="shapes-h" class="pp-t">{{ __('site.song_chords.chords_h') }}</h2>
                        <ul class="ch-grid">
                            @foreach ($chordPage['chords'] as $chord)
                                <li><span class="ch-name" translate="no" @foreach ($instruments as $instrument) data-{{ $instrument }}="{{ $chord['shapes'][$instrument] }}" @endforeach>{{ $chord['shapes']['guitar'] }}</span><span class="ch-box" data-chord-box="{{ $loop->index }}"></span></li>
                            @endforeach
                        </ul>
                    </section>
                </div>
                <section class="pp-sheet pp-sheet-white ch-song" aria-labelledby="words-h">
                    <h2 id="words-h" class="pp-t">{{ __('site.song_chords.words_h') }}</h2>
                    @if ($chordPage['withheld'])
                        <p class="ch-withheld">{{ __('site.song_chords.withheld') }}</p>
                    @else
                        {{-- A word stands in one piece but where a chord changes inside it: a name there with no room takes it from the
                             word, which then has a hyphen (ch-in, the script). A word's last chord may stand over the next word, while
                             that has none (ch-over). --}}
                        <div class="ch-lines">
                            @foreach ($chordPage['lines'] as $line)
                                <p class="ch-line">@foreach ($line as $n => $word)@php($next = $line[$n + 1] ?? null)<span class="ch-word">@foreach ($word as $syllable)<span @class(['ch-syl', 'ch-rest' => $syllable['text'] === '', 'ch-in' => ! $loop->last, 'ch-over' => $loop->last && \App\Support\Pages\ChordPages::standsOver($syllable, $next)])><span class="ch-c" translate="no">@foreach ($syllable['chords'] as $c)<b data-root="{{ $c['root'] }}" data-quality="{{ $c['quality'] }}">{{ $c['name'] }}</b> @endforeach</span>@if ($syllable['text'] === '')<span class="ch-t" aria-hidden="true">·</span>@else<span class="ch-t">{{ $syllable['text'] }}</span>@endif</span>@endforeach</span> @endforeach</p>
                            @endforeach
                        </div>
                    @endif
                    @if ($s['credits'] !== [])
                        <p class="ch-credits">{{ implode(' · ', $s['credits']) }}</p>
                    @endif
                    @if (($forPage = \App\Support\Pages\ChordPages::forPage()) !== null)
                        <p class="ch-for"><a href="{{ $forPage }}" class="pp-lk"><x-site.arrow-end :text="__('site.song_chords.for')" spaced /></a></p>
                    @endif
                </section>
            </div>
        </section>

        {{-- The night the page ends in: Play along while the app offers it (the instrument picked, as the button above), else the song's page. --}}
        @include('site._ending', \App\Support\Pages\ChordPages::ending($chordPage))
    </main>
    <x-site.footer :correct="false" />
    <script type="application/json" data-chords-data>@json($chordPage['script'])</script>
    <script type="module" src="/js/public/song-chords.js"></script>
@endsection
