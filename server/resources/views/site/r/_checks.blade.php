{{-- The check list (design-rules.md, "Site style"; Hillel's 2026-12 redesigns, C10): short lines, each after a check in
     the accent (or the colour of the part the list sits in), things the app does now. `items` is a list of strings. --}}
<ul class="sp-checks">
    @foreach ($items as $item)
        <li><x-site.icon name="check" size="16" />{{ $item }}</li>
    @endforeach
</ul>
