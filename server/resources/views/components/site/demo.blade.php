{{-- The shared demo slot (docs/demo-pages-plan.md, "Shared rules"; docs/design-rules.md, "Pictures and
     demos"): a live demo on an audience or feature page, built from the app's own code. One big start
     (PRESS START in the game skin) as its own row above a 16:9 stage showing the demo's still first frame
     under a veil, and a caption under it: the start never covers the preview (Hillel, 2026-12-01). Nothing
     loads before the tap: the start loads the demo's module (`src`, under /js/public/demos/) and calls its
     mount(stage); `fit` 'content' lets a demo with its own height (the four-voice mixer) set the stage's,
     instead of 16:9; while it loads the button says so and can't be pressed again. Wired by
     js/public/demo-slot.js. `sheet` lays the stage on a sheet of paper (css/paper-kit.css); the `note` slot is a promise on lilac paper (what the mic does
     with your voice): under the caption, never between the start and the stage; on a computer css/paper-for.css sets it under the start,
     with the stage beside them both. --}}
@props(['src', 'caption', 'start', 'label', 'fit' => 'wide', 'sheet' => false, 'note' => null])
<figure @class(['s-demo', 's-demo-fit' => $fit === 'content']) data-demo-src="{{ $src }}" data-state="idle" data-failed="{{ __('pages.site.demo_failed') }}">
    <button type="button" class="s-demo-start" data-sounds data-demo-start>
        <span class="s-demo-start-icon" aria-hidden="true"></span>
        <span class="s-demo-start-go"><x-site.skin :game="__('pages.site.demo_press_start')" :serious="$start" /></span>
        <span class="s-demo-start-wait" aria-hidden="true">{{ __('pages.site.demo_loading') }}</span>
    </button>
    <div @class(['s-demo-stage', 'pp-sheet pp-sheet-white' => $sheet]) data-demo-stage aria-label="{{ $label }}" role="group">
        <div class="s-demo-frame" data-demo-frame>{{ $slot }}</div>
    </div>
    <figcaption class="s-demo-caption" data-demo-caption>{{ $caption }}</figcaption>
    @if ($note !== null)
        <p class="s-note-private pp-sheet pp-sheet-lilac">{{ $note }}</p>
    @endif
</figure>
<script type="module" src="/js/public/demo-slot.js"></script>
