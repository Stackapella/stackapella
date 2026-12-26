{{-- Fly the Song's card, one component for every page that carries it (App\Support\Site\FlyPitch): `card` is what it says, null
     while the game isn't open to everyone, and then this prints nothing. A painting of the game's own land torn across the page,
     with one paper slip on it (under it on a narrow screen). The first line of Twinkle flies over it, seen as the game is, from
     behind the plane (js/public/fly-pitch.js, fetched by fly-pitch-soon.js once it's nearly in view). Its size is held from the start, so nothing moves.
     `pitchHome` for the home page, whose words are larger. Its `form` is one of three (FlyPitch::FORMS): the band, the band turned round, or a
     paper ticket: the page's own sheet with the words, and the flight beside them as a postcard; `pictureFirst` puts the postcard at the left. --}}
@if ($card !== null)
@php($ticket = $card['form'] === 'ticket')
<aside @class(['fly-pitch', 'fly-pitch-home' => $pitchHome ?? false, 'fly-pitch-turned' => $card['form'] === 'mirror', 'fly-pitch-ticket pp-sheet' => $ticket, 'fly-pitch-first' => $ticket && ($pictureFirst ?? false)]) aria-labelledby="fly-pitch-h" data-fly-pitch="{{ $card['family'] }}">
    <link rel="stylesheet" href="{{ \App\Support\Http\StaticVersions::url((string) config('app.web_path'), '/css/fly-pitch.css') }}">
    <div class="fly-pitch-pic" data-fly-pitch-pic>
        <picture>
            <source media="(max-width: 767px)" type="image/avif" srcset="/icons/fly/pitch-tall.avif">
            <source media="(max-width: 767px)" srcset="/icons/fly/pitch-tall.webp">
            <source type="image/avif" srcset="/icons/fly/pitch-wide.avif">
            <img src="/icons/fly/pitch-wide.webp" alt="{{ __('site.fly_pitch.alt') }}" width="1600" height="655" loading="lazy" decoding="async">
        </picture>
        <canvas data-fly-pitch-canvas aria-hidden="true"></canvas>
        <p class="fly-pitch-sung" aria-hidden="true">@foreach (explode(' ', __('site.fly_pitch.sung')) as $word)<span data-fly-pitch-word="{{ $word }}">{{ $word }}</span> @endforeach</p>
        <button type="button" class="fly-pitch-pause" data-fly-pitch-pause aria-label="{{ __('site.fly_pitch.pause') }}" hidden><x-site.icon name="pause" size="16" /></button>
    </div>
    <div class="fly-pitch-hold">
        <div @class(['fly-pitch-slip', 'pp-sheet pp-day' => ! $ticket]) data-fly-pitch-slip>
            <p class="fly-pitch-name"><b>{{ __('site.fly_pitch.name') }}</b> <span>{{ __('site.fly_pitch.kind') }}</span></p>
            <h2 id="fly-pitch-h">{{ $card['title'] }}</h2>
            <p class="fly-pitch-line"><span>{{ __('site.fly_pitch.higher') }}</span> <span>{{ __('site.fly_pitch.lower') }}</span></p>
            <a href="{{ $card['url'] }}" class="fly-pitch-go" data-fly-pitch-go>
                <span class="fly-pitch-ring" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M22 2 1 11l7.2 3.4z" fill="#fffaf0"/><path d="M22 2 9.4 14.8 13 22z" fill="#efe4cf"/><path d="M22 2 8.2 14.4l.6 5 2.4-3.3z" fill="#d5c4a8"/><path d="M1 11l4.2-1.8 2.2 2.3-1.7 1.7zM13 22l-1.7-3.5 1.6-2 2.3.6z" fill="#c43a26"/><path d="M22 2 1 11l7.2 3.4L8.8 19.4l2.4-3L13 22z" fill="none" stroke="#3a2b28" stroke-width="1.1" stroke-linejoin="round"/></svg></span>
                <span><b>{{ __('site.fly_pitch.go') }}</b> <small>{{ __('site.fly_pitch.go_small') }}</small></span>
            </a>
        </div>
    </div>
    <script type="module" src="/js/public/fly-pitch-soon.js"></script>
</aside>
@endif
