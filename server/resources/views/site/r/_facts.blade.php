{{-- The key facts (design-rules.md, "Site style"; Hillel's 2026-12 redesigns, C30): label over value, in two columns
     that fold to one, each under a hairline. `facts` maps each label to its value (a string, or HtmlString for one
     with a link), read from data by the controller, never typed into the page. --}}
<dl class="sp-facts">
    @foreach ($facts as $label => $value)
        <div><dt>{{ $label }}</dt><dd>{{ $value }}</dd></div>
    @endforeach
</dl>
