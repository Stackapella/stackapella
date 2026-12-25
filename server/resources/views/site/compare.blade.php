{{-- The comparison pages' hub (/compare; docs/compare-pages-plan.md): one numbered row for each, dated.
     Unlisted until the compare_pages switch. Words: lang/en/site.php compare. --}}
@extends('public.layout')

@section('head')
    @include('pages._head')
@endsection

@section('paper', 'paper-about')

@section('content')
    <x-site.header :app-url="$links['app']" />
    {{-- Hillel's 2026-12 Compare design (design-rules.md, "Site style"): the title at left, the lead and its date at right;
         the comparisons as numbered rows under an ink rule, each "Stackapella and" its app, the one line, a round arrow. --}}
    <main class="cmp sr-compare">
        <section class="s-featurehead cmp-head sr-cmp-head pp-top" aria-labelledby="page-h">
            <x-site.sky flip at="--dy:208;--my:38%;--mh:36%;--ma:.8" />
            <div class="s-wrap cmp-top">
            <div>
                <p class="s-eyebrow">{{ __('site.compare.index.eyebrow') }}</p>
                <h1 id="page-h">{{ \App\Support\Site\Title::red(__('site.compare.index.headline'), \App\Support\Site\Title::tail(__('site.compare.index.headline'))) }}</h1>
            </div>
            <div>
                <p class="s-lede">{{ __('site.compare.index.lead') }}</p>
                <p class="cmp-asof">{{ $common['asof'] }}</p>
            </div>
            </div>
        </section>
        <section class="s-wrap sr-cmp-list" aria-labelledby="page-h">
            <ol class="sr-cmp pp-sheet pp-sheet-white">
                @foreach ($pages as $item)
                    <li>
                        <a href="/compare/{{ $item['slug'] }}" class="sr-cmp-row">
                            <span class="sr-cmp-n" aria-hidden="true">{{ sprintf('%02d', $loop->iteration) }}</span>
                            <span class="sr-cmp-name"><span>{{ __('site.compare.index.and') }}</span><b>{{ $item['name'] }}</b></span>
                            <span class="sr-cmp-sum">{{ $item['summary'] }}</span>
                            <span class="sr-cmp-go" aria-hidden="true">&rarr;</span>
                        </a>
                    </li>
                @endforeach
            </ol>
            <p class="cmp-note">{{ $common['names'] }}</p>
        </section>
        @include('site.x._dark-band', ['title' => $common['titles']['try'], 'line' => $common['try_body'], 'button' => [__('pages.site.start'), $links['start']], 'id' => 'try-h'])
    </main>
    <x-site.footer />
@endsection
