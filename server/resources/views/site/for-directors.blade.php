{{-- For choir directors (/for/choir-directors), radically shorter (Hillel, 2026-11-23, from the consultant's concept;
     Saul: "if a section doesn't help someone choose a path, cut or fold it"): the promise beside the director's view as a
     live demo (made-up singers, no faces), one way in with the email beside it, then the four steps, "No group yet?" with
     the part pages, four questions, and the last word. Its H1 names its people (Hillel, 2026-11-23), the promise under it. Words: lang/en/site.php `for_directors`, through Teams so the
     plus_teams and choir_seats switches change them (a seat per singer while seats are on). --}}
@extends('public.layout')

@section('paper', 'paper-for')

@section('head')
    @include('pages._head')
@endsection

@php($start = \App\Support\Http\Hosts::app('/groups?start=1&ref='.$page['group_start']))
@php($email = $page['try'][1])
@php($faq = (array) \App\Support\Site\Teams::words('site.for_directors.faq'))
@php([$plain, $accent] = \App\Support\Site\PathPages::split((string) __('site.for_directors.headline')))
@php([$sPlain, $sAccent] = \App\Support\Site\PathPages::split((string) __('site.for_directors.steps_title')))

@section('content')
    <x-site.header :app-url="$links['app']" />
    <main class="s-dir s-aud s-v4">
        {{-- Hillel's 2026-11-24 design: the promise in two tones beside the director's view, live. --}}
        <section class="s-aud-hero pp-top" aria-labelledby="page-h">
            <x-site.sky hour="golden" at="--z:1.1;--mx:23%;--my:58%;--mw:44%;--mh:44%;--ma:.84" />
            <div class="s-wrap s-aud-head">
                <div>
                    <x-site.crumbs :trail="[[__('pages.site.who_crumb'), '/for'], [$page['name']]]" :ld="true" />
                    <h1 id="page-h" class="s-aud-kick">{{ __('site.for_directors.h1') }}</h1>
                    <p class="s-aud-h1">{{ $plain }} <em>{{ $accent }}</em></p>
                    <p class="s-lede">{{ __('site.for_directors.lead') }}</p>
                    <div class="s-actions s-actions-row">
                        <a href="{{ $start }}" class="btn-primary btn-lg"><x-site.skin :game="__('site.game.co_op_start')" :serious="__('site.for_directors.start')" /> <x-site.icon name="arrow" size="18" /></a>
                        <a href="{{ $email }}" class="btn-secondary btn-lg">{{ __('site.for_directors.email') }}</a>
                    </div>
                    <p class="s-dir-note">{{ \App\Support\Site\Teams::text('site.for_directors.note') }} <a href="/pricing" class="s-lk">{{ __('site.for_directors.pricing') }}</a></p>
                </div>
                <div class="s-dir-view pp-sheet pp-sheet-white">
                    @include('site._choir-board', ['caption' => __('site.for_directors.view.caption'), 'start' => __('site.for_directors.view.demo'), 'label' => $page['demo']['title'], 'private' => false])
                </div>
            </div>
        </section>

        {{-- An order, so numbered: each step a card with its part's colour on its top edge and its number large. --}}
        <section class="s-wrap s-sec" aria-labelledby="steps-h">
            <h2 id="steps-h" class="s-aud-h2">{{ $sPlain }} <em>{{ $sAccent }}</em></h2>
            <div class="pp-sheet pp-cells" style="--cols: 4"><ol class="s-dir-steps s-aud-dsteps">
                @foreach ((array) \App\Support\Site\Teams::words('site.for_directors.steps') as [$heading, $body])
                    <li class="s-v{{ $loop->iteration }}"><b class="s-aud-num" aria-hidden="true">{{ $loop->iteration }}</b><h3>{{ $heading }}</h3><p>{{ $body }}</p></li>
                @endforeach
            </ol></div>
        </section>

        {{-- One link for the concert (docs/director-path-v2.md, fix 4): the set picker and its handout, while set_links is
             on. Checked by key first, so the page stands before the switch exists. --}}
        @if (array_key_exists('set_links', (array) config('flags')) && app(\App\Support\Flags::class)->on('set_links'))
            <section class="s-wrap s-sec" aria-labelledby="set-h">
                <div class="s-dir-nogroup s-aud-band pp-sheet">
                    <div>
                        <h2 id="set-h" class="s-title">{{ __('site.for_directors.set.title') }}</h2>
                        <p class="s-lede">{{ __('site.for_directors.set.body') }}</p>
                        <a href="/set?ref=for-choirs-set" class="s-arrow" data-set-link>{{ __('site.for_directors.set.make') }} <x-site.icon name="arrow" size="16" /></a>
                    </div>
                    <ol class="s-dir-howto">
                        @foreach ((array) \Illuminate\Support\Facades\Lang::get('site.for_directors.set.steps') as $step)
                            <li class="s-v{{ $loop->iteration }}"><span class="s-disc gem" aria-hidden="true">{{ $loop->iteration }}</span><span>{{ $step }}</span></li>
                        @endforeach
                    </ol>
                </div>
            </section>
        @endif

        {{-- No group yet: the part pages, sent to each section. --}}
        <section class="s-wrap s-sec" aria-labelledby="nogroup-h">
            <div class="s-dir-nogroup s-aud-band pp-sheet">
                <div>
                    <h2 id="nogroup-h" class="s-title">{{ __('site.for_directors.nogroup.title') }}</h2>
                    <p class="s-lede">{{ __('site.for_directors.nogroup.body') }}</p>
                    <a href="/songs" class="s-arrow">{{ __('site.for_directors.nogroup.browse') }} <x-site.icon name="arrow" size="16" /></a>
                    {{-- In the carol season, the carols' page too (the carols are the songs most choirs are rehearsing). --}}
                    @include('site._carols-link', ['line' => __('site.carols.links.choir-directors')])
                </div>
                <ol class="s-dir-howto">
                    @foreach ((array) \Illuminate\Support\Facades\Lang::get('site.for_directors.nogroup.steps') as $step)
                        <li class="s-v{{ $loop->iteration }}"><span class="s-disc gem" aria-hidden="true">{{ $loop->iteration }}</span><span>{{ $step }}</span></li>
                    @endforeach
                </ol>
            </div>
        </section>

        {{-- The courses that fit a choir (its part, sight-singing, diction, ear training), as every audience page links them. --}}
        @include('site._fit-courses')

        <section class="s-wrap s-sec" aria-labelledby="faq-h">
            <div class="s-two">
                <h2 id="faq-h" class="s-title">{{ __('pages.pricing.faq_title') }}</h2>
                <div class="s-faq s-faq-round">
                    @foreach ($faq as [$question, $answer])
                        <details>
                            <summary>{{ $question }}<span class="s-faq-btn" aria-hidden="true"><span class="s-faq-plus"><x-site.icon name="plus" size="16" /></span><span class="s-faq-minus"><x-site.icon name="minus" size="16" /></span></span></summary>
                            <p>{{ $answer }}</p>
                        </details>
                    @endforeach
                </div>
            </div>
        </section>
        <x-site.json-ld :data="[['@context' => 'https://schema.org', '@type' => 'FAQPage', 'mainEntity' => array_map(static fn (array $qa): array => ['@type' => 'Question', 'name' => $qa[0], 'acceptedAnswer' => ['@type' => 'Answer', 'text' => $qa[1]]], $faq)]]" />

        <x-site.night :title="__('site.for_directors.end.title')" class="s-aud-end">
            <p>{{ __('site.for_directors.end.body') }}</p>
            <div class="pp-close-btns">
                <a href="{{ $start }}" class="btn-primary btn-lg"><x-site.skin :game="__('site.game.co_op_start')" :serious="__('site.for_directors.start')" /> <x-site.icon name="arrow" size="18" /></a>
                <a href="{{ $email }}" class="btn-secondary btn-lg">{{ __('site.for_directors.end.email') }}</a>
            </div>
        </x-site.night>
    </main>
    <x-site.footer />
@endsection
