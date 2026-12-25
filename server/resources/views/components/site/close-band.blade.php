{{-- The five marketing pages' one closing band (docs/marketing-pages-cohesion-plan.md, piece 6; the design direction's
     "Closing band" and "Explore tile"; Hillel, 2026-11-14): one centred block (the rule for a page's closing call to
     action) under a warm stage light: the page's line with its key phrase in colour, Start singing to lesson 1, a caption
     true of what it says, then "Explore Stackapella", the other four pages, each a tile with its bubble, its name and its
     fact, its number bold (App\Support\Site\Explore). `page` is one of Explore::PAGES; `href`
     is the page's way into lesson 1; `funnel` marks the landing's start for its funnel count. The landing passes its
     voice bars in the slot, its button's own words (`start`) and `cue`, what the button adds more quietly ("without an account", so it has no line
     under it). Since Hillel's drawings of 2026-12-24 it's the night the page ends in
     (css/paper.css, .pp-close). A page that isn't one of the five gives its own `words` (title, em, line) and has no ways on; `late`
     swaps in the night's other painting for who comes at night (the home's, js/public/landing.js). --}}
@props(['page' => null, 'href', 'funnel' => false, 'cue' => null, 'start' => null, 'words' => null, 'late' => false, 'heading' => 'close-h'])
@php($words ??= (array) __('pages.site.close.'.$page))
@php($cue ??= $page === 'home' ? null : __('landing.paths.app'))
<section {{ $attributes->class(['s-ink', 's-close', 'pp-close', 'pp-close-only' => $page === null]) }} aria-labelledby="{{ $heading }}">
    <div class="s-wrap s-close-in">
        <x-site.shore :late="$late" />
        <i class="pp-tear pp-tear-up" aria-hidden="true"></i><i class="pp-tear pp-tear-dark" aria-hidden="true"></i>
        {{ $slot }}
        <h2 id="{{ $heading }}" @if ($page !== 'home') style="--fs: {{ \App\Support\Site\Title::fits($words['title'], $words['em']) }}" @endif><span>{{ $words['title'] }}</span> <em class="s-hl-em">{{ $words['em'] }}</em></h2>
        <div class="s-close-act">
            <a href="{{ $href }}" class="btn-primary btn-lg" @if ($funnel) data-funnel-start @endif>@if ($start !== null)<span class="s-close-say">{{ $start }} <small class="s-close-cue">{{ $cue }}</small></span>@else{{ __('pages.site.start') }}@if ($cue !== null) <small class="s-close-cue">{{ $cue }}</small>@endif @endif <x-site.icon name="arrow" size="18" /></a>
            @isset($words['line'])
                <p>{{ $words['line'] }}</p>
            @endisset
        </div>
        @if ($page !== null)
        <nav class="s-explore" aria-labelledby="explore-h">
            <p class="s-explore-h" id="explore-h"><x-site.skin heading :game="__('pages.site.explore.game')" :serious="__('pages.site.explore.title')" /></p>
            <ul>
                @foreach (\App\Support\Site\Explore::ways($page) as $way)
                    <li>
                        <a href="{{ $way['url'] }}" class="s-explore-way s-hub-{{ $way['key'] }}">
                            <span class="s-explore-ic bubble" aria-hidden="true"><x-site.icon :name="$way['icon']" size="16" /></span>
                            <b class="s-explore-name">{{ $way['name'] }}</b>
                            <span class="s-explore-go" aria-hidden="true"><x-site.icon name="arrow" size="16" /></span>
                            <span class="s-explore-hud" aria-hidden="true">{{ $way['readout'] }}</span>
                            <span class="s-explore-fact">{{ $way['before'] }}@if ($way['n'] !== null)<b class="s-n">{{ $way['n'] }}</b>@endif{{ $way['after'] }}</span>
                        </a>
                    </li>
                @endforeach
            </ul>
        </nav>
        @endif
    </div>
</section>
