{{-- One picture of Fly the Song's page (web/icons/fly/page/<name>-wide and -tall, or <name> alone when it has one shape): AVIF,
     else WebP, its space kept by its size, fetched as it comes near unless it's the page's `first`. `wide` and `tall` are
     [width, height]; the tall one is for a phone. --}}
<picture>
    @isset($tall)
        <source media="(max-width: 767px)" type="image/avif" srcset="{{ \App\Support\Pages\FlyPage::file($name.'-tall.avif') }}" width="{{ $tall[0] }}" height="{{ $tall[1] }}">
        <source media="(max-width: 767px)" type="image/webp" srcset="{{ \App\Support\Pages\FlyPage::file($name.'-tall.webp') }}" width="{{ $tall[0] }}" height="{{ $tall[1] }}">
    @endisset
    <source type="image/avif" srcset="{{ \App\Support\Pages\FlyPage::file($name.(isset($tall) ? '-wide' : '').'.avif') }}">
    <img src="{{ \App\Support\Pages\FlyPage::file($name.(isset($tall) ? '-wide' : '').'.webp') }}" width="{{ $wide[0] }}" height="{{ $wide[1] }}" alt="{{ $alt }}" decoding="async" @if ($first ?? false) fetchpriority="high" @else loading="lazy" @endif>
</picture>
