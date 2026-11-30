{{-- A director's set link, the picker (/set, /es/set; SetPagesController::picker, behind set_links, noindex): the open
     songs where they are, each a group of tick boxes, the whole song and each part; up to 20, then Make the link, which
     posts sets.create from the page (js/public/set-picker.js) and shows the link with Copy, Open the page and Print the
     handout, and Share, with a message a singer sends their director. Opened from a part page's set line (?song=), that
     song comes first with its parts ticked, and the lead says it's in. Nothing about the choir is asked or kept. --}}
@extends('public.layout')

@section('head')
    @include('pages._head')
@endsection

@section('content')
    <x-site.header :app-url="$links['app']" />
    <main class="s-set">
        <section class="s-wrap s-featurehead s-set-hero" aria-labelledby="page-h">
            <div>
                <h1 id="page-h">{{ __('site.sets.h1') }}</h1>
                <p class="s-lede">{{ $pick ? __('site.sets.lead_with_song', ['song' => $pick['title']]) : __('site.sets.lead_picker') }}</p>
                <p class="s-set-privacy"><x-site.icon name="lock" size="16" /> {{ __('site.sets.privacy') }}</p>
            </div>
        </section>

        <section class="s-wrap s-sec s-set-pick" aria-labelledby="page-h">
            <noscript><p class="s-set-note">{{ __('site.sets.noscript') }}</p></noscript>
            <form class="s-set-form" data-set-picker data-api="{{ $links['api'] }}" data-locale="{{ $locale }}" novalidate>
                <label class="s-set-search">
                    <span>{{ __('site.sets.search_label') }}</span>
                    <input type="search" class="input" autocomplete="off" data-set-search>
                </label>
                <ul class="s-set-songs">
                    @foreach ($songs as $song)
                        <li class="s-set-song" data-set-song data-title="{{ mb_strtolower($song['title']) }}">
                            <fieldset>
                                <legend translate="no">{{ $song['title'] }}</legend>
                                <div class="s-set-parts">
                                    <label class="s-set-check"><input type="checkbox" class="checkbox" data-set-item data-song="{{ $song['song'] }}" data-part=""> <span>{{ __('site.sets.whole_song') }}</span></label>
                                    @foreach ($song['parts'] as $part)
                                        <label class="s-set-check"><input type="checkbox" class="checkbox" data-set-item data-song="{{ $song['song'] }}" data-part="{{ $part['key'] }}" @checked($pick !== null && $pick['song'] === $song['song'])> <span>{{ $part['name'] }}</span></label>
                                    @endforeach
                                </div>
                            </fieldset>
                        </li>
                    @endforeach
                </ul>
                <div class="s-set-bar">
                    <p class="s-set-count" aria-live="polite" data-set-count data-one="{{ trans_choice('site.sets.chosen', 1, ['count' => ':count']) }}" data-many="{{ trans_choice('site.sets.chosen', 2, ['count' => ':count']) }}" data-parts-one="{{ trans_choice('site.sets.chosen_parts', 1, ['count' => ':count']) }}" data-parts-many="{{ trans_choice('site.sets.chosen_parts', 2, ['count' => ':count']) }}">{{ trans_choice('site.sets.chosen', 0, ['count' => 0]) }} <span class="s-set-cap">{{ __('site.sets.cap') }}</span></p>
                    <button type="submit" class="btn-primary btn-lg" data-set-make data-making="{{ __('site.sets.making') }}">{{ __('site.sets.make') }}</button>
                </div>
                <p class="s-set-error" role="alert" data-set-error hidden data-generic="{{ __('site.sets.error') }}" data-limit="{{ __('site.sets.error_limit') }}" data-empty="{{ __('site.sets.error_empty') }}"></p>
            </form>
            <section class="s-set-result" tabindex="-1" aria-labelledby="set-result-h" data-set-result hidden>
                <h2 id="set-result-h" class="s-title">{{ __('site.sets.result_title') }}</h2>
                <div class="s-set-link">
                    <input type="text" class="input" readonly aria-labelledby="set-result-h" data-set-url>
                    <button type="button" @class(['btn-primary' => ! $pick, 'btn-secondary' => $pick]) data-set-copy data-copied="{{ __('site.sets.copied') }}">{{ __('site.sets.copy') }}</button>
                    {{-- The device's share sheet with a message for the director, else the message copied (counted sh:page-set). From a part
                         page's set line (?song=) Share is the one primary, Copy the outlined one (the UX review, 2026-11-30). --}}
                    <button type="button" @class(['btn-secondary' => ! $pick, 'btn-primary' => $pick]) data-set-share data-title="{{ __('site.sets.title') }}" data-one="{{ __('site.sets.share_text_one', ['song' => ':song', 'link' => ':link']) }}" data-many="{{ __('site.sets.share_text', ['songs' => ':songs', 'link' => ':link']) }}" data-more="{{ __('site.sets.share_text_more', ['song' => ':song', 'count' => ':count', 'link' => ':link']) }}" data-and="{{ __('site.public_domain.list_and', ['rest' => ':rest', 'last' => ':last']) }}" data-copied="{{ __('site.sets.copied') }}">{{ __('site.share.button') }}</button>
                </div>
                <p class="s-set-actions">
                    <a href="#" class="btn-secondary" data-set-open>{{ __('site.sets.open') }}</a>
                    <a href="#" class="btn-secondary" data-set-print>{{ __('site.sets.print') }}</a>
                </p>
            </section>
        </section>

        @include('site._set-group')
    </main>
    <x-site.footer />
@endsection

@section('scripts')
    <script type="module" src="/js/public/set-picker.js"></script>
@endsection
