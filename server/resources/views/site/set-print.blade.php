{{-- A director's handout (/set/<code>/print; SetPagesController::print, behind set_links, noindex): the set's own QR code
     at its top ("All the parts: scan here"), then a QR code a part, each to its page (?ref=handout), with the song, the part
     and its range, and the link as text under it; Run this as a choir group at its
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
            {{-- The set's own code first, every part on one page (director path fix 12), then a code a part. --}}
            <div class="s-set-whole" data-set-whole>
                {{ $whole['qr'] }}
                <div>
                    <b>{{ __('site.sets.all_parts') }}</b>
                    <small>{{ $whole['shown'] }}</small>
                </div>
            </div>
            <p class="s-set-scan">{{ __('site.sets.scan') }}</p>
            <ul class="s-set-codes">
                @foreach ($set['items'] as $item)
                    <li class="s-set-code" data-set-code>
                        {{ $item['qr'] }}
                        <b translate="no">{{ $item['title'] }}</b>
                        <span>{{ $item['partName'] ?? __('site.sets.whole') }}@if ($item['range'] !== null) <i translate="no">{{ $item['range'] }}</i>@endif</span>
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
