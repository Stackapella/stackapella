{{-- A song at a glance: its tune's first bars with their words, and the other voices' own notes under it as slim bars (App\Support\Pages\LineLanes gives
     `song`; css/paper-kit.css, .ln-tile). A picture: the song's name stands beside it. --}}
@props(['song'])
<span {{ $attributes->class(['ln-tile']) }} aria-hidden="true" translate="no">
    @foreach ($song['parts'] as $part)
        @if ($loop->first)
            <span class="ln-lane s-v{{ $part['color'] }}"><span class="ln-notes"><span class="ln-page">@foreach ($part['notes'] as $note)<i style="--x:{{ $note['x'] }}%;--w:{{ $note['w'] }}%;--y:{{ $note['y'] }}">{{ \App\Support\Pages\LineLanes::fits($note['word'], $note['length'] * 1.4) ? $note['word'] : '' }}</i>@endforeach</span></span></span>
        @else
            <span class="ln-slim s-v{{ $part['color'] }}">@foreach ($part['notes'] as $note)<i style="--x:{{ $note['x'] }}%;--w:{{ $note['w'] }}%"></i>@endforeach</span>
        @endif
    @endforeach
</span>
