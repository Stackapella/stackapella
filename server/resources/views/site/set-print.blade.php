{{-- A director's handout (/set/<code>/print; SetPagesController::print, behind set_links, noindex): a QR code a part, each
     to its page (?ref=handout), with the song, the part and the link as text under it; Run this as a choir group at its
     end. On screen in either skin, with Print and Back; on paper plain black on white, A4 or Letter (the page's own size),
     no header, footer or buttons, and no card split across a page. --}}
@extends('public.layout')

@section('head')
    @include('pages._head')
@endsection

@section('content')
    <x-site.header :app-url="$links['app']" />
    <main class="s-set s-set-sheet">
        <p class="s-wrap s-set-tools">
            <a href="{{ $backPath }}" class="btn-ghost" data-set-back>{{ __('site.sets.back') }}</a>
            <button type="button" class="btn-primary" data-set-print-now>{{ __('site.sets.print_button') }}</button>
        </p>
        <section class="s-wrap s-set-paper" aria-labelledby="page-h">
            <h1 id="page-h">{{ __('site.sets.print_heading') }}</h1>
            <p class="s-set-scan">{{ __('site.sets.scan') }}</p>
            <ul class="s-set-codes">
                @foreach ($set['items'] as $item)
                    <li class="s-set-code" data-set-code>
                        {{ $item['qr'] }}
                        <b translate="no">{{ $item['title'] }}</b>
                        <span>{{ $item['partName'] ?? __('site.sets.whole') }}</span>
                        <small>{{ $item['shown'] }}</small>
                    </li>
                @endforeach
            </ul>
            <p class="s-set-end">{{ __('site.sets.end', ['link' => $groupShown]) }}</p>
        </section>
    </main>
    <x-site.footer />
@endsection

@section('scripts')
    <script type="module" src="/js/public/set-print.js"></script>
@endsection
