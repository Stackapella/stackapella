{{-- The link-row grid (design-rules.md, "Site style"; Hillel's 2026-12 redesigns, C11): rows in columns that fold on their
     own, each a link split from the next by a hairline: its name in 700, optional words beside it, an optional small
     tag (a file's kind), and "→" in the arrow grey, or a download mark for a file. `links` is a list of ['label',
     'href', 'text' (optional), 'tag' (optional), 'download' (true for a file)]; `columns` (2 or 3) for a
     grid across the page; without it, as many columns as fit (two in a split section's right side). The row turns rust on hover. --}}
<ul @class(['sp-links', 'sp-links-'.($columns ?? 0) => isset($columns)])>
    @foreach ($links as $link)
        <li>
            <a href="{{ $link['href'] }}" @if ($link['download'] ?? false) download @endif>
                <b>{{ $link['label'] }}</b>
                @isset($link['text'])<span class="sp-links-text">{{ $link['text'] }}</span>@endisset
                {{-- The tag and the mark stay together at the row's end. --}}
                <span class="sp-links-end">
                    @isset($link['tag'])<span class="sp-links-tag">{{ $link['tag'] }}</span>@endisset
                    @if ($link['download'] ?? false)
                        <span class="sp-links-mark" aria-hidden="true"><x-site.icon name="download" size="14" /></span>
                    @else
                        <span class="sp-links-mark" aria-hidden="true">&rarr;</span>
                    @endif
                </span>
            </a>
        </li>
    @endforeach
</ul>
