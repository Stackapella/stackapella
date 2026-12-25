{{-- Feature cards: each its name and one line, with the quiet label while it's coming; `arrow` ends each with one. --}}
<ul class="s-cards">
    @foreach ($cards as $card)
        <li>
            <a href="{{ $card['url'] }}" class="s-card">
                <b>{{ $card['name'] }}</b>
                @if ($card['soon'])
                    <x-site.soon :quiet="$card['url'] === '/features/coaching'" />
                @endif
                <span>{{ $card['summary'] }}</span>
                @if ($arrow ?? false)<x-site.icon name="arrow" size="18" />@endif
            </a>
        </li>
    @endforeach
</ul>
