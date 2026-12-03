{{-- The singing test's page, /singing-test (SitePagesController::singingTest; docs/singing-test-v1.md, "later"), to
     Hillel's own design (2026-12-03, shots-review/singing-test-page/hillel-mock): the hero with Take the test, its meta line
     and the privacy line, beside an example result whose parts are bars filled to their points (`sample`, scored by the
     test's own rule); the five parts as numbered steps, each in its part's colour, tagged with what it's worth; what the
     score means, its weights as one bar and the bands, the example's band marked; the early-version note; and the closing
     band, Four minutes. One number. His colours are the site's part colours (Match a note part 4, Sing it back part 3,
     Hold it part 1, Find your note part 2, Warm up neutral; css --st-f*), so each theme and the game skin repaint them. Every claim is
     the app's (web/js/singing-test/, App\Support\SingingTest\Scoring). Words: site.singing_test (ai-marketing's, Hillel's
     new lines); each part's name is the app's own (AppWords). --}}
@extends('public.layout')

@section('arcade')@endsection

@section('head')
    @include('pages._head')
    <x-site.json-ld :data="\App\Support\Site\StructuredData::singingTest(__('site.singing_test.crumb'), $meta)" />
@endsection

{{-- Each part's name, the app's own words (AppWords), so the page and the test say the same in every language. --}}
@php($names = ['warmup' => \App\Support\Site\AppWords::get('singingTest.start.part.warmup'), 'note' => \App\Support\Site\AppWords::get('singingTest.start.part.note'), 'match' => \App\Support\Site\AppWords::get('singingTest.start.part.match'), 'back' => \App\Support\Site\AppWords::get('singingTest.start.part.back'), 'hold' => \App\Support\Site\AppWords::get('singingTest.start.part.hold')])
{{-- Each part's colour (the site's part tokens, by number) and points; Warm up has no colour of its own. --}}
@php($tone = ['warmup' => 0, 'note' => 2, 'match' => 4, 'back' => 3, 'hold' => 1])
@php($worth = ['match' => 45, 'back' => 40, 'hold' => 15])

@section('content')
    <x-site.header :app-url="$links['app']" />
    <main class="s-st">
        <section class="s-wrap s-st-hero" aria-labelledby="page-h">
            <div>
                <h1 id="page-h">{{ __('site.singing_test.headline') }}</h1>
                <p class="s-st-lede">{{ __('site.singing_test.lead') }}</p>
                <div class="s-st-go">
                    <a href="{{ $take }}" class="btn-primary btn-lg" data-st-take>{{ __('site.singing_test.take') }} <x-site.icon name="arrow" size="18" /></a>
                    <span class="s-st-meta">{{ __('site.singing_test.meta_line') }}</span>
                </div>
                <p class="s-st-note">{{ __('site.singing_test.take_note') }}</p>
            </div>
            {{-- An example result, as the app's result says it: the score, its band, and each part's points as a bar. --}}
            <figure id="example" class="s-st-card" aria-labelledby="sample-h" data-st-sample>
                <div class="s-st-card-top">
                    <div>
                        <p id="sample-h" class="s-st-kick">{{ __('site.singing_test.sample.kick') }}</p>
                        <p class="s-st-score"><b>{{ $sample['total'] }}</b> <span>{{ __('site.singing_test.sample.of') }}</span></p>
                    </div>
                    <p class="s-st-band">{{ __('site.singing_test.bands.'.$sample['band'].'.name') }}</p>
                </div>
                <ul class="s-st-parts">
                    @foreach ($worth as $event => $max)
                        <li style="--st-c: var(--st-f{{ $tone[$event] }})">
                            <p class="s-st-part"><b>{{ $names[$event] }}</b> <span>{{ \Illuminate\Support\Number::format((float) $sample['scores'][$event], 1, locale: app()->getLocale()) }} <i>/ {{ $max }}</i></span></p>
                            <span class="s-st-bar" aria-hidden="true"><span style="width: {{ round((float) $sample['scores'][$event] / $max * 100, 1) }}%"></span></span>
                            <p class="s-st-line">{{ __('site.singing_test.sample.'.$event, ['cents' => $sample['cents'][$event]]) }}</p>
                        </li>
                    @endforeach
                </ul>
            </figure>
        </section>

        <section class="s-wrap s-st-steps" aria-labelledby="parts-h">
            <div class="s-st-head">
                <h2 id="parts-h">{{ __('site.singing_test.parts_h') }}</h2>
                <p>{{ __('site.singing_test.parts_lead') }}</p>
            </div>
            <ol class="s-st-list">
                @foreach (['warmup', 'note', 'match', 'back', 'hold'] as $key)
                    <li id="{{ $key }}" @if ($tone[$key] > 0) style="--st-c: var(--st-f{{ $tone[$key] }}); --st-ink: var(--color-part-ink-{{ $tone[$key] }})" @endif>
                        <p class="s-st-num"><i aria-hidden="true"></i>{{ sprintf('%02d', $loop->iteration) }}</p>
                        <h3>{{ $names[$key] }}</h3>
                        <p>{{ __('site.singing_test.parts.'.$key.'.body') }}</p>
                        <p @class(['s-st-tag', 's-st-tag-off' => ! isset($worth[$key])])>{{ isset($worth[$key]) ? __('site.singing_test.points', ['points' => $worth[$key]]) : __('site.singing_test.not_scored') }}</p>
                    </li>
                @endforeach
            </ol>
            <p class="s-st-quiet">{{ __('site.singing_test.quiet') }}</p>
        </section>

        <section class="s-st-means" aria-labelledby="score-h">
            <div class="s-wrap s-st-means-in">
                <div>
                    <h2 id="score-h">{{ __('site.singing_test.score_h') }}</h2>
                    <p>{{ __('site.singing_test.score', ['match' => $names['match'], 'back' => $names['back'], 'hold' => $names['hold']]) }}</p>
                    <p>{{ __('site.singing_test.result_line') }}</p>
                    {{-- The weights as one bar, each part its share of the 100. --}}
                    <span class="s-st-weights" aria-hidden="true">@foreach ($worth as $event => $max)<span style="flex: {{ $max }}; --st-c: var(--st-f{{ $tone[$event] }})"></span>@endforeach</span>
                    <p class="s-st-legend">@foreach ($worth as $event => $max)<span>{{ $names[$event] }} {{ $max }}</span>@endforeach</p>
                </div>
                <div>
                    <p class="s-st-kick s-st-bands-k" id="bands-k">{{ __('site.singing_test.bands_kick') }}</p>
                    <dl class="s-st-bands" aria-labelledby="bands-k">
                        @foreach (['precise', 'inTune', 'nearly', 'closer', 'finding'] as $band)
                            <div @class(['s-st-band-ex' => $band === $sample['band']])>
                                <dt>{{ __('site.singing_test.bands.'.$band.'.name') }}@if ($band === $sample['band']) <a href="#example" class="s-st-ex">{{ __('site.singing_test.the_example') }}</a>@endif</dt>
                                <dd>{{ __('site.singing_test.bands.'.$band.'.edge') }}</dd>
                            </div>
                        @endforeach
                    </dl>
                    <p class="s-st-early"><i aria-hidden="true"></i><span>{{ __('site.singing_test.early') }}</span></p>
                </div>
            </div>
        </section>

        <section class="s-ink s-st-end" aria-labelledby="end-h">
            <div class="s-wrap s-final">
                <span class="s-stackbig" aria-hidden="true">@foreach ([[1, 100], [2, 74], [3, 88], [4, 62]] as [$n, $w])<b class="s-v{{ $n }}" style="width: {{ $w }}%"></b>@endforeach</span>
                <h2 id="end-h">{{ __('site.singing_test.end_h') }}</h2>
                <p>{{ __('site.singing_test.end_line') }}</p>
                <p class="s-final-btns"><a href="{{ $take }}" class="btn-primary btn-lg">{{ __('site.singing_test.take') }} <x-site.icon name="arrow" size="18" /></a></p>
            </div>
        </section>
    </main>
    <x-site.footer />
@endsection
