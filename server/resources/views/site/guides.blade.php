{{-- The guides (/guides), in the redesign's sections: one guide to start with beside the four-voice
     player, then the rest in groups, each its one line, and the last word on the band. In the 2026-12 site style
     (docs/site-style-rollout.md, row 9), and since Hillel's drawings of 2026-12-24 painted: the valley at the top, each
     group's guides a sheet of paper, and the night to end on. --}}
@extends('public.layout')

@section('paper', 'paper-pages')

@section('head')
    @include('pages._head')
@endsection

@php($bySlug = collect($cards)->keyBy('slug'))
@php($featured = $bySlug->get(__('pages.guides.featured')))
@php($hero = \App\Support\Site\SitePages::draw()['hero'])

@section('content')
    <x-site.header :app-url="$links['app']" />
    <main class="sr-guides">
        <section class="pp-top" aria-labelledby="page-h">
            <x-site.sky hour="lake" at="--dy:96;--mx:22%;--my:30%;--mw:40%;--mh:34%;--ma:.6" />
            <div class="s-wrap s-guides-head">
            <div>
            <p class="s-eyebrow"><span class="s-dots" aria-hidden="true">@foreach ([1, 2, 3, 4] as $n)<b class="s-v{{ $n }}"></b>@endforeach</span>{{ __('pages.guides.eyebrow') }}</p>
            <h1 id="page-h">{{ __('pages.guides.headline') }}</h1>
            <p class="s-lede">{{ __('pages.guides.lead') }}</p>
            @if ($featured !== null)
                <section class="s-guides-first pp-sheet" aria-labelledby="featured-h">
                    <p class="s-kick">{{ __('pages.guides.featured_kick') }}</p>
                    <h2 id="featured-h" class="pp-t">{{ \App\Support\Site\Title::red($featured['name'], row: true) }}</h2>
                    <p>{{ $featured['summary'] }}</p>
                    <a href="{{ $featured['url'] }}" class="pp-lk-go"><span class="pp-lk">{{ __('pages.guides.read') }}</span> <x-site.icon name="arrow" size="18" /></a>
                </section>
            @endif
            </div>
            @if ($featured !== null && $hero !== null)
                <x-site.mixer :song="$hero" :strip="\App\Support\Pages\LineLanes::strip($hero['song'], (float) $hero['beats'])" id="guides-mixer" class="pp-sheet pp-sheet-white" />
            @endif
            </div>
        </section>

        {{-- Something to read, so each group is a cream sheet with its own heading, two beside each other as the pages of a songbook. --}}
        <div class="s-wrap s-guide-pages">
        @foreach ((array) \Illuminate\Support\Facades\Lang::get('pages.guides.groups') as [$name, $slugs])
            @php($group = collect($slugs)->map(fn (string $slug) => $bySlug->get($slug))->filter()->values()->all())
            @continue($group === [])
            <section class="s-guide-page pp-sheet" aria-labelledby="guides-{{ $loop->iteration }}">
                <div class="s-guide-page-h"><p aria-hidden="true">{{ str_pad((string) $loop->iteration, 2, '0', STR_PAD_LEFT) }}</p><h2 id="guides-{{ $loop->iteration }}">{{ $name }}</h2><p class="s-guide-page-n">{{ trans_choice('pages.guides.group_count', count($group), ['count' => count($group)]) }}</p></div>
                @include('site._cards', ['cards' => $group, 'arrow' => true])
            </section>
        @endforeach
        </div>

        {{-- Fly the Song's card, only while the game is open to everyone (App\Support\Site\FlyPitch). --}}
        @include('site._fly-pitch', ['card' => \App\Support\Site\FlyPitch::card('guide')])
        @php([$finalTitle, $finalEm] = \App\Support\Site\Title::split((string) __('pages.guides.end')))
        <x-site.close-band heading="end-h" :words="['title' => $finalTitle, 'em' => $finalEm, 'line' => __('pages.site.final_body')]" :start="__('pages.guides.end_start')" :href="$links['start']" />
    </main>
    <x-site.footer />
@endsection

@section('scripts')
    <script type="module" src="/js/public/mixer.js"></script>
@endsection
