{{-- A line of a song as it's heard, drawn still: a lane a voice, its words on its notes, all of it the arrangement's own (App\Support\Pages\LineLanes
     gives `song`; css/paper-kit.css, "a line of a song as lanes"). `you` is the voice you sing: its lane is ringed. `now` is where the song
     stands, in beats: a red line through every lane there, and a gold ring on your note (or the first voice's) that begins at it. `roles` says under each name
     what the voice does; `bare` leaves only its letter. By voice: `names` in place of the voice's own, `whose` it is, `subs` a small line under it, `tags`
     its mark ("AI"), `full` the marks that are filled. `trail` is the voice drawn as a real one, its red line (components/site/voice-trail). A picture, so it's said once, in `label`. --}}
@props(['song', 'label', 'you' => null, 'now' => null, 'roles' => false, 'bare' => false, 'names' => [], 'whose' => [], 'subs' => [], 'tags' => [], 'full' => [], 'trail' => null, 'keep' => null])
@php($ringed = $you ?? ($song['parts'][0]['key'] ?? null))
<div {{ $attributes->class(['ln-lanes', 'ln-still', 'ln-bare' => $bare]) }} role="img" aria-label="{{ $label }}" translate="no">
    @foreach ($song['parts'] as $part)
        @continue($keep !== null && ! in_array($part['key'], $keep, true))
        @php($name = $names[$part['key']] ?? $part['name'])
        <div @class(['ln-lane', 's-v'.$part['color'], 's-is-you' => $part['key'] === $you])>
            <span class="ln-name"><span class="ln-disc">{{ mb_substr($name, 0, 1) }}</span>@unless ($bare)<span class="ln-who">{{ $name }}@isset($whose[$part['key']])<span class="ln-whose">· {{ $whose[$part['key']] }}</span>@endisset @isset($subs[$part['key']])<small>{{ $subs[$part['key']] }}</small>@endisset @if ($roles && \Illuminate\Support\Facades\Lang::has('pages.landing.hero.roles.'.$part['key']))<small>{{ __('pages.landing.hero.roles.'.$part['key']) }}</small>@endif</span>@isset($tags[$part['key']])<span @class(['ln-tag', 'ln-tag-full' => in_array($part['key'], $full, true)])>{{ $tags[$part['key']] }}</span>@endisset @endunless</span>
            @if ($trail === $part['key'])
            <x-site.voice-trail :notes="$part['notes']" />
            @else
            <span class="ln-notes"><span class="ln-page">@foreach ($part['notes'] as $note)<i @if ($now !== null && $part['key'] === $ringed && abs($note['beat'] - $now) < 0.01) class="is-now" @endif style="--x:{{ $note['x'] }}%;--w:{{ $note['w'] }}%;--y:{{ $note['y'] }}">@if (\App\Support\Pages\LineLanes::fits($note['word'], $note['length'])){{ $note['word'] }}@else<b @class(['ln-over' => $note['y'] >= 0.5, \App\Support\Pages\LineLanes::room($note['word'], $note['length'], $song['beats']) => true])>{{ $note['word'] }}</b>@endif</i>@endforeach @if ($now !== null)<span class="ln-still-bar" style="--at:{{ round($now / $song['beats'] * 100, 2) }}%"></span>@endif</span></span>
            @endif
        </div>
    @endforeach
</div>
