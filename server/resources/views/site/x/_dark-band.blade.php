{{-- The dark band (design-rules.md, "Site style": "The dark band closes a page"), one per page at most, in three forms:
     `centred` (the stacked part bars, left-aligned among themselves, a title, a line, one cream pill), `row` (title and
     line on the left, the button or link on the right) and `numbered` (title and link on one row, then the `columns`,
     each under a band hairline with its number). It stands on the valley at night, as wide as the page (Hillel's drawings,
     2026-12-24; css/paper-kit.css, .pp-end). A row is the short ending most pages close with: its last thought is gold on a line of its own
     (`gold` names it; else what follows the title's punctuation), and its `line` lies on a slip of night. `link` and `button` are [label, url], and a button's third its attributes, as an
     HtmlString (a song's page, whose Learn follows the part picked). --}}
@props(['title', 'gold' => null, 'line' => null, 'form' => 'row', 'button' => null, 'link' => null, 'columns' => [], 'id' => 'band-h'])
<section {{ $attributes->class(['sx-band-wrap', 'pp-end']) }} aria-labelledby="{{ $id }}">
    <x-site.shore />
    <i class="pp-tear pp-tear-up" aria-hidden="true"></i><i class="pp-tear pp-tear-dark" aria-hidden="true"></i>
    <div class="s-wrap sx-band sx-band-{{ $form }}">
        @if ($form === 'centred')
            <span class="sx-band-bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
        @endif
        <div class="sx-band-head">
            <div>
                <h2 id="{{ $id }}">@if ($form === 'row'){{ \App\Support\Site\Title::red((string) $title, $gold) }}@else{{ $title }}@endif</h2>
                @if ($line !== null)<p>{{ $line }}</p>@endif
            </div>
            @if ($button !== null)
                <a href="{{ $button[1] }}" class="sx-band-btn"{{ isset($button[2]) ? new \Illuminate\Support\HtmlString(' '.$button[2]) : '' }}>{{ $button[0] }} <x-site.icon name="arrow" size="18" /></a>
            @elseif ($link !== null)
                <a href="{{ $link[1] }}" class="sx-band-link">{{ $link[0] }} <span aria-hidden="true">&rarr;</span></a>
            @endif
        </div>
        @if ($form === 'numbered' && $columns !== [])
            <ol class="sx-band-cols">
                @foreach ($columns as $i => $text)
                    <li><span class="sx-band-n">{{ sprintf('%02d', $i + 1) }}</span>{{ $text }}</li>
                @endforeach
            </ol>
        @endif
    </div>
</section>
