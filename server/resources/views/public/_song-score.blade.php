{{-- A song page's player, one card (Hillel's design, 2026-11-16, in lanes since his drawings of 2026-12-24): Play, what is
     heard and the time; the song in lanes, a part a lane with its words on its notes, its name a button that plays that
     part alone; the bars shown, back and on, and the way to the printed score (Full score, or a link to the song's page
     where `fullUrl` is given); then the downloads, free with an account (left out with `downloads` false: /songs's song to
     try, which gives `tryTitle` and `tryUrl` for its name, and `tryNote`). Two bars at a time (js/public/lanes.js), turning with
     the music; the first are written here (App\Support\Pages\SongLanes) and js/public/score.js brings the rest.
     js/public/mixer.js plays it and lights each note as it sounds. `$line` is the player's song, `$score` SongScore::of(). --}}
@php($count = count($line['parts']))
@php($all = trans_choice('pages.song.score.preview_all', $count, ['count' => $count]))
@php($one = __('pages.song.score.preview_one', ['part' => ':part']))
{{-- On a song's page "Preview" is the small line over what's heard. --}}
@php($kick = ($tryUrl ?? null) === null && str_contains($all, ' · ') ? \Illuminate\Support\Str::before($all, ' · ') : null)
@php($heard = static fn (string $said): string => $kick === null ? $said : \Illuminate\Support\Str::after($said, ' · '))
@php($lanes = \App\Support\Pages\SongLanes::first($score['song'], words: true))
<div class="ln-card pp-sheet pp-sheet-white" data-score data-slug="{{ $line['song'] }}">
    <script type="application/json" data-song>@json($line)</script>
    {{-- Every note, for the lanes and the printed score: in the page, so neither reads anything more (SongScore::notes). --}}
    <script type="application/json" data-score-song>@json($score['song'])</script>
    <div class="ln-head">
        <button type="button" class="s-play" data-play aria-label="{{ __('pages.landing.hero.play') }}" data-label-play="{{ __('pages.landing.hero.play') }}" data-label-stop="{{ __('pages.landing.hero.stop') }}">
            <span class="s-i-play"><x-site.icon name="play" size="22" /></span><span class="s-i-stop"><x-site.icon name="stop" size="22" /></span>
        </button>
        @if (($tryUrl ?? null) !== null)
            <p class="ln-title"><span class="pp-eb">{{ __('pages.songs.try') }}</span> <a href="{{ $tryUrl }}" class="pp-t" translate="no">{{ $tryTitle }}</a></p>
            <p class="ln-now"><b id="song-mixer-title" data-score-hearing data-all="{{ $all }}" data-one="{{ $one }}">{{ $all }}</b> <span aria-hidden="true">·</span> <span class="ln-time" data-time>0:00 / {{ $score['length'] }}</span></p>
        @else
            <p class="ln-title">@if ($kick !== null)<span class="pp-eb">{{ $kick }}</span> @endif<b id="song-mixer-title" class="pp-t" data-score-hearing data-all="{{ $heard($all) }}" data-one="{{ $heard($one) }}">{{ $heard($all) }}</b></p>
            <p class="ln-now"><span class="ln-time" data-time>0:00 / {{ $score['length'] }}</span></p>
        @endif
        <span class="s-mix-loading" data-loading-line hidden>{{ __('pages.landing.hero.loading') }}</span>
    </div>
    <div class="ln-lanes" data-score-view translate="no">
        @foreach ($line['parts'] as $part)
            {{-- Its name: hear this part alone, again for all of them (the mixer's own hear-alone). --}}
            <div @class(['ln-lane', 's-v'.$part['color'], 's-is-you' => $part['key'] === $line['you']]) data-voice="{{ $part['key'] }}" data-name="{{ mb_strtolower($part['name']) }}">
                <button type="button" class="ln-name" data-sounds data-hear-alone aria-pressed="false" aria-label="{{ __('pages.landing.hero.hear_only', ['part' => $part['name']]) }}" data-label="{{ __('pages.landing.hero.hear_only', ['part' => $part['name']]) }}" data-label-back="{{ __('pages.landing.hero.hear_all_back') }}"><span class="ln-disc" aria-hidden="true">{{ mb_substr($part['name'], 0, 1) }}</span><span class="ln-who">{{ $part['name'] }}</span></button>
                <span class="ln-notes" data-staff="{{ $part['key'] }}" aria-hidden="true"><span class="ln-page" data-system="0">@php($beside = \App\Support\Pages\SongLanes::beside($lanes['parts'][$part['key']] ?? []))@foreach ($lanes['parts'][$part['key']] ?? [] as $note)<i data-beat="{{ $note['beat'] }}" data-length="{{ $note['length'] }}" style="--x:{{ $note['x'] }}%;--w:{{ $note['w'] }}%;--y:{{ $note['y'] }}">@if ($beside[$loop->index] !== '')<b class="{{ $beside[$loop->index] }}">{{ $note['word'] }}</b>@else{{ $note['word'] }}@endif</i> @endforeach</span></span>
            </div>
        @endforeach
    </div>
    <div class="ln-foot">
        <span class="ln-pager">
            <button type="button" data-score-prev aria-label="{{ __('pages.song.score.prev') }}" disabled><x-site.icon name="arrow" size="18" /></button>
            <span data-score-bars data-many="{{ __('pages.song.score.bars', ['from' => ':from', 'to' => ':to', 'count' => ':count']) }}" data-one="{{ __('pages.song.score.bar', ['from' => ':from', 'count' => ':count']) }}" aria-live="polite">@if ($lanes !== null && $score['bars'] !== null){{ $lanes['last'] === 1 ? __('pages.song.score.bar', ['from' => 1, 'count' => $score['bars']]) : __('pages.song.score.bars', ['from' => 1, 'to' => $lanes['last'], 'count' => $score['bars']]) }}@endif</span>
            <button type="button" data-score-next aria-label="{{ __('pages.song.score.next') }}" disabled><x-site.icon name="arrow" size="18" /></button>
        </span>
        {{-- Off its song's page (/songs's song to try), Full score is a link that opens it there. --}}
        @if (($fullUrl ?? null) !== null)
            <a href="{{ $fullUrl }}" class="ln-full">{{ __('pages.song.score.full') }} <x-site.icon name="arrow" size="15" /></a>
        @else
            <button type="button" class="ln-full" data-score-full aria-expanded="false" aria-controls="song-full-score">{{ __('pages.song.score.full') }} <x-site.icon name="arrow" size="15" /></button>
        @endif
    </div>
    @if ($downloads ?? true)
    <p class="ln-dl"><span>{{ __('pages.song.score.download') }} <span>· {{ __('pages.song.score.download_free') }}</span></span>
        <span class="ln-files">
            @foreach ($score['downloads'] as $file => $url)
                <a href="{{ $url }}" rel="nofollow" data-score-file="{{ $file }}">{{ __('pages.song.score.files.'.$file) }}</a>
            @endforeach
        </span>
    </p>
    @endif
    {{-- What the score holds, in words: for a screen reader, and for anyone without the script. --}}
    <p class="sr-only">{{ $scoreAlt }}</p>
    @if (($tryNote ?? null) !== null)
        <p class="ln-note">{{ $tryNote }}</p>
    @endif
</div>
