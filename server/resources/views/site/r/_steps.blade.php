{{-- Numbered steps on coloured discs (design-rules.md, "Site style": "Numbered steps sit on coloured discs"): each a
     white 16 px card of disc, words and, when it leads somewhere, an arrow. `steps` is a list of
     ['title' => .., 'text' => .., 'url' => ..|null]; the discs take the part colours in order. --}}
<ol class="sr-steps">
    @foreach ($steps as $step)
        <li>
            @if (! empty($step['url']))<a href="{{ $step['url'] }}" class="sr-step">@else<div class="sr-step">@endif
                <span class="sr-disc s-v{{ ($loop->index % 4) + 1 }}" aria-hidden="true">{{ $loop->iteration }}</span>
                <span class="sr-step-words"><b>{{ $step['title'] }}</b>@if (! empty($step['text']))<span>{{ $step['text'] }}</span>@endif</span>
                @if (! empty($step['url']))<span class="sr-arrow" aria-hidden="true">&rarr;</span>@endif
            @if (! empty($step['url']))</a>@else</div>@endif
        </li>
    @endforeach
</ol>
