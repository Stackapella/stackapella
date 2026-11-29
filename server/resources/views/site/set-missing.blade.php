{{-- A set link that isn't working (an unknown or pruned code; SetPagesController, 404, noindex): what may have happened,
     and the library. --}}
@extends('public.layout')

@section('head')
    @include('pages._head')
@endsection

@section('content')
    <x-site.header :app-url="$links['app']" />
    <main class="s-set">
        <section class="s-wrap s-featurehead s-set-hero" aria-labelledby="page-h">
            <div>
                <h1 id="page-h">{{ __('site.sets.not_found_title') }}</h1>
                <p class="s-lede">{{ __('site.sets.not_found_line') }}</p>
                <p><a href="{{ $songs }}" class="btn-primary btn-lg">{{ __('site.song_part.songs') }} <x-site.icon name="arrow" size="18" /></a></p>
            </div>
        </section>
    </main>
    <x-site.footer />
@endsection
