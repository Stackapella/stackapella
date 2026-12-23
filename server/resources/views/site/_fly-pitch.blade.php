{{-- Fly the Song's card, one component for every page that carries it (App\Support\Site\FlyPitch): `card` is what it says, null
     while the game isn't open to everyone, and then this prints nothing. `pitchWrap` false where the page's own column holds it;
     `pitchHome` for the home page's larger one, which offers the whole film too. The still is the loop's own first frame; the loop
     (js/public/fly-pitch.js) is fetched only once the card is nearly in view and the page has finished its own work. --}}
@if ($card !== null)
<aside @class(['fly-pitch', 's-wrap' => ($pitchWrap ?? true) && ! ($pitchHome ?? false), 'fly-pitch-home' => $pitchHome ?? false]) aria-labelledby="fly-pitch-h" data-fly-pitch="{{ $card['family'] }}" @if ($card['loop'] !== null) data-loop="{{ $card['loop'] }}" @endif>
    <link rel="stylesheet" href="{{ \App\Support\Http\StaticVersions::url((string) config('app.web_path'), '/css/fly-pitch.css') }}">
    <div class="fly-pitch-card">
        <div class="fly-pitch-pic" data-fly-pitch-pic>
            <picture>
                <source type="image/avif" srcset="/icons/fly/pitch.avif">
                <img src="/icons/fly/pitch.webp" alt="{{ __('site.fly_pitch.alt') }}" width="640" height="480" loading="lazy" decoding="async">
            </picture>
            @if ($card['loop'] !== null)
                <button type="button" class="fly-pitch-pause" data-fly-pitch-pause aria-label="{{ __('site.fly_pitch.pause') }}" hidden><x-site.icon name="pause" size="16" /></button>
            @endif
        </div>
        <div class="fly-pitch-words">
            <h2 id="fly-pitch-h"@if ($pitchHome ?? false) class="lnf-h2"@endif>{{ $card['title'] }}</h2>
            <p>{{ $card['line'] }}</p>
            <div class="fly-pitch-ways">
                <a href="{{ $card['url'] }}" class="fly-pitch-go" data-fly-pitch-go>{{ $card['go'] }}</a>
                @if (($pitchHome ?? false) && $card['film'] !== null)
                    <a href="{{ $card['film']['wide'] }}" class="fly-pitch-film" data-fly-pitch-film data-tall="{{ $card['film']['tall'] }}" data-label="{{ __('site.fly_pitch.film_label') }}"><x-site.icon name="play" size="16" /> {{ __('site.fly_pitch.film') }}</a>
                @endif
            </div>
        </div>
    </div>
    <script type="module" src="/js/public/fly-pitch.js"></script>
</aside>
@endif
