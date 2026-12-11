{{-- What's new (/whats-new): resources/whats-new/en.json, newest first, one change after another,
     each linkable by its title, with a search over them (Hillel's 2026-12 redesign). No dates shown (Hillel: "remove dates from what's new, we'll likely add
     features in bursts"); each entry keeps its date in the file, for the order. --}}
@extends('public.layout')

@section('head')
    @include('pages._head')
@endsection

@section('content')
    <x-site.header :app-url="$links['app']" />
    <main>
        @component('site.r._hero', ['eyebrow' => __('meta.brand'), 'title' => __('site.whats_new.headline'), 'lede' => __('site.whats_new.lead'), 'size' => 'hub'])
        @endcomponent
        {{-- Hillel's 2026-12 redesign: a search over the entries (site/r/_search), then the entries as rows, each title
             beside its words (site/r/_rows), linkable by its title: the newest 12, then Show all (the coordinator,
             2026-12-11: "very long now"); the search looks through every one. --}}
        <section class="s-wrap sp-whats-new" aria-label="{{ __('site.whats_new.headline') }}">
            @include('site.r._search', ['list' => 'whats-new', 'label' => __('site.whats_new.search_label'), 'placeholder' => __('site.whats_new.search_placeholder'), 'count' => __('site.whats_new.shown'), 'empty' => __('site.whats_new.empty')])
            @include('site.r._rows', ['list' => 'whats-new', 'heading' => 'h2', 'first' => 12, 'more' => __('site.whats_new.show_all'), 'rows' => $rows])
        </section>
    </main>
    <x-site.footer />
@endsection
