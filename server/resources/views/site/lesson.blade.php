{{-- A course's lesson page (/courses/<course>/<page>; docs/seo-lesson-pages-plan.md): the trail, the lesson's (or unit's)
     title and its line, Sing this lesson into the app (and, beside them on a lesson, its unit's pages as chips), then each lesson's teaching as the course writes it (its learn
     cards), its real voices where a recording is published, what you sing (each step's one line, never how it's
     scored), its "Did you know?" with the source, the
     course's safety line, the pages before and after, About Stackapella and the free tools.
     The content's words are text, never HTML. Words: lang/en/site.php `lessons`; titles and descriptions
     lang/en/lessons.php (marketing's). --}}
@extends('public.layout')

{{-- The arcade screen in the game skin (<html data-gs>), as the reference pages have it. --}}
@section('arcade')
@endsection

@section('paper', 'paper-learn')

@section('sky', 'dusk')

@section('head')
    @include('pages._head')
    <x-site.json-ld :data="$ld" />
@endsection

@php($ix = (array) \Illuminate\Support\Facades\Lang::get('site.tools.index'))
@php($red = fn (string $title): \Illuminate\Support\HtmlString => \App\Support\Site\Title::red($title, \App\Support\Site\Title::tail($title)))
@php($single = count($page['lessons']) === 1)
{{-- A lesson whose unit has more pages shows them as chips beside its heading (Hillel's part page redesign, 2026-11-10;
     the courses lead: the unit's cards move up, no facts row); a unit page, or a unit of one page, keeps a one-column top. --}}
@php($chips = $page['kind'] === 'lesson' && count($unitPages) > 1)
@php($slug = basename((string) $page['url']))
{{-- A lesson whose three rules are waves has each drawn small beside it (courses/_rule-pic). --}}
@php($rules = $slug === 'smaller-waves' ? ['same', 'half', 'inside'] : [])

@section('content')
    <x-site.header :app-url="$links['app']" />
    <main>
        <section class="s-head s-spart s-lesson-top pp-top pp-on-night" aria-labelledby="page-h">
            <x-site.sky hour="dusk" flip at="--dy:120;--fx:0%;--z:1.08;--sa:.78;--sm:45%;--se:62%" />
            <div class="s-wrap">
            <div @class(['s-spart-hero' => $chips])>
                <div>
                    {{-- The site's one trail (marketing's x-site.crumbs); its BreadcrumbList is already in the page's own data. --}}
                    <x-site.crumbs :trail="[[__('pages.site.courses'), '/courses'], [$page['courseName'], $page['up']], [$page['name']]]" />
                    <p class="s-teyebrow">{{ $page['kind'] === 'unit' ? __('site.lessons.unit', ['number' => $page['unitNumber']]) : __('site.lessons.unitOf', ['number' => $page['unitNumber'], 'unit' => $page['unit']]) }}</p>
                    <h1 id="page-h">{{ $red((string) $page['name']) }}</h1>
                    <p class="s-lede">{{ $page['description'] ?? __('site.lessons.lead', ['course' => $page['courseName']]) }}</p>
                    <div class="s-actions s-actions-row">
                        <a href="{{ $page['start'] }}" class="btn-primary btn-lg pp-go" data-lesson-start>{{ $page['kind'] === 'unit' ? __('site.lessons.startUnit') : __('site.lessons.start') }} <x-site.icon name="arrow" size="18" /></a>
                    </div>
                    <p class="s-soonline">{{ __('site.lessons.free_line') }}</p>
                </div>
                @if ($chips)
                    <div class="s-spart-side pp-sheet pp-sheet-white">
                        {{-- The lesson's own first exercise, small: the guide's ribbon and a voice sung along it. --}}
                        @php($drawn = collect($page['lessons'])->pluck('line')->filter()->first())
                        @if ($drawn !== null)
                            <div class="s-lesson-pic" style="--x: {{ round(\App\Support\Pages\LessonLine::TO / \App\Support\Pages\LessonLine::WIDTH * 100, 2) }}%; --y: {{ round($drawn['end'] * 100, 1) }}%" aria-hidden="true">
                                <svg viewBox="0 0 {{ \App\Support\Pages\LessonLine::WIDTH }} {{ \App\Support\Pages\LessonLine::HEIGHT }}">@foreach ($drawn['ribbons'] as $ribbon)<path class="s-lesson-ribbon" d="{{ $ribbon }}" />@endforeach<path class="s-lesson-line" d="{{ $drawn['line'] }}" /></svg>
                                <i class="pp-tip"></i>
                            </div>
                        @endif
                        <h2 id="unit-h" class="s-kick s-spart-switch">{{ __('site.lessons.inUnit', ['unit' => $page['unit']]) }}</h2>
                        <ul class="s-spart-chips" aria-labelledby="unit-h">
                            @foreach ($unitPages as $other)
                                <li style="counter-reset: lesson {{ $other['number'] }}">
                                    @if ($other['url'] === $page['url'])
                                        <span class="s-spart-chip pp-sel" aria-current="page"><b>{{ $other['name'] }}</b><span>{{ __('site.lessons.here') }}</span></span>
                                    @else
                                        <a href="{{ $other['url'] }}" class="s-spart-chip"><b>{{ $other['name'] }}</b></a>
                                    @endif
                                </li>
                            @endforeach
                        </ul>
                    </div>
                @endif
            </div>
            </div>
        </section>

        @foreach ($page['lessons'] as $lesson)
            <section class="s-wrap s-sec2 s-tool-guide s-lesson-sec" aria-labelledby="lesson-{{ $loop->iteration }}" data-lesson="{{ $lesson['id'] }}">
                <h2 id="lesson-{{ $loop->iteration }}">{{ $single ? \App\Support\Site\Title::red(__('site.lessons.teaches'), last(explode(' ', __('site.lessons.teaches')))) : $red((string) (($lesson['challenge'] ? __('site.lessons.challenge', ['name' => $lesson['name']]) : $lesson['name']))) }}</h2>
                {{-- Hillel's width design (2026-11-11): from 900 px the teaching at left, one reading column as the course writes
                     it, and beside it what you do with it: its real voices and Try it in one panel, What you sing, and its
                     "Did you know?". A phone, and a lesson with none of those, stacks them in this order. --}}
                {{-- A section with no teaching (a challenge) has its steps in the reading column under its heading (the courses lead). --}}
                @php($noTeach = collect($lesson['teach'])->every(fn (array $teach): bool => $teach['headline'] === '' && $teach['cards'] === []))
                <div @class(['s-lesson-cols' => ! empty($clips[$lesson['id']]) || ($tryOn && $lesson['choose']) || ($lesson['sing'] !== [] && ! $noTeach) || $lesson['fact']])>
                    <div class="s-lesson-read">
                        @foreach ($lesson['teach'] as $teach)
                            @if ($teach['headline'] !== '')
                                <p>{{ $teach['headline'] }}</p>
                            @endif
                            @foreach ($teach['cards'] as $card)
                                <p @class(['s-rule' => isset($rules[$loop->index])])>@isset($rules[$loop->index])<span>@endisset<b>{{ $card['title'] }}.</b> {{ $card['detail'] }}@isset($rules[$loop->index])</span>@include('site.courses._rule-pic', ['rule' => $rules[$loop->index]])@endisset</p>
                            @endforeach
                        @endforeach
                        @if ($noTeach && $lesson['sing'] !== [])
                            <div class="pp-sheet s-lesson-sing">@include('site.courses._lesson-sing', ['sing' => $lesson['sing']])</div>
                        @endif
                    </div>
                    <div class="s-lesson-side">
                        {{-- In the order a singer uses them (the courses lead, 2026-11-11): its real voices (where a beta singer's
                             recording is published, never a clip's brief alone) right after the teaching, then What you sing, then
                             Try one round (docs/lesson-page-try-it-plan.md; the lesson_try switch: the lesson's first listen-and-choose
                             round of exactly those steps, no mic, js/public/lesson-try.js on the reader's tap), then its "Did you know?". --}}
                        @if (! empty($clips[$lesson['id']]))
                            <div class="s-spart-panel s-lesson-panel pp-sheet pp-sheet-white">
                                <div>
                                    <h3 class="font-bold">{{ __('site.lessons.hear') }}</h3>
                                    <div class="s-lesson-clips" data-lesson-clips>
                                        @foreach ($clips[$lesson['id']] as $clip)
                                            <figure class="s-card">
                                                <audio controls preload="none" src="{{ $clip['url'] }}" class="w-full"></audio>
                                                @if ($clip['credit'])
                                                    <figcaption>{{ __($clip['say'] === null ? 'site.lessons.sungBy' : 'site.lessons.spokenBy', ['name' => $clip['say'] === null ? $clip['credit'] : explode(' ', trim((string) $clip['credit']))[0]]) }}</figcaption>
                                                @endif
                                            </figure>
                                        @endforeach
                                    </div>
                                </div>
                            </div>
                        @endif
                        {{-- What you sing and "Did you know?" are one sheet, a dashed line between them, unless Try one round stands there. --}}
                        @php($joined = ! $noTeach && $lesson['sing'] !== [] && $lesson['fact'] && ! ($tryOn && $lesson['choose']))
                        @if (! $noTeach && $lesson['sing'] !== [])
                            <div class="pp-sheet s-lesson-sing">@include('site.courses._lesson-sing', ['sing' => $lesson['sing']])
                                @if ($joined)
                                    @include('site.courses._lesson-fact', ['fact' => $lesson['fact'], 'sheet' => false])
                                @endif
                            </div>
                        @endif
                        @if ($tryOn && $lesson['choose'])
                            <div class="s-spart-panel s-lesson-panel pp-sheet pp-sheet-white">
                                <div class="s-card" data-lesson-try>
                                    <b>{{ __('site.lessons.try') }}</b>
                                    <script type="application/json" data-lesson-try-round>@json([...$lesson['choose'], 'start' => \App\Support\Http\Hosts::app('/learn/'.$lesson['id'].'?ref=lesson-try')])</script>
                                    <script type="application/json" data-lesson-try-words>@json($tryWords)</script>
                                    <button type="button" class="btn-secondary mt-2 self-start" data-lesson-try-start>{{ __('site.lessons.tryStart') }}</button>
                                </div>
                            </div>
                        @endif
                        @if ($lesson['fact'] && ! $joined)
                            @include('site.courses._lesson-fact', ['fact' => $lesson['fact'], 'sheet' => true])
                        @endif
                    </div>
                </div>
            </section>
        @endforeach

        {{-- Singing safely, with the exercise (the courses lead): the course's own line, and belting's daily cap. --}}
        <section class="s-wrap s-sec2 s-tool-guide" aria-labelledby="safe-h" data-lesson-safety>
            <div class="pp-sheet pp-sheet-lilac s-lesson-safe">
            <h2 id="safe-h">{{ __('site.lessons.safe') }}</h2>
            <p>{{ $page['safety'] ?? __('site.lessons.safe_line') }}</p>
            @if ($page['belting'])
                <p>{{ __('site.lessons.belting_cap') }}</p>
            @endif
            </div>
        </section>

        <nav class="s-wrap s-lesson-pager" aria-label="{{ __('site.lessons.pager') }}">
            <div class="s-pager pp-sheet pp-sheet-white">
            @if ($page['previous'])
                <a href="{{ $page['previous']['url'] }}" class="s-card" rel="prev"><span>{{ __('site.lessons.previous') }}</span><b>{{ $page['previous']['name'] }}</b></a>
            @else
                <a href="{{ $page['up'] }}" class="s-card"><span>{{ __('site.lessons.course') }}</span><b>{{ $page['courseName'] }}</b></a>
            @endif
            @if ($page['next'])
                <a href="{{ $page['next']['url'] }}" class="s-card s-pager-next" rel="next"><span>{{ __('site.lessons.next') }}</span><b>{{ $page['next']['name'] }}</b></a>
            @else
                <a href="{{ $page['up'] }}" class="s-card s-pager-next"><span>{{ __('site.lessons.course') }}</span><b>{{ $page['courseName'] }}</b></a>
            @endif
            </div>
        </nav>

        {{-- Fly the Song's card, only while the game is open to everyone (App\Support\Site\FlyPitch). --}}
        @include('site._fly-pitch', ['card' => \App\Support\Site\FlyPitch::card('course'), 'pictureFirst' => true])
        @include('site.tools._about', ['tie' => $ix['tie'], 'tryLink' => $ix['try_link']])

        @if (\App\Support\Site\SitePages::hubLive())
            @include('site.tools._directory')
        @endif
        @if (($correction = \App\Support\Site\Correction::here()) !== null)
            <div class="s-wrap s-fix-wrap"><x-site.correction :type="$correction['type']" :title="$correction['title']" /></div>
        @endif
        @include('site.x._dark-band', [
            'title' => \Illuminate\Support\Facades\Lang::has('site.lessons.ends.'.$slug) ? __('site.lessons.ends.'.$slug) : __('site.lessons.end'),
            'line' => __('site.lessons.end_line'),
            'button' => [$page['kind'] === 'unit' ? __('site.lessons.startUnit') : __('site.lessons.start'), $page['start']],
            'id' => 'end-h',
        ])
    </main>
    <x-site.footer :correct="false" />
    @if ($tryOn)
        <script type="module" src="/js/public/lesson-try.js"></script>
    @endif
@endsection
