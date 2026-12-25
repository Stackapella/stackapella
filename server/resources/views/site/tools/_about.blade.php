{{-- About Stackapella (docs/tools/below-the-fold.md): the page's one accent block, below a tool's guide or the hub's
     cards: a sheet of paper, its benefits numbered (Hillel's drawings, 2026-12-24; css/paper-kit.css). A headline tied to this tool (`tie`; the range test's result can replace it through data-try-line), the
     shared lede, the first line of Amazing Grace as lanes with the alto yours (its real notes: App\Support\Pages\LineLanes),
     three benefits, this page's way into the app (?ref=tool-<tool>; "Open the app" for a visitor who's signed in) and
     the proof line. Words: site.tools.index and the tool's own `tie` and `try_link`. --}}
@php($ix = (array) \Illuminate\Support\Facades\Lang::get('site.tools.index'))
@php($line = \App\Support\Pages\LineLanes::of('amazing-grace'))
<section class="s-wrap s-sec s-about" aria-labelledby="about-h">
    <div class="s-about-panel pp-sheet">
        <p class="s-about-by"><span aria-hidden="true">{{ \App\Support\Site\Icons::mark(24) }}</span>{{ $ix['by'] }}</p>
        <h2 id="about-h" data-try-line>{{ \App\Support\Site\Title::red((string) $tie) }}</h2>
        <p class="s-about-lede">{{ $ix['about_lede'] }}</p>
        @if ($line !== null)
            <figure class="s-about-vis pp-sheet pp-sheet-white">
                <figcaption class="s-about-vis-h"><b>{{ $line['title'] }}</b> <span>{{ $ix['stack']['sub'] }}</span></figcaption>
                <x-site.lanes :song="$line" :label="$ix['stack']['label']" you="alto" :now="$line['parts'][1]['notes'][1]['beat'] ?? null" />
            </figure>
        @endif
        <ul class="s-about-ben">
            @foreach ($ix['benefits'] as [$title, $line])
                <li><span class="s-who-ic s-v{{ $loop->iteration }}" aria-hidden="true"><x-site.icon :name="['sound', 'spark', 'mic'][$loop->index]" size="20" /></span><div><b>{{ $title }}</b><span>{{ $line }}</span></div></li>
            @endforeach
        </ul>
        <div class="s-about-cta">
            <a href="{{ $try }}" class="btn-primary s-try-out" data-try-link><span data-try-words>{{ $tryLink }}</span> <x-site.icon name="arrow" size="18" /></a>
            <a href="{{ $links['app'] }}" class="btn-primary s-try-in">{{ $ix['open_app'] }} <x-site.icon name="arrow" size="18" /></a>
            <a href="/how-it-works" class="s-lk s-try-out">{{ $ix['how_link'] }}</a>
        </div>
        <ul class="s-about-proof" aria-label="{{ $ix['proof_label'] }}">
            @foreach ($ix['proof'] as $item)
                <li><x-site.icon name="check" size="16" />@if ($loop->index === 1 && \App\Support\Site\OpenSource::on())<a href="/open-source">{{ $item }}</a>@else{{ $item }}@endif</li>
            @endforeach
        </ul>
    </div>
</section>
