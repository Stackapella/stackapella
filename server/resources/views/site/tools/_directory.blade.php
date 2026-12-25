{{-- More free tools (docs/tools/below-the-fold.md): the featured next tool (this tool's `related`, when it's live),
     then every other live tool in its group, in the same five groups on every page (the one you're on in its place, with "You are here"), and "See all :count tools". In
     Hillel's 2026-12 style (design-rules.md, "The tool grid has no icons"): the featured tool a paper ticket with an
     outlined round arrow, the rest names and lines in four columns, no icons. --}}
@php($ix = (array) \Illuminate\Support\Facades\Lang::get('site.tools.index'))
@if ($directory['featured'] !== null || $directory['groups'] !== [])
    <section class="s-wrap s-sec s-tdir sx-tdir" aria-labelledby="tools-h">
        <div class="s-tdir-head">
            <h2 id="tools-h">{{ $ix['others'] }}</h2>
            <p>{{ $ix['others_sub'] }}</p>
            <a href="/tools" class="s-lk"><x-site.arrow-end :text="str_replace(':count', (string) $directory['count'], $ix['see_all'])" spaced /></a>
        </div>
        @if ($directory['featured'] !== null)
            @php($featured = $directory['featured'])
            <a href="{{ $featured['url'] }}" class="s-tfeat pp-sheet s-v{{ $featured['colour'] }}">
                <span><b><i aria-hidden="true"></i>{{ $featured['line'] }}</b><span>{{ $featured['name'] }} · {{ $featured['tag'] }}</span></span>
                <span class="sx-round-arrow" aria-hidden="true">&rarr;</span>
            </a>
        @endif
        @if ($directory['groups'] !== [])
            <nav class="s-tdir-all pp-sheet pp-sheet-white" aria-label="{{ $ix['directory'] }}">
                @foreach ($directory['groups'] as $group)
                    <div class="s-tdir-grp s-v{{ $group['colour'] }}">
                        <h3><i aria-hidden="true"></i>{{ $ix['groups'][$group['key']] }}</h3>
                        <ul>
                            @foreach ($group['tools'] as $tool)
                                @php($here = isset($page['slug']) && $page['slug'] === $tool['slug'] && isset($page['module']))
                                <li><a href="{{ $tool['url'] }}" @if ($here) aria-current="page" @endif><span><b>{{ $tool['name'] }}@if ($here) <span class="pp-tag">{{ __('site.lessons.here') }}</span>@endif</b><span>{{ $tool['tag'] }}</span></span></a></li>
                            @endforeach
                        </ul>
                    </div>
                @endforeach
            </nav>
        @endif
    </section>
@endif
