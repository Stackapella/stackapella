{{-- The courses (/courses), in Hillel's design with filters (2026-11-13, designs/courses-filters-1113): the head beside a
     Start here card for the beginner course; a sticky row of filter chips (All and each group, with their counts) and a
     search, which filter the cards in place (js/public/courses-filter.js; the chip remembered in this browser only); each
     group numbered, its heading and blurb beside its cards (a dot in the group's colour, the name to the course's page, one
     line, Try lesson 1 into the app; a course not open yet dashed and Soon); then Not sure where to begin. Every count,
     course and Soon from the catalogue (CoursePagesController::index), never the mockup. Words: lang/en/site.php `courses`. --}}
@extends('public.layout', ['title' => $meta['title']])

@section('paper', 'paper-pages')

@section('head')
    @include('pages._head')
@endsection

@section('content')
    <x-site.header :app-url="$links['app']" />
    <main>
        <section class="pp-top s-crs-top" aria-labelledby="page-h">
            <x-site.sky flip at="--dy:214;--mx:24%;--my:46%;--mw:40%;--mh:32%;--ma:.8" />
            <div class="s-wrap s-crs-head">
            <div>
                <x-site.hub-eyebrow :words="__('pages.site.hub.courses.eyebrow')" :count="$total" />
                {{-- Game's own title says what it is (Hillel, 2026-11-14: "Course select", for "Bonus stages"). --}}
                <h1 id="page-h" class="s-hub-h1"><span><x-site.skin heading :game="__('pages.site.hub.courses.game_headline')" :serious="__('pages.site.hub.courses.headline')" /></span> <em class="s-hl-em"><x-site.skin heading :game="__('pages.site.hub.courses.game_headline_em')" :serious="__('pages.site.hub.courses.headline_em')" /></em></h1>
                <p class="s-lede">{{ __('site.courses.index.lead_count', ['count' => $total]) }}</p>
            </div>
            <div class="s-crs-start pp-sheet">
                <p class="s-crs-start-k">{{ __('site.courses.index.start_kick') }}</p>
                <h2 class="s-crs-start-h"><a href="/features/course">{{ __('site.courses.index.start_title') }} <em class="pp-row">{{ __('site.courses.index.start_title_2') }}</em></a></h2>
                <p>{{ __('site.courses.index.start_body') }}</p>
                {{-- Its units as a dotted way, up and down like a tune: the ring is where you begin, and the last is the four voices it leads to. --}}
                <span class="s-crs-way" aria-hidden="true"><svg viewBox="0 0 500 112"><path d="M62 74C134 32 205 32 268 55S402 80 464 44" fill="none" stroke="currentColor" stroke-opacity=".42" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="1 12"/></svg>@foreach (array_slice([[12.5, 66], [24.7, 42.9], [36.7, 35.5], [48.1, 41.7], [59, 56.7], [70.4, 63.8], [81.8, 58.6], [92.9, 39]], 0, (int) $beginner['units']) as [$x, $y])<b @if ($loop->last) class="s-crs-goal" @endif style="--x: {{ $x }}; --y: {{ $y }}">@if ($loop->last)<svg viewBox="0 0 24 24"><path class="s-v1" d="M5 6h14"/><path class="s-v2" d="M5 10h11"/><path class="s-v3" d="M5 14h14"/><path class="s-v4" d="M5 18h9"/></svg>@else{{ $loop->iteration }}@endif</b>@endforeach<img class="s-crs-plane" src="/icons/home/plane.webp" alt="" width="160" height="103" fetchpriority="low" decoding="async"></span>
                <div class="s-crs-start-go">
                    <a href="{{ $beginner['try'] }}" class="btn-primary btn-lg">{{ __('site.courses.index.start_button') }} <x-site.icon name="arrow" size="18" /></a>
                    <span class="s-crs-start-meta">{{ __('site.courses.index.start_meta', ['units' => $beginner['units'], 'lessons' => $beginner['lessons']]) }}</span>
                </div>
            </div>
            </div>
        </section>

        {{-- The filters: one chip pressed at a time, and a search; both narrow the cards below, nothing reloads. --}}
        <div class="s-crs-bar s-fbar" data-courses-filter>
            <div class="s-wrap s-crs-bar-in s-fbar-in">
                <div class="s-crs-chips s-fbar-chips" role="group" aria-label="{{ __('site.courses.index.filter_label') }}">
                    <button type="button" class="s-crs-chip s-fchip" data-filter="all" aria-pressed="true">{{ __('pages.site.courses_all') }} <span class="s-crs-n">{{ $total }}</span></button>
                    @foreach ($groups as $key => $group)
                        <button type="button" class="s-crs-chip s-fchip s-cg-{{ $key }}" data-filter="{{ $key }}" aria-pressed="false"><i aria-hidden="true"></i>{{ $group['name'] }} <span class="s-crs-n">{{ count($group['cards']) }}</span></button>
                    @endforeach
                </div>
                <label class="s-crs-search s-fbar-search">
                    <span class="sr-only">{{ __('site.courses.index.search_label') }}</span>
                    <x-site.icon name="search" size="16" />
                    <input type="search" data-courses-search placeholder="{{ __('site.courses.index.search_placeholder') }}" autocomplete="off" enterkeyhint="search">
                </label>
            </div>
            <p class="sr-only" aria-live="polite" data-courses-shown data-words="{{ __('site.courses.index.shown') }}"></p>
        </div>

        @foreach ($groups as $key => $group)
            <section class="s-wrap s-crs-group pp-group s-cg-{{ $key }}" aria-labelledby="group-{{ $key }}" data-course-group="{{ $key }}">
                <div class="pp-group-head">
                    <div>
                    <p class="pp-group-n" aria-hidden="true">{{ str_pad((string) $loop->iteration, 2, '0', STR_PAD_LEFT) }}</p>
                    <h2 id="group-{{ $key }}">{{ $group['name'] }}</h2>
                    @if ($group['blurb'] !== '')
                        <p class="s-crs-blurb">{{ $group['blurb'] }}</p>
                    @endif
                    </div>
                    <p class="pp-group-meta">{{ trans_choice('site.courses.index.group_meta', count($group['cards']), ['count' => count($group['cards'])]) }}@if ($group['soon'] > 0) · {{ __('site.courses.index.group_soon', ['count' => $group['soon']]) }}@endif</p>
                </div>
                <div class="pp-sheet pp-sheet-white pp-cells"><ul class="s-crs-cards">
                    @foreach ($group['cards'] as $card)
                        <li @class(['s-crs-card', 's-crs-soon' => ! $card['open']]) data-course-card data-text="{{ mb_strtolower($card['name'].' '.$card['summary']) }}">
                            <span class="s-crs-dot" aria-hidden="true"></span>
                            @unless ($card['open'])
                                <span class="s-crs-soon-tag pp-pill">{{ __('site.courses.index.soon') }}</span>
                            @endunless
                            <h3><a href="{{ $card['url'] }}">{{ $card['name'] }}</a></h3>
                            <p>{{ $card['summary'] }}</p>
                            @if ($card['try'] !== null)
                                <a href="{{ $card['try'] }}" class="s-crs-try">{{ __('site.courses.index.try') }}<span class="sr-only">: {{ $card['name'] }}</span> <x-site.icon name="arrow" size="16" /></a>
                            @endif
                        </li>
                    @endforeach
                </ul></div>
            </section>
        @endforeach

        {{-- Nothing matches the search: say so, and one way back. --}}
        <div class="s-wrap s-crs-empty" data-courses-empty hidden>
            <p data-words="{{ __('site.courses.index.empty', ['q' => ':q']) }}"></p>
            <button type="button" class="btn-secondary" data-courses-reset>{{ __('site.courses.index.show_all') }}</button>
        </div>

        {{-- Fly the Song's card, only while the game is open to everyone (App\Support\Site\FlyPitch). --}}
        @include('site._fly-pitch', ['card' => \App\Support\Site\FlyPitch::card('course')])
        <x-site.close-band page="courses" :href="$beginner['try']" />
    </main>
    <x-site.footer />
@endsection

@section('scripts')
    <script type="module" src="/js/public/courses-filter.js"></script>
@endsection
