{{-- One page of the user guide (docs/user-guide-plan.md), in Hillel's 2026-12 Getting started design: the search and
     contents beside it, this page's sections listed under its own name there; the page's sections numbered and ruled
     (numbered steps, screenshots in the reader's theme in a soft well, tips); then Still stuck as a dark card beside the
     previous and next pages. On a phone the contents fold. --}}
@extends('public.layout', ['title' => \App\Support\Site\SitePages::title($meta['title'])])

{{-- Painted (Hillel, 2026-12-24; css/paper-help.css): a strip of the morning valley over a page to read, its sections ruled with dashes, its pictures on white paper. --}}
@section('paper', 'paper-help')
{{-- Calm: people read here (the arcade-versus-calm rule). --}}
@section('calm', true)

@section('head')
    @include('pages._head')
@endsection

@section('content')
    @include('pages._header')
    <main class="pp-top pp-read">
        <x-site.sky at="--dy:240" />
        <div class="s-wrap s-guide sr-doc">
        <header class="s-guide-head">
            <x-site.crumbs :trail="[[__('pages.help.eyebrow'), '/help'], [$title]]" :ld="true" />
            <h1 id="page-h">{{ \App\Support\Site\Title::red($title, \App\Support\Site\Title::tail($title)) }}</h1>
            <p class="s-lead">{{ $meta['description'] }}</p>
        </header>

        <div class="s-guide-rail">
            @include('pages.help._search', ['id' => 'help-search'])
            <details class="s-guide-fold" data-open-wide>
                <summary>{{ __('pages.help.contents') }}<x-site.icon name="chevron" size="16" /></summary>
                @include('pages.help._nav', ['current' => $slug, 'onThisPage' => count($sections) > 1 ? $sections : []])
            </details>
        </div>

        <div class="s-guide-body">
            <div class="s-prose">
                @foreach ($sections as $section)
                    @php($n = count($sections) > 1 ? sprintf('%02d', $loop->iteration) : null)
                    <div class="sr-doc-sec">
                    @if ($section['fold'])
                        <details class="s-fold" id="{{ $section['id'] }}">
                            <summary><h2>@if ($n)<span class="sr-num" aria-hidden="true">{{ $n }}</span>@endif{{ $section['heading'] }}</h2><x-site.icon name="chevron" size="18" /></summary>
                    @else
                        <h2 id="{{ $section['id'] }}">@if ($n)<span class="sr-num" aria-hidden="true">{{ $n }}</span>@endif{{ $section['heading'] }}</h2>
                    @endif
                    {{-- A phone's tall screenshot stands beside the section's words on a wide screen (after them on a phone). --}}
                    @php($tall = collect($section['blocks'])->filter(fn (array $b): bool => is_array($b['shot'] ?? null) && $b['shot']['light']['height'] > $b['shot']['light']['width'])->values())
                    @if ($tall->isNotEmpty())
                        <div class="s-stepshot"><div>
                    @endif
                    @foreach ($section['blocks'] as $block)
                        @continue($tall->contains($block))
                        @if ($block['type'] === 'list')
                            @if ($section['steps'])
                                <ol start="{{ $block['start'] }}" style="counter-reset: sr-step {{ $block['start'] - 1 }}">
                                    @foreach ($block['items'] as $line)
                                        <li>{{ \App\Support\Site\Prose::inline($line) }}</li>
                                    @endforeach
                                </ol>
                            @else
                                <ul>
                                    @foreach ($block['items'] as $line)
                                        <li>{{ \App\Support\Site\Prose::inline($line) }}</li>
                                    @endforeach
                                </ul>
                            @endif
                        @elseif ($block['type'] === 'links')
                            <p class="s-see">
                                @foreach ($block['links'] as $link)
                                    <a href="{{ $link['href'] }}" class="btn-secondary btn-sm">{{ $link['text'] }} <x-site.icon name="arrow" size="15" /></a>
                                @endforeach
                            </p>
                        @elseif ($block['type'] === 'tip')
                            <p class="s-tip"><x-site.icon name="info" size="18" /><span>{{ \App\Support\Site\Prose::inline($block['text']) }}</span></p>
                        @else
                            @include('pages.help._shot', ['shot' => $block['shot'], 'alt' => $block['alt']])
                        @endif
                    @endforeach
                    @if ($tall->isNotEmpty())
                        </div><div class="s-stepshot-pic pp-sheet pp-sheet-white">
                            @foreach ($tall as $block)
                                @include('pages.help._shot', ['shot' => $block['shot'], 'alt' => $block['alt']])
                            @endforeach
                        </div></div>
                    @endif
                    @if ($section['fold'])
                        </details>
                    @endif
                    </div>
                @endforeach
            </div>

            <div class="sr-doc-end">
                <section class="sr-stuck pp-sheet" aria-labelledby="stuck-h">
                    <h2 id="stuck-h">{{ __('pages.help.stuck') }}</h2>
                    <p>{{ __('pages.help.stuck_line') }}</p>
                    <p class="sr-stuck-btns"><a href="{{ $contactUrl }}" class="sr-stuck-btn">{{ __('pages.help.contact_link') }}</a>@php([$before, $after] = explode(':email', __('pages.help.contact_email'), 2) + [1 => ''])<span>{{ $before }}<a href="mailto:{{ config('site.contact_email') }}">{{ config('site.contact_email') }}</a>{{ $after }}</span></p>
                </section>

                @if ($pager['prev'] || $pager['next'])
                    <nav class="s-pager" aria-label="{{ __('pages.help.pager') }}">
                        @if ($pager['prev'])
                            <a href="/help/{{ $pager['prev']['slug'] }}" class="s-card s-pager-prev pp-sheet pp-sheet-white" rel="prev"><span>{{ __('pages.help.prev') }}</span><b><span class="sr-arrow" aria-hidden="true">&larr;</span> {{ $pager['prev']['title'] }}</b></a>
                        @endif
                        @if ($pager['next'])
                            <a href="/help/{{ $pager['next']['slug'] }}" class="s-card s-pager-next pp-sheet pp-sheet-white" rel="next"><span>{{ __('pages.help.next') }}</span><b>{{ $pager['next']['title'] }} <span class="sr-arrow" aria-hidden="true">&rarr;</span></b></a>
                        @endif
                    </nav>
                @endif
            </div>
        </div>
        </div>
        {{-- Every page of the guide ends with the way in (the pass of 2026-12-25). --}}
        @include('site.x._dark-band', ['title' => __('pages.help.end.title'), 'line' => __('pages.help.end.line'), 'button' => [__('pages.nav.open_app'), \App\Support\Http\Hosts::app('/')], 'id' => 'end-h'])
    </main>
    @include('pages._footer')
    <script type="module" src="/js/public/help-search.js"></script>
@endsection
