{{-- The valley at night, the painting a public page ends in (css/paper.css, .pp-shore): behind the closing band, a row of it, or alone over
     the foot. `late` names the night's other painting, for who comes to the home page at night (js/public/landing.js). --}}
@props(['late' => false])
<picture class="pp-shore" aria-hidden="true"><source type="image/avif" srcset="/icons/home/night.avif"@if ($late) data-late="/icons/home/late.avif"@endif><img src="/icons/home/night.webp"@if ($late) data-late="/icons/home/late.webp"@endif alt="" width="1440" height="878" loading="lazy" decoding="async"></picture>
