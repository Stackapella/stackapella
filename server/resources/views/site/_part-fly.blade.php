{{-- Fly the Song with this part (App\Support\Templates\FlySong::part), under a part page's player panel: only while fly_song
     is on for everyone, for a part long enough to fly here. A small painting of the game on torn paper, a line in plain words
     and one secondary button; the whole card is its link. One lazy picture of its own size, a phone's or a wide one, and no
     script but the tap's count (js/public/song-part-page.js). Words: site.song_part.fly. --}}
@php($words = \App\Support\Pages\SongPartPage::flyWords($songPart))
<aside class="s-spart-fly" data-part-fly>
    <picture>
        <source media="(max-width: 639px)" type="image/avif" srcset="/icons/fly/part-card-phone.avif" width="124" height="164">
        <source media="(max-width: 639px)" type="image/webp" srcset="/icons/fly/part-card-phone.webp" width="124" height="164">
        <source type="image/avif" srcset="/icons/fly/part-card.avif" width="300" height="190">
        <img src="/icons/fly/part-card.webp" alt="{{ __('site.song_part.fly.alt') }}" width="300" height="190" loading="lazy" decoding="async">
    </picture>
    <div>
        <h2>{{ $words['title'] }}</h2>
        <p>{{ $words['line'] }}</p>
    </div>
    <a href="{{ $songPart['fly']['card'] }}" class="btn-secondary" data-part-fly-go>{{ $words['go'] }}</a>
</aside>
