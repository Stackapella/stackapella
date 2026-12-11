{{-- /help, the user guide's front (docs/user-guide-plan.md), in Hillel's 2026-12 Help design: the search and what
     comes up most in the hero, the "Start here" path, every other group as a topic card of its pages (none listed
     twice), and Still stuck on the dark band with Contact us in the app. --}}
@extends('public.layout', ['title' => \App\Support\Site\SitePages::title($meta['title'])])

{{-- Calm: people read here (the arcade-versus-calm rule). --}}
@section('calm', true)

@section('head')
    @include('pages._head')
@endsection

@section('content')
    @include('pages._header')
    <main>
        {{-- Hillel's 2026-12 Help design (design-rules.md, "Site style"): the hub hero with the search under the lede and
             what comes up most as the side panel; "Start here" as numbered disc cards; every other group as a topic card,
             Fixes the tinted one; Still stuck as the dark row band. --}}
        @component('site.r._hero', [
            'eyebrow' => __('pages.help.eyebrow'),
            'title' => __('pages.help.headline'),
            'lede' => __('pages.help.lead'),
            'size' => 'hub',
            'side' => array_map(fn (array $page): array => ['label' => $page['title'], 'url' => '/help/'.$page['slug'], 'icon' => $page['icon']], $most),
            'sideLabel' => __('pages.help.most'),
            'sideId' => 'most-h',
        ])
            <div class="s-help-find">
                @include('pages.help._search', ['id' => 'help-search', 'hero' => true])
            </div>
        @endcomponent

        @if ($path !== [])
            <section class="s-wrap sx-sec sr-split" aria-labelledby="path-h">
                <div>
                    <p class="sx-label">{{ __('pages.help.path') }}</p>
                    <h2 id="path-h" class="sr-h2">{{ __('pages.help.path_lead') }}</h2>
                </div>
                @include('site.r._steps', ['steps' => array_map(fn (array $page): array => ['title' => $page['title'], 'text' => $page['summary'], 'url' => '/help/'.$page['slug']], $path)])
            </section>
        @endif

        {{-- Every other page, in its group (none listed twice; InfoPagesController::helpTopics). --}}
        <section class="s-wrap sx-sec" aria-labelledby="topics-h">
            <h2 id="topics-h" class="sx-label">{{ __('pages.help.browse') }}</h2>
            @include('site.r._help-topics', ['groups' => $topics])
        </section>

        @include('site.x._dark-band', [
            'title' => __('pages.help.stuck'),
            'line' => __('pages.help.stuck_body', ['email' => config('site.contact_email')]),
            'form' => 'row',
            'button' => [__('pages.help.contact_link'), $contactUrl],
            'id' => 'stuck-h',
        ])
    </main>
    @include('pages._footer')
    <script type="module" src="/js/public/help-search.js"></script>
@endsection
