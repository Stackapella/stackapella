{{-- What you sang, as the app draws it: the red trail of a real voice through the song's own notes, each word where it's sung, from the mic at its
     start (App\Support\Pages\LineLanes::trail; css/paper-kit.css, .ln-trail). Red is always a real voice; blocks are a guide's or the AI's. `notes`:
     a part's, as LineLanes gives them; a short note's word stands over the line, clear of its neighbors'; `on`: the line goes on to the edge. A picture: what stands round it says it. --}}
@props(['notes', 'on' => false])
<span {{ $attributes->class(['ln-trail']) }} aria-hidden="true" translate="no">
    <span class="ln-mic"><x-site.icon name="mic" size="16" /></span>
    <span class="ln-trail-in"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="{{ \App\Support\Pages\LineLanes::trail($notes, on: $on) }}" /></svg>@foreach ($notes as $note)@if ($note['word'] !== '')<i @if ($note['length'] < 0.6 && $note['y'] >= 0.55) class="is-up" @endif style="--x:{{ round($note['x'] + $note['w'] / 2, 2) }}%;--y:{{ round(14 + $note['y'] * 34, 1) }}%">{{ $note['word'] }}</i>@endif @endforeach</span>
</span>
