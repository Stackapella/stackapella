{{-- The one quiet "Coming soon" label (config/site.php decides where it shows). `quiet` says only "Not open", for what the
     site never promises to come (coaching: Hillel, 2026-12-11, "Drop 'soon'"). --}}
@props(['quiet' => false])
<span {{ $attributes->merge(['class' => 's-soon']) }}>{{ $quiet ? __('pages.nav.not_open') : __('pages.nav.coming_soon') }}</span>
