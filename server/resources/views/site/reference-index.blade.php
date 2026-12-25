{{-- A reference family's index (/intervals, /chords, /voice-types; docs/seo-growth-plan.md item 4): every page in one
     table, a short guide, About Stackapella, a short FAQ and the free tools. Words: lang/en/site.php `reference`. --}}
@extends('public.layout')

{{-- The arcade screen in the game skin (<html data-gs>): the reference pages take the tools' full game look. --}}
@section('arcade')
@endsection

@section('head')
    @include('pages._head')
    @include('site.tools._preloads', ['preloads' => $preloads])
    <x-site.json-ld :data="$ld" />
@endsection

@php($ix = (array) \Illuminate\Support\Facades\Lang::get('site.tools.index'))

@section('content')
    @include('site.tools._brand-row', ['onTool' => true, 'toolName' => (string) $words['eyebrow'], 'toolSlug' => null, 'ref' => $kind])
    <main>
        {{-- The reference pages' top (docs/design-rules.md, "A compact tool sits beside its words"): the heading at left
             and the lead large at right from 900 px, then the table and the guide on the width. --}}
        <section class="s-wrap s-thead s-ref-head s-ref-head-ix" aria-labelledby="page-h">
            <div>
                <p class="s-eyebrow"><span class="s-dots" aria-hidden="true">@foreach ([1, 2, 3, 4] as $n)<b class="s-v{{ $n }}"></b>@endforeach</span>{{ $words['eyebrow'] }}</p>
                <h1 id="page-h">{{ $words['headline'] }}</h1>
            </div>
            <p class="s-ref-lead">{{ $words['lead'] }}</p>
        </section>

        {{-- The player first (Hillel's 2026-12 design): the featured page's own card, the one its page has, mounted by page.js;
             its room held until mounted, as on the page itself, so nothing below jumps. --}}
        @php($room = ['intervals' => '[&:not([data-state])]:min-h-[540px] md:[&:not([data-state])]:min-h-[270px]', 'chords' => '[&:not([data-state])]:min-h-[590px] md:[&:not([data-state])]:min-h-[300px]', 'voice-types' => '[&:not([data-state])]:min-h-[560px] md:[&:not([data-state])]:min-h-[190px]'][$kind] ?? '')
        @php($head = (array) $words['table']['head'])
        <section class="s-wrap sx-ref-player" aria-labelledby="player-h">
            @if ($feature !== null)
                {{-- The card's own heading: its name, linked to its page, and its first two facts as the table has them. --}}
                <div class="sx-ref-player-head" data-ref-head>
                    <p class="sx-label"><span class="sx-fact-k">{{ $head[1] ?? '' }}</span> <span data-ref-cell="0">{{ $feature['cells'][0] ?? '' }}</span></p>
                    <h2 id="player-h"><a href="{{ $feature['url'] }}" data-ref-link>{{ $feature['name'] }}&nbsp;<span aria-hidden="true">&rarr;</span></a></h2>
                    @php($line = (string) ($feature['cells'][1] ?? ''))
                    <p class="sx-ref-player-line" @if ($line === '' || $line === '-') hidden @endif><span class="sx-fact-k">{{ $head[2] ?? '' }}</span> <span data-ref-cell="1">{{ $line }}</span></p>
                </div>
            @endif
            <div class="s-ref {{ $room }}" data-tool="ref-{{ $kind }}" data-src="{{ $module }}" data-mount="{{ $mount }}">
                <script type="application/json" data-tool-words>@json($card)</script>
                <script type="application/json" data-tool-data>@json($data)</script>
            </div>
            <p class="s-tool-say" role="status" data-tool-say hidden></p>
        </section>

        {{-- Every page of the family in one table, in a white card; each name links to its own page. --}}
        <section class="s-wrap s-sec2 s-tool-guide" aria-labelledby="page-h">
            {{-- A row's play button (an interval or a chord) swaps the player above to that row and plays it, in place: its name
                 still opens its page. Shown by js/public/reference-index.js, which holds each row's card. --}}
            @if ($plays !== [])
                <script type="application/json" data-ref-plays>@json($plays)</script>
            @endif
            <div class="s-tool-table sx-table"><table>
                <thead><tr>@foreach ((array) $words['table']['head'] as $cell)<th scope="col">{{ $cell }}</th>@endforeach</tr></thead>
                <tbody>
                    @foreach ($rows as $row)
                        @php($slug = basename((string) $row['url']))
                        <tr><th scope="row">@if (isset($plays[$slug]))<span class="sx-ref-row"><button type="button" class="sx-ref-row-play" data-ref-play="{{ $slug }}" aria-label="{{ __('site.reference.play', ['name' => $row['name']]) }}" hidden><span aria-hidden="true"></span></button><a href="{{ $row['url'] }}" class="s-lk">{{ $row['name'] }}</a></span>@else<a href="{{ $row['url'] }}" class="s-lk">{{ $row['name'] }}</a>@endif</th>@foreach ($row['cells'] as $cell)<td>{{ $cell }}</td>@endforeach</tr>
                    @endforeach
                </tbody>
            </table></div>
        </section>

        {{-- Each section's heading at left and its words at right from 900 px, as on the tool pages. --}}
        @if ((array) ($words['guide'] ?? []) !== [])
        <div class="s-wrap s-sec2 s-tool-guides sx-guide-cols">
        @foreach ((array) ($words['guide'] ?? []) as $section)
            <section class="s-tool-guide" aria-labelledby="guide-{{ $loop->iteration }}">
                <h2 id="guide-{{ $loop->iteration }}">{{ $section['heading'] }}</h2>
                @foreach ((array) $section['body'] as $paragraph)
                    <p>{{ $paragraph }}</p>
                @endforeach
            </section>
        @endforeach
        </div>
        @endif

        {{-- Its lessons to go on with (marketing's map), at the end of the teaching, before About. --}}
        @include('site.courses._lessons-across', ['path' => '/'.request()->path()])

        {{-- Fly the Song's card, only while the game is open to everyone (App\Support\Site\FlyPitch). --}}
        @include('site._fly-pitch', ['card' => \App\Support\Site\FlyPitch::card('reference')])
        @include('site.tools._about', ['tie' => $ix['tie'], 'tryLink' => $ix['try_link']])

        {{-- The two-column FAQ (Hillel's 2026-12 style). --}}
        @include('site.x._faq', ['faq' => (array) ($words['faq'] ?? []), 'label' => $ix['faq']])

        @if (\App\Support\Site\SitePages::hubLive())
            @include('site.tools._directory')
        @endif
        @include('site._ending', ['end' => $kind === 'voice-types' ? 'voices' : 'reference', 'button' => [$ix['try_link'], $try]])
    </main>
    <x-site.footer :correct="false" />
    <script type="module" src="/js/public/tools/page.js"></script>
    @if ($plays !== [])
        <script type="module" src="/js/public/reference-index.js"></script>
    @endif
@endsection
