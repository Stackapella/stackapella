{{-- Fly the Song's public page, /games/fly-the-song (GamePagesController; docs/fly-the-song-launch-page-plan.md), there only
     while the game is open to everyone (fly_song). The game's own pictures do the talking, stills and a clip of real flights
     (web/icons/fly/page/, App\Support\Pages\FlyPage): the hero is a flight with the words on a sheet of the game's paper; how
     it flies, beside a silent clip that plays only when asked; the song's day in four; the fireworks; six songs, each over its
     own land; the harmony; the questions; lesson 1. Its own sheet (css/fly-page.css, .fp-*), so no other page carries a rule
     of it. Words: lang/en/games.php. --}}
@extends('public.layout')

@section('arcade')@endsection

@section('head')
    @include('pages._head')
    <link rel="stylesheet" href="{{ \App\Support\Http\StaticVersions::url((string) config('app.web_path'), '/css/fly-page.css') }}">
    <x-site.json-ld :data="$data" />
@endsection

@section('scripts')
    <script type="module" src="/js/public/fly-page.js"></script>
@endsection

@section('content')
    <x-site.header :app-url="$links['app']" />
    <main class="fp">
        <section class="s-wrap fp-hero" aria-labelledby="page-h">
            <x-site.crumbs :trail="[[__('pages.nav.tools'), '/tools'], [__('games.fly.headline')]]" />
            <div class="fp-scene">
                @include('site._fly-picture', ['name' => 'hero', 'wide' => [1920, 960], 'tall' => [960, 1040], 'alt' => __('games.fly.scene_alt'), 'first' => true])
                <div class="fp-paper">
                    <p class="fp-kick">{{ __('games.fly.eyebrow') }}</p>
                    <h1 id="page-h">{{ __('games.fly.headline') }}</h1>
                    <p class="fp-lead">{{ __('games.fly.lead') }}</p>
                    <a href="{{ $play }}" class="btn-primary btn-lg fp-play" data-fly-play>{{ __('games.fly.play') }}</a>
                    <p class="fp-meta">{{ __('games.fly.meta') }}</p>
                </div>
            </div>
        </section>

        <section class="s-wrap fp-sec fp-how" aria-labelledby="how-h">
            <div class="fp-how-words">
                <h2 id="how-h">{{ __('games.fly.how.headline') }}</h2>
                <ol class="fp-steps">
                    @foreach ($steps as [$step, $body])
                        <li class="s-v{{ $loop->iteration }}"><span class="fp-num" aria-hidden="true">{{ $loop->iteration }}</span><div><h3>{{ $step }}</h3><p>{{ $body }}</p></div></li>
                    @endforeach
                </ol>
            </div>
            {{-- Its start is its own row over the stage, never on the picture; without the script the link opens the file. The whole
                 film, with its sound and its title as the poster, once it's on the site (App\Support\Site\FlyFilm); until then the
                 silent clip. --}}
            @php($film = \App\Support\Site\FlyFilm::film())
            @php($clip = $film ?? ['wide' => \App\Support\Pages\FlyPage::file('clip-wide.mp4'), 'tall' => \App\Support\Pages\FlyPage::file('clip-tall.mp4')])
            <figure id="watch" class="fp-clip" data-fly-clip data-wide="{{ $clip['wide'] }}" data-tall="{{ $clip['tall'] }}" data-label="{{ $film === null ? __('games.fly.clip.label') : __('site.fly_pitch.film_label') }}" @if ($film !== null) data-sound @endif>
                <p class="fp-clip-row"><a href="{{ $clip['wide'] }}" class="btn-secondary" data-fly-watch data-again="{{ __('games.fly.clip.again') }}"><x-site.icon name="play" size="16" /> <span>{{ $film === null ? __('games.fly.clip.watch') : __('site.fly_pitch.film') }}</span></a></p>
                <div class="fp-stage" data-fly-stage>
                    @if ($film === null)
                        @include('site._fly-picture', ['name' => 'clip', 'wide' => [1280, 720], 'tall' => [720, 1280], 'alt' => __('games.fly.clip.alt')])
                    @else
                        <picture>
                            <source media="(max-width: 767px)" srcset="/icons/fly/film-tall.webp" width="540" height="960">
                            <img src="/icons/fly/film-wide.webp" alt="{{ __('games.fly.clip.film_alt') }}" width="960" height="540" loading="lazy" decoding="async">
                        </picture>
                    @endif
                </div>
                <figcaption>{{ $film === null ? __('games.fly.clip.caption', ['seconds' => \App\Support\Pages\FlyPage::CLIP_SECONDS]) : __('games.fly.clip.film_caption') }}</figcaption>
            </figure>
        </section>

        <section class="s-wrap fp-sec" aria-labelledby="day-h">
            <div class="fp-head">
                <h2 id="day-h">{{ __('games.fly.day.headline') }}</h2>
                <p>{{ __('games.fly.day.lead') }}</p>
            </div>
            <ol class="fp-day" tabindex="0" aria-labelledby="day-h">
                @foreach (\App\Support\Pages\FlyPage::HOURS as $hour => $line)
                    <li>
                        @include('site._fly-picture', ['name' => 'day-'.$hour, 'wide' => [640, 800], 'alt' => __('games.fly.day.hours.'.$hour.'.alt')])
                        <p><b>{{ __('games.fly.day.hours.'.$hour.'.name') }}</b> <span lang="en" translate="no">{{ $line }}</span></p>
                    </li>
                @endforeach
            </ol>
        </section>

        <section class="s-wrap fp-end" aria-labelledby="end-h">
            <div class="fp-end-in">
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
            </div>
        </section>

        @if ($songs !== [])
            <section class="s-wrap fp-sec" id="songs" aria-labelledby="songs-h">
                <div class="fp-head">
                    <h2 id="songs-h">{{ __('games.fly.songs.headline') }}</h2>
                    <p>{{ __('games.fly.songs.lead') }}</p>
                </div>
                <ul class="fp-songs" tabindex="0" aria-labelledby="songs-h">
                    @foreach ($songs as $song)
                        <li>
                            @include('site._fly-picture', ['name' => 'song-'.$song['land'], 'wide' => [800, 560], 'alt' => __('games.fly.songs.lands.'.$song['land'].'.alt')])
                            <div class="fp-song">
                                <h3 translate="no">{{ $song['title'] }}</h3>
                                <p>{{ __('games.fly.songs.lands.'.$song['land'].'.name') }} <span aria-hidden="true">·</span> {{ __($song['account'] ? 'games.fly.songs.account' : 'games.fly.songs.open') }}</p>
                                <p class="fp-ways">
                                    <a href="{{ $song['fly'] }}" class="btn-secondary" aria-label="{{ __('games.fly.songs.fly_label', ['song' => $song['title']]) }}">{{ __('games.fly.songs.fly') }}</a>
                                    <a href="{{ $song['url'] }}" class="s-lk" aria-label="{{ __('games.fly.songs.learn_label', ['song' => $song['title']]) }}">{{ __('games.fly.songs.learn') }}</a>
                                </p>
                            </div>
                        </li>
                    @endforeach
                </ul>
                <p class="fp-more">{{ __('games.fly.songs.more') }} <a href="/songs" class="s-lk"><x-site.arrow-end :text="__('games.fly.songs.more_link')" size="16" spaced /></a></p>
            </section>
        @endif

        @if ($harmony !== null)
            <section class="s-wrap fp-sec fp-harmony" aria-labelledby="harmony-h">
                <h2 id="harmony-h">{{ __('games.fly.harmony.headline') }}</h2>
                <div>
                    <p>{{ __('games.fly.harmony.body') }}</p>
                    <p class="fp-ways">
                        <a href="{{ $harmony['fly'] }}" class="btn-secondary">{{ __('games.fly.harmony.fly', ['song' => $harmony['title']]) }}</a>
                        <a href="{{ $harmony['learn'] }}" class="s-lk"><x-site.arrow-end :text="__('games.fly.harmony.learn')" size="16" spaced /></a>
                    </p>
                </div>
            </section>
        @endif

        @include('site.x._faq', ['faq' => $faq, 'label' => __('games.fly.faq_label')])
        @include('site.x._dark-band', ['form' => 'centred', 'id' => 'close-h', 'title' => __('games.fly.close.headline'), 'line' => __('games.fly.close.line'), 'button' => [__('games.fly.close.button'), $links['start']]])
    </main>
    <x-site.footer />
@endsection
