{{-- Chips (design-rules.md, "Site style"; Hillel's 2026-12 redesigns, C12): small pills in a wrapping row, each a link,
     with a download mark for a file or a coloured dot before it. `chips` is a list of ['label', 'href', 'download'
     (true for a file), 'dot' (a part number, 1 to 4)]; `label` names the row for a screen reader. --}}
<ul class="sp-chips" @isset($label) aria-label="{{ $label }}" @endisset>
    @foreach ($chips as $chip)
        <li>
            <a href="{{ $chip['href'] }}" class="sp-chip" @if ($chip['download'] ?? false) download @endif>
                @if ($chip['download'] ?? false)<x-site.icon name="download" size="13" />@endif
                @isset($chip['dot'])<i class="sp-chip-dot sp-dot-{{ $chip['dot'] }}" aria-hidden="true"></i>@endisset
                {{ $chip['label'] }}
            </a>
        </li>
    @endforeach
</ul>
