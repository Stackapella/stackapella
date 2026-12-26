{{-- The row list (design-rules.md, "Site style"; Hillel's 2026-12 redesigns, C14): rows under a 1.5 px ink rule, each a
     title on the left and its words on the right, split by hairlines, folding to one column on a phone. `rows` is a list
     of ['title', 'body', 'id' (an anchor: the title links to it), 'href' (or the title links there)]; `numbered` puts
     "01" before each title; `list` names the list for a site/r/_search over it; `heading` is each title's tag (h2 when the
     rows are the page's sections, else h3); a row's `picture` (a path without .avif or .webp, 4:3) goes over its words, and its
     `link` ['href', 'words'] after them; `label` names the list for a screen reader; `first` shows only that many rows, with `more` ("Show all") under them
     (js/public/row-search.js; a search still looks through every row, and every row shows without script). --}}
@php($tag = $heading ?? 'h3')
<ol class="sp-rows" @isset($list) data-search-list="{{ $list }}" @endisset @isset($first) data-search-first="{{ (int) $first }}" @endisset @isset($label) aria-label="{{ $label }}" @endisset>
    @foreach ($rows as $row)
        <li @isset($row['id']) id="{{ $row['id'] }}" @endisset @isset($list) data-search-row data-text="{{ mb_strtolower($row['title'].' '.$row['body']) }}" @endisset>
            <{{ $tag }} class="sp-row-title">
                @if ($numbered ?? false)<span class="sp-row-n" aria-hidden="true">{{ sprintf('%02d', $loop->iteration) }}</span>@endif
                @if (isset($row['href']) || isset($row['id']))
                    <a href="{{ $row['href'] ?? '#'.$row['id'] }}">{{ $row['title'] }}</a>
                @else
                    {{ $row['title'] }}
                @endif
            </{{ $tag }}>
            @if (isset($row['picture']) || isset($row['link']))
                <div class="sp-row-more">
                    @isset($row['picture'])
                        <picture>
                            <source type="image/avif" srcset="{{ $row['picture'] }}.avif">
                            <img src="{{ $row['picture'] }}.webp" alt="" width="960" height="720" loading="lazy" decoding="async">
                        </picture>
                    @endisset
                    <p>{{ $row['body'] }}</p>
                    @isset($row['link'])
                        <a href="{{ $row['link']['href'] }}">{{ $row['link']['words'] }}</a>
                    @endisset
                </div>
            @else
                <p>{{ $row['body'] }}</p>
            @endif
        </li>
    @endforeach
</ol>
@if (isset($first, $list, $more) && count($rows) > $first)
    <button type="button" class="sp-rows-more" data-rows-more="{{ $list }}" hidden>{{ $more }}</button>
    @once
        <script type="module" src="/js/public/row-search.js"></script>
    @endonce
@endif
