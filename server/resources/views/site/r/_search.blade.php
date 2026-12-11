{{-- The row search (design-rules.md, "Site style"; Hillel's 2026-12 redesigns, C26): a field over a list of rows on this
     page (site/r/_rows with the same `list`), which shows only the rows holding every word typed, says how many show,
     and says `empty` when none do (js/public/row-search.js; nothing reloads, nothing is kept). It stays at the top as the
     list scrolls under it. `list` names the list; `label` is the field's name for a screen reader; `placeholder` an
     example; `count` the shown count in plural forms ({0} ...|{1} ...|[2,*] ... with :count). --}}
<div class="sp-search" data-row-search="{{ $list }}">
    <label class="sp-search-field">
        <span class="sr-only">{{ $label }}</span>
        <x-site.icon name="search" size="16" />
        <input type="search" data-row-search-input placeholder="{{ $placeholder ?? '' }}" autocomplete="off" enterkeyhint="search">
    </label>
    <p class="sp-search-count" data-row-search-count data-words="{{ $count }}" aria-live="polite" hidden></p>
</div>
<p class="sp-search-empty" data-row-search-empty="{{ $list }}" hidden>{{ $empty }}</p>
@once
    <script type="module" src="/js/public/row-search.js"></script>
@endonce
