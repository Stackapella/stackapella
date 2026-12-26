{{-- Fly the Song's public page, /fly-the-song on the site (GamePagesController; docs/fly-the-song-launch-page-plan.md), there only
     while the game is open to everyone (fly_song). Hillel's own design (2026-12-23; docs/design-rules.md, "The page's paper, torn
     edges and bands"): the game's paper with the painting torn off at its edges, the three steps and the film; one song as one day
     on violet, its tune drawn under the pictures and played (FlyTune); the fireworks and the songs' lands on night blue; the
     harmony; the questions; lesson 1 on paper again. The pictures are the game's own, stills of real flights
     (web/icons/fly/page/, App\Support\Pages\FlyPage). Its own sheet (css/fly-page.css, .fp-*), so no other page carries a rule
     of it. Words: lang/en/games.php. --}}
@php($film = \App\Support\Site\FlyFilm::film())
@php($clip = $film ?? ['wide' => \App\Support\Pages\FlyPage::file('clip-wide.mp4'), 'tall' => \App\Support\Pages\FlyPage::file('clip-tall.mp4')])
@php($hours = \App\Support\Pages\FlyPage::HOURS)
@php([$runWide, $runTall] = \App\Support\Pages\FlyTune::RUN)
@php([$rowsWide, $rowsTall] = \App\Support\Pages\FlyTune::ROWS)
@extends('public.layout')

@section('arcade')@endsection

@section('head')
    @include('pages._head')
    <link rel="preload" as="font" type="font/woff2" href="/fonts/alegreya-latin-800.woff2" crossorigin>
    <link rel="stylesheet" href="{{ \App\Support\Http\StaticVersions::url((string) config('app.web_path'), '/css/fly-page.css') }}">
    <x-site.json-ld :data="$data" />
@endsection

@section('scripts')
    <script type="module" src="/js/public/fly-page.js"></script>
@endsection

@section('content')
    <x-site.header :app-url="$links['app']" />
    <main class="fp">
        <section class="fp-top" aria-labelledby="page-h">
            <div class="fp-top-words">
                <x-site.crumbs :trail="[[__('pages.nav.tools'), '/tools'], [__('games.fly.headline')]]" />
                <h1 id="page-h">{{ __('games.fly.headline') }}</h1>
                <p class="fp-lead">{{ __('games.fly.lead') }}</p>
                <a href="{{ $play }}" class="fp-btn fp-btn-ink fp-play" data-fly-play>{{ __('games.fly.play') }}</a>
                <p class="fp-meta">{{ __('games.fly.meta') }}</p>
            </div>
            @include('site._fly-picture', ['name' => 'hero', 'wide' => [1920, 960], 'tall' => [960, 1040], 'alt' => __('games.fly.scene_alt'), 'first' => true])
        </section>

        <section class="fp-paper" aria-labelledby="how-h">
            <div class="s-wrap fp-how">
                <div>
                    <h2 id="how-h">{{ __('games.fly.how.headline') }}</h2>
                    <ol class="fp-steps">
                        @foreach ($steps as [$step, $body])
                            <li><span class="fp-num" aria-hidden="true">{{ $loop->iteration }}</span><div><h3>{{ $step }}</h3><p>{{ $body }}</p></div></li>
                        @endforeach
                    </ol>
                </div>
                {{-- The whole film, with its sound, once it's on the site (App\Support\Site\FlyFilm); until then the silent clip.
                     Without the script the button opens the file. --}}
                <figure id="watch" class="fp-clip" data-fly-clip data-wide="{{ $clip['wide'] }}" data-tall="{{ $clip['tall'] }}" data-label="{{ $film === null ? __('games.fly.clip.label') : __('site.fly_pitch.film_label') }}" @if ($film !== null) data-sound @endif>
                    <div class="fp-stage" data-fly-stage>
                        @if ($film === null)
                            @include('site._fly-picture', ['name' => 'clip', 'wide' => [1280, 720], 'tall' => [720, 1280], 'alt' => __('games.fly.clip.alt')])
                        @else
                            <picture>
                                <source media="(max-width: 767px)" srcset="/icons/fly/film-tall.webp" width="540" height="960">
                                <img src="/icons/fly/film-wide.webp" alt="{{ __('games.fly.clip.film_alt') }}" width="960" height="540" loading="lazy" decoding="async">
                            </picture>
                        @endif
                        <a href="{{ $clip['wide'] }}" class="fp-btn fp-btn-ink fp-watch" data-fly-watch data-again="{{ __('games.fly.clip.again') }}"><i class="fp-sign" aria-hidden="true"></i> <span>{{ $film === null ? __('games.fly.clip.watch') : __('site.fly_pitch.film') }}</span></a>
                    </div>
                    <figcaption>{{ $film === null ? __('games.fly.clip.caption', ['seconds' => \App\Support\Pages\FlyPage::CLIP_SECONDS]) : __('games.fly.clip.film_caption') }}</figcaption>
                </figure>
            </div>
        </section>

        <section class="fp-day" aria-labelledby="day-h" @if ($tune !== null) data-fly-verse="{{ json_encode($tune->sound(), JSON_THROW_ON_ERROR) }}" @endif>
            <div class="s-wrap">
                <div class="fp-day-head">
                    <div>
                        <h2 id="day-h">{{ __('games.fly.day.headline') }}</h2>
                        <p>{{ __('games.fly.day.lead') }}</p>
                    </div>
                    @if ($tune !== null)
                        <button type="button" class="fp-btn fp-btn-paper fp-hear" data-sounds data-verse-play data-stop="{{ __('games.fly.day.stop') }}" data-again="{{ __('games.fly.day.again') }}" hidden><i class="fp-sign" aria-hidden="true"></i> <span data-verse-word>{{ __('games.fly.day.play') }}</span></button>
                    @endif
                </div>
                <div class="fp-scroll" tabindex="0" role="group" aria-labelledby="day-h" data-verse-scroll>
                    <div class="fp-run">
                        <ol>
                            @foreach ($hours as $hour => $line)
                                <li data-verse-line>
                                    @include('site._fly-picture', ['name' => 'day-'.$hour, 'wide' => [640, 800], 'alt' => __('games.fly.day.hours.'.$hour.'.alt')])
                                    <p><b>{{ __('games.fly.day.hours.'.$hour.'.name') }}</b> <span lang="en" translate="no">{{ $line }}</span></p>
                                </li>
                            @endforeach
                        </ol>
                        @if ($tune !== null)
                            @php($run = $tune->run())
                            {{-- The tune itself, each line of it under its own picture: what the plane flies along while the verse plays. --}}
                            <div class="fp-line" aria-hidden="true">
                                <svg viewBox="0 0 {{ $runWide }} {{ $runTall }}" width="{{ $runWide }}" height="{{ $runTall }}" focusable="false">
                                    <defs><clipPath id="fp-flown"><rect width="0" height="{{ $runTall }}" data-verse-flown /></clipPath></defs>
                                    <g id="fp-tune">
                                        @foreach ($run['rings'] as [$x, $y])<circle class="fp-tune-ring" cx="{{ $x }}" cy="{{ $y }}" r="9" />@endforeach

                                        <path class="fp-tune-line" d="{{ $run['line'] }}" data-verse-path />
                                    </g>
                                    <use href="#fp-tune" class="fp-flown" clip-path="url(#fp-flown)" />
                                    <g class="fp-plane" data-verse-plane transform="translate(14 {{ $run['rings'][0][1] }})">@include('site._fly-plane')</g>
                                </svg>
                            </div>
                        @endif
                    </div>
                </div>
            </div>
        </section>

        <div class="fp-night">
            <section class="fp-end" aria-labelledby="end-h">
                @include('site._fly-picture', ['name' => 'end', 'wide' => [1400, 1050], 'tall' => [960, 1040], 'alt' => __('games.fly.end.alt')])
                <div class="fp-end-words">
                    <h2 id="end-h">{{ __('games.fly.end.headline') }}</h2>
                    <p>{{ __('games.fly.end.body') }}</p>
                    <ul>
                        @foreach ([...['watch', 'line'], ...($sharing ? ['share'] : [])] as $way)
                            <li><b>{{ __('games.fly.end.'.$way.'.0') }}</b> {{ __('games.fly.end.'.$way.'.1') }}</li>
                        @endforeach
                    </ul>
                </div>
            </section>

            @if ($songs !== [])
                <section class="s-wrap fp-lands" id="songs" aria-labelledby="songs-h">
                    <h2 id="songs-h">{{ __('games.fly.songs.headline') }}</h2>
                    <p>{{ __('games.fly.songs.lead') }}</p>
                    <ul class="fp-songs">
                        @foreach ($songs as $song)
                            <li>
                                @include('site._fly-picture', ['name' => 'song-'.$song['land'], 'wide' => [800, 560], 'alt' => __('games.fly.songs.lands.'.$song['land'].'.alt')])
                                <h3 translate="no">{{ $song['title'] }}</h3>
                                <p>{{ __('games.fly.songs.lands.'.$song['land'].'.name') }}<br>{{ __($song['account'] ? 'games.fly.songs.account' : 'games.fly.songs.open') }}</p>
                                <p class="fp-ways">
                                    <a href="{{ $song['fly'] }}" class="fp-btn fp-btn-paper" aria-label="{{ __('games.fly.songs.fly_label', ['song' => $song['title']]) }}">{{ __('games.fly.songs.fly') }}</a>
                                    <a href="{{ $song['url'] }}" class="fp-link" aria-label="{{ __('games.fly.songs.learn_label', ['song' => $song['title']]) }}">{{ __('games.fly.songs.learn') }}</a>
                                </p>
                            </li>
                        @endforeach
                    </ul>
                    <p class="fp-more">{{ __('games.fly.songs.more') }} <a href="/songs" class="fp-link">{{ __('games.fly.songs.more_link') }}</a></p>
                </section>
            @endif
        </div>

        @if ($harmony !== null)
            <section class="s-wrap fp-harmony" aria-labelledby="harmony-h" data-fly-harmony>
                <div class="fp-harmony-words">
                    <h2 id="harmony-h">{{ __('games.fly.harmony.headline') }}</h2>
                    <p>{{ __('games.fly.harmony.body') }}</p>
                    @foreach ($harmony['parts'] as $part => $ways)
                        <p class="fp-ways" data-part="{{ $part }}" @if (! $loop->first) hidden @endif>
                            <a href="{{ $ways['fly'] }}" class="fp-btn fp-btn-theme">{{ __('games.fly.harmony.parts.'.$part.'.fly', ['song' => $harmony['title']]) }}</a>
                            <a href="{{ $ways['learn'] }}" class="fp-link">{{ __('games.fly.harmony.parts.'.$part.'.learn') }}</a>
                        </p>
                    @endforeach
                </div>
                <div>
                    <div class="fp-pick" role="group" aria-label="{{ __('games.fly.harmony.pick') }}" data-harmony-pick hidden>
                        @foreach (array_keys($harmony['parts']) as $part)
                            <button type="button" data-pick="{{ $part }}" aria-pressed="{{ $loop->first ? 'true' : 'false' }}">{{ __('games.fly.harmony.parts.'.$part.'.name') }}</button>
                        @endforeach
                    </div>
                    <div class="fp-rows" role="img" aria-label="{{ __('games.fly.harmony.drawing', ['song' => $harmony['title']]) }}">
                        <div class="fp-names">
                            @foreach ($harmony['rows'] as $part => $row)
                                <span style="top: {{ $row['at'] }}%">{{ $part === $harmony['tune'] ? __('games.fly.harmony.tune') : __('games.fly.harmony.parts.'.$part.'.name') }}</span>
                            @endforeach
                        </div>
                        <svg viewBox="0 0 {{ $rowsWide }} {{ $rowsTall }}" width="{{ $rowsWide }}" height="{{ $rowsTall }}" focusable="false">
                            @foreach ($harmony['rows'] as $part => $row)
                                <g class="fp-row fp-row-{{ $loop->iteration }}" data-row="{{ $part }}" @if ($part === array_key_first($harmony['parts'])) data-chosen @endif>
                                    @foreach ($row['bars'] as [$x, $y, $long])<rect x="{{ $x }}" y="{{ $y - 4 }}" width="{{ $long }}" height="8" rx="4" />@endforeach

                                    @if ($part !== $harmony['tune'])
                                        <g>@foreach ($row['rings'] as [$x, $y])<circle cx="{{ $x }}" cy="{{ $y }}" r="8" />@endforeach<path d="{{ $row['line'] }}" /></g>
                                    @endif
                                </g>
                            @endforeach
                        </svg>
                        <p lang="en" translate="no">{{ $harmony['words'] }}</p>
                    </div>
                </div>
            </section>
        @endif

        @include('site.x._faq', ['faq' => $faq, 'label' => __('games.fly.faq_label'), 'open' => true])

        <section class="fp-paper" aria-labelledby="close-h">
            <div class="s-wrap fp-close">
                <div>
                    <h2 id="close-h">{{ __('games.fly.close.headline') }}</h2>
                    <p>{{ __('games.fly.close.line') }}</p>
                    <a href="{{ $links['start'] }}" class="fp-btn fp-btn-ink">{{ __('games.fly.close.button') }}</a>
                </div>
                <svg viewBox="0 0 460 236" width="460" height="236" aria-hidden="true" focusable="false">
                    <circle cx="300" cy="118" r="88" fill="none" stroke="#5b3cc4" stroke-width="20" />
                    <path d="M10 206C70 206 84 168 130 164S214 176 270 128" fill="none" stroke="#e2432f" stroke-width="9" stroke-linecap="round" />
                    <g transform="translate(318 112) rotate(-14) scale(4.4)">@include('site._fly-plane')</g>
                </svg>
            </div>
        </section>
    </main>
    <x-site.footer />
@endsection
