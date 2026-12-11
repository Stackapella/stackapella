{{-- The eyebrow (design-rules.md, "Site style": "Eyebrows: four dots and a label"): four small dots in the part
     colours, then the label. `dots` false gives the label alone (a tool or doc page). --}}
<p class="sr-eyebrow">@if ($dots ?? true)<span class="sr-dots" aria-hidden="true"><b class="s-v1"></b><b class="s-v2"></b><b class="s-v3"></b><b class="s-v4"></b></span>@endif{{ $label }}</p>
