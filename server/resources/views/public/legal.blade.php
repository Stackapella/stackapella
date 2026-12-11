{{-- A legal page at /legal/<page> (DocumentPagesController::legal): its words at a reading width
     beside a contents list of its headings (a fold on a phone, held at the side on a wider screen),
     with its version (no draft notice: Hillel, 2026-11-22; the files' `reviewed` still tracks the lawyer's work). Words:
     resources/legal/en; the frame: lang/en/pages.php `legal`. In Hillel's 2026-12 Terms design (design-rules.md, "Site
     style"): the title with its version as a pill and a rule under them, the contents labelled at the side, the short
     version as a dark card, and the other policies as two columns of links under an ink rule in the reading column. --}}
@extends('public.layout', ['title' => \App\Support\Site\SitePages::title($meta['title'])])

{{-- Calm: people read here (the arcade-versus-calm rule). --}}
@section('calm', true)

@section('head')
    {{-- The description search shows: the document's first paragraph, cut to length. --}}
    @php($first = collect($document['blocks'])->firstWhere('type', 'paragraph'))
    @php($summary = \Illuminate\Support\Str::limit(str_replace('**', '', (string) ($first['text'] ?? $document['title'])), 155))
    <meta name="description" content="{{ $summary }}">
    <meta property="og:title" content="{{ $meta['title'] }}">
    <meta property="og:description" content="{{ $summary }}">
    <meta name="twitter:card" content="summary_large_image">
    <meta property="og:url" content="{{ $meta['url'] }}">
    <meta property="og:type" content="article">
    <meta property="og:image" content="{{ \App\Support\Site\SitePages::image($meta['url']) }}">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <link rel="canonical" href="{{ $meta['url'] }}">
@endsection

@section('content')
    <x-site.header />
    <main class="sr-legal">
        <section class="s-wrap sr-legal-head" aria-labelledby="page-h">
            <div>
                <p class="s-eyebrow">{{ __('pages.legal.eyebrow') }}</p>
                <h1 id="page-h">{{ $document['title'] }}</h1>
            </div>
            <p class="sr-pill">{{ __('pages.legal.version', ['version' => $document['version']]) }}</p>
        </section>
        @php($headings = collect($document['blocks'])->filter(fn (array $b): bool => $b['type'] === 'heading' && ($b['level'] ?? 2) <= 2)->map(fn (array $b): string => str_replace('**', '', (string) $b['text']))->values())
        <section class="s-wrap s-sec s-doc s-doc-toc" aria-label="{{ $document['title'] }}">
            @if ($headings->count() > 2)
                <nav class="s-toc" aria-label="{{ __('pages.legal.contents') }}">
                    <details class="s-toc-fold">
                        <summary>{{ __('pages.legal.contents') }}</summary>
                        <ol>
                            @foreach ($headings as $heading)
                                <li><a href="#{{ \Illuminate\Support\Str::slug($heading) }}">{{ $heading }}</a></li>
                            @endforeach
                        </ol>
                    </details>
                    <p class="sx-label sr-toc-label" aria-hidden="true">{{ __('pages.legal.contents') }}</p>
                    <ol class="s-toc-side">
                        @foreach ($headings as $heading)
                            <li><a href="#{{ \Illuminate\Support\Str::slug($heading) }}">{{ $heading }}</a></li>
                        @endforeach
                    </ol>
                </nav>
            @endif
            <div class="sr-legal-body">
                <x-site.prose :blocks="$document['blocks']" />
                @if (($others ?? []) !== [])
                    <nav class="sr-others" aria-labelledby="others-h">
                        <h2 id="others-h" class="sx-label">{{ __('pages.legal.others') }}</h2>
                        <ul>
                            @foreach ($others as $other)
                                <li><a href="{{ $other['url'] }}">{{ $other['title'] }}<span class="sr-arrow" aria-hidden="true">&rarr;</span></a></li>
                            @endforeach
                        </ul>
                    </nav>
                @endif
            </div>
        </section>
    </main>
    <x-site.footer />
@endsection
