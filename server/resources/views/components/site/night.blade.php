{{-- The night a page ends in, for a page with an ending of its own words and buttons (css/paper.css, .pp-close; Hillel's drawings, 2026-12-24):
     `title` is the line, its last phrase gold and as large as its longer half allows (App\Support\Site\Title); the slot is what's to press and a word under it. The five
     marketing pages' ending, with its ways on, is components/site/close-band. --}}
@props(['title', 'heading' => 'end-h'])
<section {{ $attributes->class(['s-ink', 's-close', 'pp-close', 'pp-close-only']) }} aria-labelledby="{{ $heading }}">
    <div class="s-close-in">
        <x-site.shore />
        <i class="pp-tear pp-tear-up" aria-hidden="true"></i><i class="pp-tear pp-tear-dark" aria-hidden="true"></i>
        <h2 id="{{ $heading }}" style="--fs: {{ \App\Support\Site\Title::closing((string) $title) }}">{{ \App\Support\Site\Title::red((string) $title, \App\Support\Site\Title::tail((string) $title)) }}</h2>
        <div class="s-close-act">{{ $slot }}</div>
    </div>
</section>
