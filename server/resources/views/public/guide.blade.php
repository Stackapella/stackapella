{{-- A guide at /guides/<slug> (DocumentPagesController::guide; the design round's direction): its
     words in a reading column, its numbered steps as a path in the parts' colours, the guide's own
     song to play where the steps begin (a free song only), and in the margin its contents and the song to try, which come along as you read;
     its lessons and the next guides after it. Words: resources/guides/en; the frame: lang/en/pages.php `guides`. In Hillel's 2026-12 site style
     (docs/site-style-rollout.md, row 3): the doc title, ruled sections, "In this guide" at the side, the lessons one to a
     row, and the dark row band to start. --}}
@extends('public.layout', ['title' => \App\Support\Site\SitePages::title($meta['title'])])

{{-- Calm: people read here (the arcade-versus-calm rule). --}}
@section('calm', true)

@section('paper', 'paper-pages')

@section('head')
    <meta name="description" content="{{ $meta['description'] }}">
    <meta property="og:title" content="{{ $meta['title'] }}">
    <meta property="og:description" content="{{ $meta['description'] }}">
    <meta property="og:url" content="{{ $meta['url'] }}">
    <meta property="og:type" content="article">
    <meta property="og:image" content="{{ \App\Support\Site\SitePages::image($meta['url']) }}">
    <meta name="twitter:card" content="summary_large_image">
    <link rel="canonical" href="{{ $meta['url'] }}">
@endsection

{{-- Where the four parts' ranges go: before the heading after the section the guide names (its end, if that's last). --}}
@php($rangesFrom = $guide['ranges'] !== null ? collect($guide['blocks'])->search(fn (array $b): bool => $b['type'] === 'heading' && $b['text'] === $guide['ranges']) : false)
@php($rangesAt = $rangesFrom === false ? null : (collect($guide['blocks'])->keys()->first(fn (int $i): bool => $i > $rangesFrom && $guide['blocks'][$i]['type'] === 'heading') ?? count($guide['blocks'])))
@php($rangesPanel = ['parts' => $guide['parts'], 'song' => $guide['song']['title'] ?? ''])
@php($waysAt = collect($guide['blocks'])->search(static fn (array $b): bool => $b['type'] === 'list'))
{{-- Where a guide sends you to try its song and plays nothing on the way, the song itself: its first bars, drawn (components/site/lanes). --}}
@php($tryAt = $line === null || collect($guide['blocks'])->contains(static fn (array $b): bool => $b['type'] === 'heading' && $b['step'] === 1) ? false : collect($guide['blocks'])->search(static fn (array $b): bool => $b['type'] === 'heading' && ($b['level'] ?? 2) <= 2 && str_ends_with((string) $b['text'], 'Stackapella')))
@php($tryLine = $tryAt === false ? null : \App\Support\Pages\LineLanes::of($line['song']))
@php($guideDemo = \Illuminate\Support\Facades\Lang::has('pages.guides.demos.'.$guide['slug']) ? (array) \Illuminate\Support\Facades\Lang::get('pages.guides.demos.'.$guide['slug']) : null)

@section('content')
    <x-site.header />
    <main class="sr-guide">
        <section class="pp-top" aria-labelledby="page-h">
            <x-site.sky hour="lake" flip at="--dy:84;--ma:.78;--mh:42%;--sa:.88" />
            <div class="s-wrap s-head">
            <x-site.crumbs :trail="[[__('pages.guides.eyebrow'), '/guides'], [$guide['title']]]" :ld="true" />
            <h1 id="page-h">{{ \App\Support\Site\Title::red($guide['title'], row: true) }}</h1>
            <p class="s-lede">{{ $guide['description'] }}</p>
            {{-- The guides choir singers find in the season point to the carols (site.carols.links, by guide). --}}
            @if (trans()->has('site.carols.links.'.$guide['slug']))
                @include('site._carols-link', ['line' => __('site.carols.links.'.$guide['slug'])])
            @endif
            </div>
        </section>

        <div class="s-wrap s-greading">
            <aside class="s-gside" aria-label="{{ __('pages.guides.try') }}" style="--stops: {{ collect($guide['blocks'])->filter(fn (array $b): bool => $b['type'] === 'heading' && ($b['level'] ?? 2) <= 2)->count() }}">
                @php($inGuide = collect($guide['blocks'])->filter(fn (array $b): bool => $b['type'] === 'heading' && ($b['level'] ?? 2) <= 2)->map(fn (array $b): string => str_replace('**', '', (string) $b['text']))->values())
                @if ($inGuide->count() > 2)
                    <nav class="sr-gtoc" aria-labelledby="in-guide-h">
                        <h2 id="in-guide-h" class="sx-label">{{ __('pages.guides.in_this') }}</h2>
                        <ul>
                            @foreach ($inGuide as $heading)
                                <li><a href="#{{ \Illuminate\Support\Str::slug($heading) }}" @if ($loop->first) aria-current="true" @endif>{{ $heading }}</a></li>
                            @endforeach
                        </ul>
                    </nav>
                @endif
                @if ($guide['song'] !== null)
                    <div class="s-gcard pp-sheet pp-sheet-white">
                        <p class="s-gcard-k">{{ __('pages.guides.try') }}</p>
                        <h2 translate="no">{{ $guide['song']['title'] }}</h2>
                        <p class="s-gcard-discs" aria-hidden="true">@foreach ($guide['song']['parts'] as $part)<span class="ln-disc s-v{{ $loop->index % 4 + 1 }}">{{ mb_substr((string) $part['name'], 0, 1) }}</span>@endforeach</p>
                        <p>{{ collect($guide['song']['parts'])->pluck('name')->join(', ') }}</p>
                        <a href="{{ $guide['song']['startUrl'] }}" class="btn-primary">{{ __('pages.guides.start') }} <x-site.icon name="arrow" size="16" /></a>
                        <a href="{{ $guide['song']['pageUrl'] }}" class="link-quiet">{{ __('pages.guides.song') }}</a>
                    </div>
                @endif
            </aside>

            <article class="s-gread">
                <div class="s-prose">
                    @foreach ($guide['blocks'] as $block)
                        @if ($loop->index === $rangesAt)
                            @include('site._guide-ranges', $rangesPanel)
                        @endif
                        {{-- The song's opening line plays where the steps begin, so you can try each one. --}}
                        {{-- Where the steps begin: the guide's live demo in the shared slot when it has one
                             (pages.guides.demos.<slug>), else its song's opening line to play. --}}
                        @if ($block['type'] === 'heading' && $block['step'] === 1)
                            @if ($guideDemo !== null)
                                {{-- Out of the prose, so its words keep the slot's own colours. --}}
                                </div><div class="s-gdemo">@include('site._demo-section', ['page' => ['demo' => $guideDemo]])</div><div class="s-prose">
                            @elseif ($line !== null)
                                <div class="s-gmixer s-narrow"><x-site.mixer :song="$line" id="guide-mixer" class="pp-sheet pp-sheet-white" /></div>
                            @endif
                        @endif
                        @if ($block['type'] === 'heading' && $block['step'] !== null)
                            <h2 class="s-gstep" id="{{ \Illuminate\Support\Str::slug(str_replace('**', '', (string) $block['text'])) }}"><span class="s-disc s-v{{ ($block['step'] - 1) % 4 + 1 }}" aria-hidden="true">{{ $block['step'] }}</span><span>{{ \App\Support\Site\Prose::inline((string) $block['text']) }}</span></h2>
                        @elseif ($block['type'] === 'heading')
                            @if (($block['level'] ?? 2) <= 2)
                                <h2 id="{{ \Illuminate\Support\Str::slug(str_replace('**', '', (string) $block['text'])) }}">{{ \App\Support\Site\Prose::inline((string) $block['text']) }}</h2>
                            @else
                                <h3>{{ \App\Support\Site\Prose::inline((string) $block['text']) }}</h3>
                            @endif
                        @elseif ($block['type'] === 'list')
                            <ul>
                                @foreach ($block['items'] ?? [] as $item)
                                    <li>{{ \App\Support\Site\Prose::inline((string) $item) }}</li>
                                @endforeach
                            </ul>
                            {{-- "What is harmony": its three ways as a picture, under the list that names them. --}}
                            @if ($guide['slug'] === 'what-is-harmony' && $loop->index === $waysAt)
                                </div>@include('site._guide-ways')<div class="s-prose">
                            @endif
                        @else
                            <p>{{ \App\Support\Site\Prose::inline((string) $block['text']) }}</p>
                        @endif
                        @if ($tryLine !== null && $tryAt !== false && $loop->index === $tryAt + 1)
                            @php($tryYou = collect($tryLine['parts'])->firstWhere('key', 'alto') !== null ? 'alto' : $tryLine['parts'][0]['key'])
                            </div><figure class="s-gsong pp-sheet pp-sheet-white">
                                <figcaption translate="no">{{ $tryLine['title'] }}</figcaption>
                                <x-site.lanes :song="$tryLine" roles :you="$tryYou" :now="collect($tryLine['parts'])->firstWhere('key', $tryYou)['notes'][1]['beat'] ?? null" :label="$tryLine['title'].': '.collect($tryLine['parts'])->pluck('name')->join(', ')" />
                            </figure><div class="s-prose">
                        @endif
                    @endforeach
                    @if ($rangesAt === count($guide['blocks']))
                        @include('site._guide-ranges', $rangesPanel)
                    @endif
                    @if ($guide['test'] !== null)
                        <p data-singing-test-line>{{ $guide['test']['line'] }} <a href="/singing-test" class="s-lk">{{ $guide['test']['link'] }}</a></p>
                    @endif
                </div>
                @if ($guide['faq'] !== [])
                    <section class="s-gfaq" aria-labelledby="faq-h">
                        <h2 id="faq-h">{{ __('pages.guides.faq_title') }}</h2>
                        <div class="s-faq s-faq-round">
                            @foreach ($guide['faq'] as [$question, $answer])
                                <details @if ($loop->first) open @endif>
                                    <summary>{{ $question }}<span class="s-faq-btn" aria-hidden="true"><span class="s-faq-plus"><x-site.icon name="plus" size="16" /></span><span class="s-faq-minus"><x-site.icon name="minus" size="16" /></span></span></summary>
                                    <p>{{ $answer }}</p>
                                </details>
                            @endforeach
                        </div>
                    </section>
                    <x-site.json-ld :data="[['@context' => 'https://schema.org', '@type' => 'FAQPage', 'mainEntity' => array_map(static fn (array $qa): array => ['@type' => 'Question', 'name' => $qa[0], 'acceptedAnswer' => ['@type' => 'Answer', 'text' => $qa[1]]], $guide['faq'])]]" />
                @endif
                {{-- What next, after the reading: its lessons (marketing's map), then the next guides. --}}
                <div class="s-gafter">
                @include('site.courses._lessons-across', ['path' => '/'.request()->path(), 'nested' => true, 'stacked' => true, 'sheet' => true])
                @if ($guide['next'] !== [])
                    <nav class="s-gnext" aria-labelledby="next-h">
                        <h2 id="next-h">{{ __('pages.guides.next') }}</h2>
                        <ul>
                            @foreach ($guide['next'] as $other)
                                <li><a href="/guides/{{ $other['slug'] }}">{{ $other['title'] }} <x-site.icon name="arrow" size="18" /></a></li>
                            @endforeach
                        </ul>
                        <a href="/guides" class="btn-secondary btn-sm">{{ __('pages.guides.all') }}</a>
                    </nav>
                @endif
                </div>
            </article>
        </div>

        {{-- Fly the Song's card, as wide as the page, so it stands under its columns; only while the game is open to everyone
             (App\Support\Site\FlyPitch). --}}
        @include('site._fly-pitch', ['card' => \App\Support\Site\FlyPitch::card('guide', $guide['slug'])])

        @php($ends = \Illuminate\Support\Facades\Lang::has('pages.guides.ends.'.$guide['slug']) ? (array) __('pages.guides.ends.'.$guide['slug']) : [__('pages.site.final_title'), __('pages.site.start')])
        @include('site.x._dark-band', [
            'title' => $ends[0],
            'line' => __('pages.site.final_body'),
            'form' => 'row',
            'button' => [$ends[1], \App\Support\Http\Hosts::app('/learn/1-comfortable')],
            'id' => 'end-h',
        ])
    </main>
    <x-site.footer />
@endsection

@section('scripts')
    <script type="module" src="/js/public/guide-toc.js"></script>
    {{-- The player's script only where the player stands (above, where the steps begin): a guide with a live demo shows that in its place, and one with no steps only draws its song. --}}
    @if ($line !== null && $guideDemo === null && collect($guide['blocks'])->contains(static fn (array $b): bool => $b['type'] === 'heading' && $b['step'] === 1))
        <script type="module" src="/js/public/mixer.js"></script>
    @endif
    @if ($rangesAt !== null)
        <script type="module" src="/js/public/guide-ranges.js"></script>
    @endif
@endsection
