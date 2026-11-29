{{-- A director's set (/set/<code>, /es/set/<code>; SetPagesController::show, behind set_links, noindex): the songs and
     parts the director picked, in their order, each to its page on the site (counted as ?ref=handout); a note for any
     not available where the singer is; Print the handout; and Run this as a choir group. --}}
@extends('public.layout')

@section('head')
    @include('pages._head')
@endsection

@section('content')
    <x-site.header :app-url="$links['app']" />
    <main class="s-set">
        <section class="s-wrap s-featurehead s-set-hero" aria-labelledby="page-h">
            <div>
                <h1 id="page-h">{{ __('site.sets.title') }}</h1>
                <p class="s-lede">{{ __('site.sets.lead') }}</p>
            </div>
            <a href="{{ $printPath }}" class="btn-secondary btn-lg s-set-print-go" data-set-print-go>{{ __('site.sets.print') }}</a>
        </section>

        <section class="s-wrap s-sec" aria-labelledby="page-h">
            @if ($set['missing'] > 0)
                <p class="s-set-note" data-set-missing>{{ trans_choice('site.sets.missing', $set['missing'], ['count' => $set['missing']]) }}</p>
            @endif
            <ol class="s-set-list">
                @foreach ($set['items'] as $item)
                    <li>
                        <a href="{{ $item['link'] }}" class="s-set-item" data-set-link>
                            <span class="s-set-item-text"><b translate="no">{{ $item['title'] }}</b><span>{{ $item['partName'] !== null ? __('site.sets.learn_part', ['part' => mb_strtolower($item['partName'])]) : __('site.sets.whole') }}</span></span>
                            <x-site.icon name="arrow" size="20" />
                        </a>
                    </li>
                @endforeach
            </ol>
        </section>

        @include('site._set-group')
    </main>
    <x-site.footer />
@endsection
