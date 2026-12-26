{{-- The landing, the site's home page at / (and /es): Hillel, 2026-11-16, "make next-final the main home page", the
     design chosen from the candidates of 2026-11-15 ("combine the 3 into one": the song you can play, the showreel's look
     and the page's story).
     Its own document (not the public layout), its own sheet (css/landing.css, every class .lnf-*; the footer is the
     site's own component, dressed there) and its own script (js/public/landing.js); light and dark.
     The page scrolls like a page (Hillel, 2026-11-23: "when you scroll, you just scroll like a normal page; avoid what we
     have now where only the text scrolls"): the headline, the first lesson and the three ways in, then the showreel's
     four lanes of Amazing Grace once, played in place by the song page's own player (js/public/mixer.js, through its
     hooks) as the showreel plays it: twice through, the voices joining one by one the first time, each lane lighting as
     its voice comes in; only the recorded voices, their breaths ducked. Then how harmony clicks: lesson 1's moment, a
     chord with you inside it and a button that sings one chord of the song (js/public/landing-chord.js), and the three
     steps after it as a rail (Hillel, 2026-12-01, direction B); then free, the plans and four questions, the
     finale, the site's footer. A small player rises from the foot only while the song plays and its lanes
     have gone by. A voice is heard alone by its lane.
     Every scene's words, links and questions are here, in order, so the page reads and paints with no script.
     As the home page it carries what the public layout gives every page (the description, link card and canonical
     address, whether search may index it, the Open Graph locale, the outreach partner's line), the landing's own
     structured data, a mudeo arrival's banner and letter, the funnel (js/public/funnel.js: site_visit with its source,
     the Start links marked), the app's first screen fetched ahead, and the footer's count and heartbeat (js/public/site.js).
     Its data is the site's (App\Support\Pages\LandingStage, Landing). --}}
@php($song = $stage['title'] ?? '')
<!DOCTYPE html>
@php($web = (string) config('app.web_path'))
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}" dir="{{ __('meta.dir') }}" data-gs class="pp">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta property="og:locale" content="{{ \App\Support\Languages\SiteLanguages::ogLocale(app()->getLocale()) }}">
    {{-- Kept out of search only while the whole site is (SITE_INDEXING), as on every public page. --}}
    @if (! config('ops.indexing'))
        <meta name="robots" content="noindex">
    @endif
    <title>{{ $title }}</title>
    @include('pages._head')
    <x-site.json-ld :data="\App\Support\Site\StructuredData::landing($price, $questions)" />
    <link rel="icon" href="/icons/favicon.svg" type="image/svg+xml">
    <meta name="theme-color" content="#11163a" data-dark="#050403" data-light="#f5eee1" data-calm-dark="#11163a" data-calm-light="#f8f1e3" data-calm-night="#11163a">
    @if (config('hosts.pass_domain'))
        <meta name="theme-cookie-domain" content="{{ config('hosts.pass_domain') }}">
    @endif
    {{-- The first painting and its headline's face, fetched at once for the hour (dark is always the night) and the width
         it's shown in (App\Support\Site\GamePreload reads this; css/landing-paper.css shows them). --}}
    <meta name="calm-first" data-morning="/icons/home/sunrise.avif" data-morning-phone="/icons/home/sunrise-phone.avif" data-afternoon="/icons/home/afternoon.avif" data-afternoon-phone="/icons/home/afternoon-phone.avif" data-sunset="/icons/home/sunset.avif" data-sunset-phone="/icons/home/sunset-phone.avif" data-night="/icons/home/evening.avif" data-night-phone="/icons/home/evening-phone.avif" data-font="/fonts/alegreya-latin-800.woff2">
    {{ \App\Support\Site\GamePreload::tag() }}
    <script src="{{ \App\Support\Http\StaticVersions::url($web, '/js/theme-boot.js') }}"></script>
    {{-- Play answers from the moment it's seen: a press before the player is up is kept for it. --}}
    <script src="{{ \App\Support\Http\StaticVersions::url($web, \App\Support\Http\StaticVersions::EARLY_PRESS) }}"></script>
    {{-- css/landing.css, css/paper.css (the pieces every public page shares) and css/landing-paper.css in one, without their
         comments (App\Support\Site\HomeCss). The last is
         Hillel's painted home of 2026-12-24: paper, torn edges and the valley from morning to night. --}}
    <link rel="stylesheet" href="{{ \App\Support\Site\HomeCss::url($web, 'home') }}">
    {{-- Language and appearance's own rules, as the site's sheet has them (css/look-menu.css, the same way). --}}
    <link rel="stylesheet" href="{{ \App\Support\Site\HomeCss::url($web, 'look') }}">
</head>
<body>
    <a class="lnf-skip" href="#lnf-s0">{{ __('landing.skip') }}</a>
    {{-- Someone who came by an organization's outreach link (a known o- tag; Landing::links): one quiet line to the
         partner offer, above everything else, as on every public page. --}}
    @if (is_string($links['partner'] ?? null) || $mudeo)
        <div class="lnf-notes" data-lnf-note>
            @if (is_string($links['partner'] ?? null))
                <p class="lnf-note-bar"><span>{{ __('pages.site.partner_line') }}</span> <a href="{{ $links['partner'] }}" class="lnf-lk">{{ __('pages.site.partner_link') }}</a></p>
            @endif
            {{-- A mudeo arrival (the email's link): the line that says where they've landed, and the way to the letter. --}}
            @if ($mudeo)
                <div class="lnf-note-bar" role="region" aria-label="{{ __('pages.landing.mudeo.eyebrow') }}">
                    <p>{{ __('pages.landing.mudeo.banner') }} <a href="#mudeo" class="lnf-lk">{{ __('pages.landing.mudeo.banner_link') }}</a></p>
                </div>
            @endif
        </div>
    @endif
    {{-- The whole page is the player's: the lanes and the dock are both inside it, so the dock plays from any scene. --}}
    <div class="lnf" id="lnf" data-lnf data-player data-beats="{{ $stage['beats'] ?? 0 }}" data-passes="{{ \App\Support\Pages\LandingStage::PASSES }}" @if ($stage !== null) style="--beats: {{ $stage['beats'] }}" @endif>
        @if ($stage !== null)
            @php($songData = $stage['song'])
            <script type="application/json" data-song>@json($songData)</script>
        @endif
        <header class="lnf-top" data-lnf-top>
            <a href="/" class="lnf-logo s-brand" aria-label="{{ __('landing.home') }}">{{ \App\Support\Site\Icons::hat() }}{{ \App\Support\Site\Icons::mark(26) }}<span>{{ __('meta.brand') }}</span></a>
            <nav class="lnf-nav" aria-label="{{ __('landing.pages') }}">
                <a href="/songs">{{ __('pages.nav.songs') }}</a>
                <a href="/courses">{{ __('pages.nav.courses') }}</a>
                <a href="{{ $toolsUrl }}">{{ __('pages.nav.tools') }}</a>
                <a href="/pricing">{{ __('pages.nav.pricing') }}</a>
            </nav>
            {{-- Language and appearance, the site header's own pill (Hillel, 2026-11-16: "combine the two buttons"). --}}
            <x-site.look-menu class="lnf-look" />
            <a href="{{ $links['app'] }}" class="lnf-open">{{ __('pages.nav.open_app') }}</a>
        </header>

        <main>
            <div class="lnf-stage" data-lnf-stage role="group" aria-label="{{ __('landing.stage', ['song' => $song]) }}">
                <div class="lnf-bg" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>

                {{-- 0, the overture (the consultant's front page that Hillel approved as the blueprint, 2026-11-23, in our
                     own look): the headline, the first lesson as the way in, the song to press play on, and who it's
                     for, each with its one next step. --}}
                <section class="lnf-sc" id="lnf-s0" data-s="0" aria-labelledby="lnf-h0">
                    <div class="lnf-cap">
                        <div class="lnf-pa lnf-sky" aria-hidden="true"><i class="lnf-glow"></i><i class="pp-tear"></i></div>
                        {{-- The promise and what makes it so (Hillel's lede A, 2026-11-23): the guide voice. --}}
                        <div class="lnf-hgroup">
                            <h1 id="lnf-h0" class="lnf-h1"><span>{{ __('landing.hero.before') }}</span> <em>{{ __('landing.hero.em') }}</em></h1>
                            <p class="lnf-say lnf-lede">{{ __('landing.hero.lede') }}</p>
                        </div>
                        <div>
                            <div class="lnf-go">
                                {{-- The way in: lesson 1, and what it gives (docs/coming-back-plan.md, item 4). --}}
                                <a href="{{ $links['start'] }}" class="lnf-try" data-funnel-start><span><b>{{ __('landing.hero.try') }}</b><small>{{ __('landing.hero.try_short') }}</small></span> <x-site.icon name="arrow" size="18" /></a>
                                @if ($stage !== null)
                                    {{-- What a press commits to: the song, how many voices, how long. --}}
                                    <button type="button" class="lnf-play" data-lnf-play><span class="lnf-orb bubble" aria-hidden="true"><span class="lnf-i-play"><x-site.icon name="play" size="22" /></span><span class="lnf-i-stop"><x-site.icon name="stop" size="22" /></span></span><span class="lnf-play-w"><span class="lnf-i-play">{{ __('landing.play', ['song' => $song]) }}</span><span class="lnf-i-stop">{{ __('landing.stop', ['song' => $song]) }}</span><small class="lnf-meta">{{ __('landing.play_meta', ['count' => count($stage['lanes']), 'length' => $stage['seconds']]) }}</small><small class="lnf-load" data-lnf-load data-loading="{{ __('landing.loading') }}" data-failed="{{ __('landing.failed') }}"></small></span></button>
                                @endif
                            </div>
                        </div>
                    </div>
                    {{-- The song you can play, on its own sheet of paper right under the promise (Hillel's drawing, 2026-12-24). Its
                         name and Play stand over the lanes in the calm look; game mode has them in its first screen. --}}
                    @if ($stage !== null)
                        <div class="lnf-player pp-sheet pp-sheet-white">
                            <div class="lnf-pa lnf-song">
                                <button type="button" class="lnf-song-go" data-lnf-play aria-label="{{ __('pages.landing.hero.play') }}" data-label-play="{{ __('pages.landing.hero.play') }}" data-label-stop="{{ __('pages.landing.hero.stop') }}"><span class="lnf-i-play"><x-site.icon name="play" size="30" /></span><span class="lnf-i-stop"><x-site.icon name="stop" size="26" /></span></button>
                                <div>
                                    <h2 class="lnf-song-h">{{ $song }}</h2>
                                    <p><span class="lnf-meta">{{ __('landing.play_meta', ['count' => count($stage['lanes']), 'length' => $stage['seconds']]) }}</span><span class="lnf-load" data-lnf-load data-loading="{{ __('landing.loading') }}" data-failed="{{ __('landing.failed') }}"></span></p>
                                </div>
                            </div>
                            {{-- The four lanes, in every scene of the stage: a lane is one button (hear this voice alone, again for
                                 all four), its notes as glass gems with their syllables, and the way to learn that part. --}}
                            <div class="lnf-world">
                                <div class="lnf-deck" role="group" aria-label="{{ __('landing.voices') }}" data-lnf-lanes>
                                    @foreach ($stage['lanes'] as $lane)
                                        <div class="lnf-ln lnf-v{{ $lane['n'] }}" data-learn="{{ $lane['learn'] }}" data-voice="{{ $lane['key'] }}" data-name="{{ mb_strtolower($lane['name']) }}" data-title="{{ $lane['name'] }}" data-join="{{ $stage['joins'][$lane['key']] ?? 0 }}">
                                            <button type="button" class="lnf-hit" data-sounds data-hear-alone aria-pressed="false" aria-label="{{ __('pages.landing.hero.hear_only', ['part' => mb_strtolower($lane['name'])]) }}" data-label="{{ __('pages.landing.hero.hear_only', ['part' => mb_strtolower($lane['name'])]) }}" data-label-back="{{ __('pages.landing.hero.hear_all_back') }}"></button>
                                            <div class="lnf-tr" aria-hidden="true">
                                                @foreach ($lane['notes'] as $note)
                                                    <span class="lnf-g gem-note" data-b="{{ $note['beat'] }}" data-l="{{ $note['length'] }}" style="--b: {{ $note['beat'] }}; --l: {{ $note['length'] }}; --y: {{ $note['y'] }}"><span class="gem-word">{{ $note['text'] }}</span></span>
                                                @endforeach
                                                {{-- Your pitch as Sing draws it, shown in the Sing along scene, up to where the song is. --}}
                                                @if ($loop->first && $lane['trace'] !== '')
                                                    <span class="lnf-trace"><svg viewBox="0 0 {{ $stage['beats'] }} 1" preserveAspectRatio="none" focusable="false"><path d="{{ $lane['trace'] }}" /></svg></span>
                                                @endif
                                            </div>
                                            {{-- The lane's words and its control. The name and role are plain words; the chips say
                                                 where the story is, as flat tags; Solo is drawn as a control (the lane itself is the
                                                 button, so the whole lane answers a tap; pressed, it says "Solo on"). The lane's
                                                 button already names the voice, so this is for the eye only. --}}
                                            <div class="lnf-lb" aria-hidden="true">
                                                <b><span class="lnf-orb bubble bubble-sm">{{ mb_substr($lane['name'], 0, 1) }}</span>{{ $lane['name'] }}<i class="lnf-mt"><i></i><i></i><i></i><i></i></i></b>
                                                <small>{{ __('pages.landing.hero.roles.'.$lane['key']) }}</small>
                                                <span class="lnf-do">
                                                    <span class="lnf-solo"><x-site.icon name="headphones" size="14" /><span class="lnf-solo-off">{{ __('landing.solo') }}</span><span class="lnf-solo-on">{{ __('landing.solo_on') }}</span></span>
                                                </span>
                                                @if ($loop->first)
                                                    <span class="lnf-chip" data-chip="2">{{ __('landing.sing.chip') }}</span>
                                                @endif
                                                @if ($loop->iteration === 3)
                                                    <span class="lnf-chip lnf-chip-rec" data-chip="3">{{ __('pages.landing.steps.record.recording') }}</span>
                                                @else
                                                    <span class="lnf-chip" data-chip="{{ $loop->iteration < 3 ? '3 4' : '4' }}">{{ __('pages.landing.steps.voice.you') }}</span>
                                                @endif
                                                @if ($loop->iteration === 3)
                                                    <span class="lnf-chip" data-chip="4">{{ __('pages.landing.steps.voice.you') }}</span>
                                                @endif
                                            </div>
                                        </div>
                                    @endforeach
                                    <i class="lnf-beam" aria-hidden="true"></i>
                                </div>
                            </div>
                            <div class="lnf-foot">
                                {{-- Who is heard, then who wrote it, each in full on its own line, wrapping where it must (Hillel,
                                     2026-11-24: the credit is never cut short). The song's credit is written in English, so a page
                                     in another language says the singers' line alone. --}}
                                @if ($stage['credit'] !== null || $stage['credited'] !== null)
                                    <p class="lnf-cred">
                                        <span>{{ $stage['credit'] ?? $stage['credited'] }}</span>
                                        @if (app()->getLocale() === 'en' && $stage['credit'] !== null && $stage['song_credit'] !== null)
                                            <span>{{ $stage['song_credit'] }}</span>
                                        @endif
                                    </p>
                                @endif
                            </div>
                            {{-- What is being heard, as the song builds: who sings, who has just joined, then all four (the
                                 script writes it and tells a screen reader the same words). --}}
                            <p class="lnf-now" aria-hidden="true" data-lnf-now data-first="{{ __('landing.build.first', ['part' => ':part']) }}" data-join="{{ __('landing.build.join', ['part' => ':part']) }}" data-all="{{ __('landing.build.all') }}" data-alone="{{ __('landing.build.alone', ['part' => ':part']) }}"></p>
                        </div>
                    @endif
                    {{-- What there is, by its real numbers, each a way in: right under the song (Hillel's redesign of the page, 2026-12-24). --}}
                    <div class="lnf-slabs">
                        @foreach (['courses' => '/courses', 'songs' => '/songs', 'tools' => $toolsUrl] as $key => $href)
                            @php($slab = (array) \Illuminate\Support\Facades\Lang::get('landing.free.'.$key))
                            <a href="{{ $href }}" class="lnf-slab lnf-v{{ $loop->iteration === 1 ? 1 : ($loop->iteration === 2 ? 3 : 4) }}">
                                <strong>{{ $counts[$key] }}</strong>
                                <b>{{ $slab[0] }}</b>
                                <span>{{ $slab[1] }}</span>
                                <i aria-hidden="true"><x-site.icon name="arrow" size="18" /></i>
                            </a>
                        @endforeach
                    </div>
                    {{-- Find your path: learners, singers making their own a cappella, and leaders preparing a choir,
                         each with what they get and its one next step, the choir's way in on the first screen. Singers
                         hear of Hear yourself as a choir while it's live (own_choir). A step into the app says so. --}}
                    {{-- The learner's line is lesson 1's chord moment: while the onb1 experiment enrols, its control arm
                         gets no chord moment, so it waits until funnel.js knows this device's arm isn't the control. --}}
                    @php($chordTest = (($funnel['experiment']['id'] ?? null) === 'onb1') && ($funnel['experiment']['enrol'] ?? false))
                    <nav class="lnf-paths" aria-labelledby="lnf-paths-h">
                        <h2 id="lnf-paths-h" class="lnf-paths-h">{{ __('landing.paths.label') }}</h2>
                        <svg class="lnf-pa lnf-way" viewBox="0 0 640 70" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M8 40C120 4 220 70 340 34S540 6 622 44" stroke-width="5" stroke-dasharray="1 14" /><path d="M606 30l18 16-24 6" stroke-width="4" /></svg>
                        <ul>
                            @foreach (['learn' => ['/for/learners', false, 'go'], 'make' => ['/for/singers', false, 'go'], 'lead' => ['/for/choir-directors?ref=for-choirs-landing', false, 'go']] as $key => [$href, $inApp, $go])
                                <li class="lnf-path lnf-v{{ $loop->iteration === 1 ? 1 : ($loop->iteration === 2 ? 3 : 4) }}">
                                    <a href="{{ $href }}" data-lnf-path="{{ $key }}"@if ($go !== 'go') data-lnf-go-title @endif>
                                        {{-- The paper and the picture lean; the words stay level. --}}
                                        <i class="lnf-lean pp-sheet pp-sheet-white" aria-hidden="true"></i>
                                        <picture class="lnf-pa"><source type="image/avif" srcset="/icons/home/path-{{ $key }}.avif"><img src="/icons/home/path-{{ $key }}.webp" alt="" width="680" height="408" loading="lazy" decoding="async"></picture>
                                        <small class="lnf-who">{{ __('landing.paths.'.$key.'.eyebrow') }}@if ($key === 'learn' && filled(__('landing.paths.learn.badge'))) <i class="lnf-badge">{{ __('landing.paths.learn.badge') }}</i>@endif</small>
                                        <b>{{ __('landing.paths.'.$key.'.who') }}</b>
                                        <span @if ($key === 'learn' && $chordTest) hidden data-variant-except="onb1-a" @endif>{{ __('landing.paths.'.$key.'.what') }}</span>
                                        <em>{{ __('landing.paths.'.$key.'.'.$go) }}@if ($inApp) <small class="lnf-app">{{ __('landing.paths.app') }}</small>@endif <x-site.icon name="arrow" size="16" /></em>
                                    </a>
                                </li>
                            @endforeach
                        </ul>
                    </nav>
                </section>

                {{-- How harmony clicks (Hillel, 2026-12-01: "B: one moment, then a rail"; ai-marketing's words): lesson 1's
                     moment first, a chord with you inside it, and a button that sings one chord of the song from its recorded
                     voices (js/public/landing-chord.js: the middle voice alone, then the two guides around it); then the three
                     steps after it, as a rail. The chord's rows are the three voices it plays, top to bottom. --}}
                <div class="lnf-steps">
                    <section class="lnf-sc lnf-moment" id="lnf-s1" data-s="1" aria-labelledby="lnf-h1">
                        <div class="lnf-steps-h">
                            <p class="lnf-kick">{{ __('landing.moment.kick') }}</p>
                            <h2 id="lnf-h1" class="lnf-h2">{{ __('landing.moment.title_before') }} <em>{{ __('landing.moment.title_em') }}</em></h2>
                        </div>
                        <div class="lnf-glass pp-sheet pp-sheet-white lnf-chord-card" data-chord-moment data-alone="{{ __('landing.moment.alone') }}" data-chord="{{ __('landing.moment.chord') }}">
                            <p class="lnf-chord-k">{{ __('landing.moment.lesson') }}</p>
                            <h3 class="lnf-chord-t">{{ __('landing.moment.title') }}</h3>
                            <div class="lnf-chord" aria-hidden="true">
                                @foreach ([['top', 1, 'guide'], ['you', 2, 'you'], ['low', 3, 'guide']] as [$row, $v, $who])
                                    <div @class(['lnf-chord-row', 'lnf-v'.$v, 'lnf-chord-you' => $who === 'you']) data-chord-row="{{ $row }}">
                                        <span class="lnf-chord-who">@if ($who === 'you')<span class="lnf-orb bubble bubble-sm">{{ mb_substr(__('landing.moment.you'), 0, 1) }}</span>@endif{{ __('landing.moment.'.$who) }}</span>
                                        <span class="gem-note" @if ($who === 'you') data-ring @endif></span>
                                    </div>
                                @endforeach
                            </div>
                            <p class="lnf-chord-say">{{ __('landing.moment.body') }}</p>
                            @if ($stage !== null)
                                <button type="button" class="lnf-chord-go" data-chord-play data-label-stop="{{ __('landing.moment.stop') }}" hidden>
                                    <span class="lnf-orb bubble lnf-v2" aria-hidden="true"><span class="lnf-chord-play"><x-site.icon name="play" size="16" /></span><span class="lnf-chord-stop"><x-site.icon name="stop" size="16" /></span></span>
                                    <span class="lnf-chord-w">{{ __('landing.moment.hear', ['song' => $song]) }}</span>
                                </button>
                            @endif
                        </div>
                    </section>
                    <section class="lnf-sc lnf-then" aria-labelledby="lnf-then-k">
                        <p class="lnf-kick" id="lnf-then-k">{{ __('landing.rail.kick') }}</p>
                        <ol>
                            @foreach (['apart', 'ear', 'every'] as $i => $key)
                                <li id="lnf-s{{ $i + 2 }}" data-s="{{ $i + 2 }}" @class(['lnf-v'.[1, 3, 4][$i]])>
                                    <div class="lnf-pa lnf-pic lnf-pic-{{ $key }}" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
                                    <h3><span class="lnf-orb bubble" aria-hidden="true">{{ $i + 1 }}</span>{{ __('landing.rail.'.$key.'.title') }}</h3>
                                    <p>{{ __('landing.rail.'.$key.'.body') }}</p>
                                </li>
                            @endforeach
                        </ol>
                    </section>
                </div>
            </div>

            {{-- Then free, the plans and the questions, the finale. --}}
            <div class="lnf-tail" data-lnf-tail>
                {{-- 5, free to learn: the first step, and the free lessons beside it. --}}
                <section class="lnf-sc" id="lnf-s5" data-s="5" aria-labelledby="lnf-h5">
                    <div class="lnf-pa lnf-gold" aria-hidden="true">
                        <picture><source type="image/avif" srcset="/icons/home/golden.avif"><img src="/icons/home/golden.webp" alt="" width="1440" height="636" loading="lazy" decoding="async"></picture>
                        <i class="pp-tear pp-tear-up"></i><i class="pp-tear"></i>
                    </div>
                    <div class="lnf-cap">
                        <h2 id="lnf-h5" class="lnf-h2">{{ __('landing.free.before') }} <em>{{ __('landing.free.em') }}</em></h2>
                        <p class="lnf-say">{{ __('landing.free.body') }}</p>
                    </div>
                    {{-- Lesson 1, previewed (the UX review's item, 2026-11-23): its last step as the app shows it, in the app's
                         own words, still and without the mic; an example note, said so. the first lesson beside it. --}}
                    <div class="lnf-lessonrow">
                    <figure class="lnf-glass pp-sheet pp-sheet-white lnf-lesson">
                        <div class="lnf-ls-card" aria-hidden="true">
                            <p class="lnf-ls-top"><span>{{ \App\Support\Site\AppWords::fill('course.lessonNumber', ['number' => 1]) }}</span><span class="lnf-ls-bars"><i></i><i></i></span></p>
                            <p class="lnf-ls-ask">{{ \App\Support\Site\AppWords::get('capture.listening') }}</p>
                            <span class="lnf-ls-lane"><i class="gem-note"></i></span>
                            <p class="lnf-ls-is">{{ \App\Support\Site\AppWords::get('results.note.yours') }}</p>
                            {{-- The note as the app names it in the page's language (js/note-names.js: Spanish reads fixed Do). --}}
                            <p class="lnf-ls-note" translate="no">{{ app()->getLocale() === 'es' ? 'La3' : 'A3' }}</p>
                            <p class="lnf-ls-suits">{{ \App\Support\Site\AppWords::get('listening.suits.highMiddle') }}</p>
                        </div>
                        @if (trans()->has('landing.lesson.caption'))
                            <figcaption>{{ __('landing.lesson.caption') }}</figcaption>
                        @endif
                    </figure>
                    </div>
                    <div class="lnf-go lnf-after"><a href="{{ $links['start'] }}" class="lnf-prim" data-funnel-start>{{ __('landing.hero.try') }} <small class="lnf-app">{{ __('landing.paths.app') }}</small> <x-site.icon name="arrow" size="18" /></a>
                        <a href="/for/learners" class="lnf-arrow lnf-more"><span>{{ __('landing.paths.learn.go') }}</span><x-site.icon name="arrow" size="16" /></a>
                        @if (\App\Support\Pages\Carols::linked() || \App\Support\Site\SitePages::forOpen('guitarists-and-ukulele-players'))
                            <div class="lnf-also">
                                {{-- The landing's one seasonal line (Hillel, 2026-11-10), quiet; it hides by itself after 26 December
                                     (Carols::linked). --}}
                                @if (\App\Support\Pages\Carols::linked())
                                    <a href="{{ \App\Support\Pages\Carols::PATH }}" class="lnf-arrow lnf-carols"><span>{{ __('pages.landing.carols') }}</span><x-site.icon name="arrow" size="16" /></a>
                                @endif
                                {{-- Play along's one line, only while guitar and ukulele players' page is there (the play_along switch;
                                     docs/play-along-plan.md), laid out as the carols line is. --}}
                                @if (\App\Support\Site\SitePages::forOpen('guitarists-and-ukulele-players'))
                                    <a href="/for/guitarists-and-ukulele-players" class="lnf-arrow lnf-carols" data-play-along-line><span>{{ __('landing.free.play_along') }}</span><x-site.icon name="arrow" size="16" /></a>
                                @endif
                            </div>
                        @endif
                    </div>
                    {{-- (No Game mode card: the top line's switch is the one way in, Hillel, 2026-11-24.) --}}
                    <div class="lnf-floor" aria-hidden="true"><span><i></i><i></i><i></i><i></i></span></div>
                </section>

                {{-- Fly the Song, the one page where it has a section: only while the game is open to everyone (App\Support\Site\FlyPitch). --}}
                @include('site._fly-pitch', ['card' => \App\Support\Site\FlyPitch::card('home'), 'pitchHome' => true])
                {{-- 6, choir directors (Hillel's 2026-11-24 design): the promise, their way in, and the director's view as a
                     picture (made-up singers, said so; their parts and how far each has got). --}}
                {{-- "Choir plans from $149 a year.", the pointer's own last sentence, in the visitor's currency. --}}
                @php($choirPointer = \App\Support\Site\Teams::seats() ? strtr(__('pages.pricing.plans_choirs_pointer'), \App\Support\Site\ChoirPlans::prices($price['currency'] ?? 'usd')) : null)
                @php($choirPrice = $choirPointer === null ? null : trim((string) preg_replace('/^[^?]*\?/u', '', $choirPointer)))
                @php([$dPlain, $dAccent] = \App\Support\Site\PathPages::split((string) __('site.for_directors.headline')))
                <section class="lnf-sc lnf-dirband pp-sheet" id="lnf-s6" data-s="6" aria-labelledby="lnf-h6">
                    <div class="lnf-cap">
                        <p class="lnf-kick">{{ __('landing.paths.lead.eyebrow') }}</p>
                        <h2 id="lnf-h6" class="lnf-h2">{{ $dPlain }} <em>{{ $dAccent }}</em></h2>
                        <p class="lnf-say">{{ __('landing.paths.lead.what') }} {{ \App\Support\Site\Teams::text('site.for_directors.note') }}</p>
                        <div class="lnf-go"><a href="/for/choir-directors?ref=for-choirs-landing" class="lnf-prim">{{ __('landing.paths.lead.who') }} <x-site.icon name="arrow" size="18" /></a>@if ($choirPrice !== null) <span class="lnf-pa lnf-from">{{ $choirPrice }}</span>@endif</div>
                    </div>
                    <figure class="lnf-glass pp-sheet pp-sheet-white lnf-board">
                        <div aria-hidden="true">
                            <p class="lnf-board-h"><b>{{ $song }}</b></p>
                            <table class="lnf-board-parts">
                                <thead><tr><th>{{ __('landing.board.part') }}</th><th>{{ __('landing.board.singer') }}</th><th>{{ __('landing.board.progress') }}</th></tr></thead>
                                <tbody>
                                    @foreach (['soprano', 'alto', 'tenor', 'bass'] as $part)
                                        @php($member = collect((array) \Illuminate\Support\Facades\Lang::get('pages.site.choir_demo.members'))->first(static fn (array $m): bool => $m[1] === $part))
                                        <tr @class(['lnf-v'.$loop->iteration, 'lnf-board-none' => $member === null])>
                                            <th><i class="lnf-dot">{{ mb_substr(__('pages.landing.hero.parts.'.$part), 0, 1) }}</i> {{ __('pages.landing.hero.parts.'.$part) }}</th>
                                            @if ($member !== null)
                                                <td><b>{{ $member[0] }}</b></td><td><span data-status="{{ $member[2] }}">{{ __('pages.site.choir_demo.status.'.$member[2]) }}</span></td>
                                            @else
                                                <td colspan="2">{{ __('site.for_directors.view.nobody') }}</td>
                                            @endif
                                        </tr>
                                    @endforeach
                                </tbody>
                            </table>
                        </div>
                        <figcaption>{{ __('site.for_directors.view.caption') }}</figcaption>
                    </figure>
                </section>

                {{-- 7, the plans: the landing's own prices and lists, Free across the page and Plus under it. --}}
                <section class="lnf-sc" id="lnf-s7" data-s="7" aria-labelledby="lnf-h7">
                    <div class="lnf-cap">
                        <h2 id="lnf-h7" class="lnf-h2 lnf-h2-two">{{ __('landing.plans.title') }} <em>{{ __('landing.plans.title_more') }}</em></h2>
                        <p class="lnf-say">{{ \App\Support\Site\Teams::text('landing.plans.body') }} <a href="/pricing" class="lnf-lk lnf-ar">{{ __('pages.landing.plans_compare') }}</a>
                            {{-- While choir_seats is on, a choir group is its own yearly plan, not Plus: asked first, then the way there. --}}
                            @if ($choirPointer !== null)
                                <span class="lnf-choirs"><b>{{ $choirPrice === $choirPointer ? '' : trim(mb_substr($choirPointer, 0, -mb_strlen($choirPrice))) }}</b> <a href="/for/choir-directors?ref=for-choirs-landing">{{ $choirPrice }}</a></span>
                            @endif
                        </p>
                    </div>
                    @php($replace = [':free_songs' => (string) $plans['freeSongs'], ':free_storage' => $plans['freeStorage'], ':storage' => $plans['storage']])
                    <div class="lnf-money">
                        <div class="lnf-plans">
                            <div class="lnf-glass pp-sheet pp-sheet-white lnf-plan">
                                <h3>{{ __('pages.landing.plans_free') }}</h3>
                                <p class="lnf-price">{{ \App\Support\Pages\Prices::format(0, $price['currency']) }}</p>
                                <p class="lnf-note">{{ __('pages.landing.plans_free_note') }}</p>
                                <ul>
                                    {{-- Every course is free, one line; the beginner course alone until the courses open (plus_courses), as on /pricing. --}}
                                    @foreach (\App\Support\Pages\Landing::list('plans_free_list', $replace, ai: false) as $line)
                                        <li><x-site.icon name="check" size="16" />{{ $loop->first && ! app(\App\Support\Flags::class)->on('plus_courses') ? __('pages.landing.plans_free_beginner') : $line }}</li>
                                    @endforeach
                                </ul>
                                <a href="{{ $links['start'] }}" class="lnf-pa lnf-plan-go" data-funnel-start>{{ __('landing.hero.try') }} <x-site.icon name="arrow" size="18" /></a>
                            </div>
                            <div class="lnf-glass pp-sheet pp-sheet-white lnf-plan lnf-plus">
                                <svg class="lnf-pa lnf-star" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.3 5.9 20.6l1.4-6.8L2.2 9.1l6.9-.8z" /></svg>
                                <h3>{{ __('pages.landing.plans_plus') }} @unless ($plans['checkoutOpen'])<span class="lnf-soon">{{ __('pages.landing.plans_soon') }}</span>@endunless</h3>
                                {{-- The monthly price, the yearly beside it (the marketing review, 2026-11-22). --}}
                                {{-- Plus by the year, as /pricing's yearly card says it (Hillel, 2026-11-24): what it comes to a month, then
                                     what's billed once a year, in the visitor's currency. --}}
                                <p class="lnf-price">{{ $price['yearAsMonth'] }} <small>{{ __('pages.landing.plans_month') }}</small></p>
                                <p class="lnf-note">{{ __('pages.landing.plans_billed_year', ['year' => $price['year']]) }} @unless ($plans['checkoutOpen']){{ __('pages.landing.plans_paused') }}@endunless</p>
                                <a href="/pricing" class="lnf-pa lnf-compare">{{ __('pages.landing.plans_compare') }} <x-site.icon name="arrow" size="18" /></a>
                                @php($gains = \App\Support\Pages\Landing::list('plans_plus_list', ai: false))
                                <ul style="--rows: {{ (int) ceil(count($gains) / 2) }}">
                                    @foreach ($gains as [$gain, $fact])
                                        <li><x-site.icon name="check" size="16" /><span><b>{{ $gain }}</b> {{ strtr($fact, $replace) }}</span></li>
                                    @endforeach
                                </ul>
                            </div>
                        </div>
                    </div>
                    <div class="lnf-floor" aria-hidden="true"><span><i></i><i></i><i></i><i></i></span></div>
                </section>

                {{-- The four questions, a section of their own (Hillel's redesign, 2026-12-24). --}}
                <section class="lnf-sc lnf-asks" aria-labelledby="lnf-h-asks">
                    <h2 id="lnf-h-asks" class="lnf-h2">{{ __('pages.landing.faq_title') }}</h2>
                    <div class="lnf-faq">
                        @foreach ($questions as $qa)
                            <details class="lnf-glass" name="lnf-faq">
                                <summary>{{ $qa[0] }}<span aria-hidden="true"><span class="lnf-plus-i"><x-site.icon name="plus" size="16" /></span><span class="lnf-minus-i"><x-site.icon name="minus" size="16" /></span></span></summary>
                                <p>{{ $qa[1] }}</p>
                            </details>
                        @endforeach
                    </div>
                </section>

                {{-- 8, the close: the five marketing pages' one closing band (components/site/close-band.blade.php; Hillel,
                     2026-11-16, of what the old landing had: bring back only "Explore Stackapella"), dressed by this page's
                     sheet: the mark's four bars, the page's line, the first lesson (its button says it needs no account), and the other four pages. --}}
                <x-site.close-band page="home" :href="$links['start']" funnel :start="__('landing.hero.try')" :cue="__('landing.close_cue')" class="lnf-sc lnf-close" id="lnf-s8" data-s="8" late>
                    <span class="lnf-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
                </x-site.close-band>
                {{-- A mudeo arrival's letter (the email's link leads here). --}}
                @if ($mudeo)
                    <section class="lnf-sc lnf-letter" id="mudeo" aria-labelledby="mudeo-h">
                        <div>
                            <p class="lnf-kick">{{ \App\Support\Site\Icons::mark(24) }} {{ __('pages.landing.mudeo.eyebrow') }}</p>
                            <h2 id="mudeo-h" class="lnf-h2 lnf-h2-two">{{ __('pages.landing.mudeo.title') }}</h2>
                        </div>
                        <div>
                            @foreach ($mudeoLetter as $paragraph)
                                <p class="lnf-say">{{ $paragraph }}</p>
                            @endforeach
                            <p class="lnf-say"><b>{{ __('pages.landing.mudeo.signature') }}</b></p>
                        </div>
                    </section>
                @endif
            </div>
        </main>
        {{-- The site's own foot (its links to every part of the site, its count and its script), dressed by this page's sheet. --}}
        <div class="lnf-foot-wrap"><x-site.footer :quiet="false" /></div>

        {{-- The dock, in every scene and down the page: the play disc (the player's own button), the time, the line being
             sung with the next under it, and Start singing. --}}
        @if ($stage !== null)
            <div class="lnf-dock" role="group" aria-label="{{ __('landing.dock', ['song' => $song]) }}">
                <i class="lnf-rail" aria-hidden="true"></i>
                <div class="lnf-tp">
                    <button type="button" class="lnf-disc lnf-orb bubble" data-play aria-label="{{ __('pages.landing.hero.play') }}" data-label-play="{{ __('pages.landing.hero.play') }}" data-label-stop="{{ __('pages.landing.hero.stop') }}"><span class="lnf-i-play"><x-site.icon name="play" size="20" /></span><span class="lnf-i-stop"><x-site.icon name="stop" size="20" /></span></button>
                    <span class="lnf-time"><span class="lnf-sr">{{ __('landing.time') }}</span> <span data-time>0:00 / {{ $stage['seconds'] }}</span></span>
                    {{-- How far the recorded voices' download is, while a press waits for them (the script writes it; a failure
                         is said over the disc, by the player). --}}
                    <span class="lnf-load" aria-hidden="true" data-lnf-load="dock" data-loading="{{ __('landing.loading') }}"></span>
                </div>
                <div class="lnf-words" translate="no" data-lnf-words>
                    @foreach ($stage['phrases'] as $phrase)
                        <p class="lnf-line" data-from="{{ $phrase['from'] }}" data-to="{{ $phrase['to'] }}" @unless ($loop->first) hidden @endunless>@foreach ($phrase['words'] as $word)<span data-b="{{ $word['beat'] }}">{{ $word['text'] }}</span> @endforeach</p>
                    @endforeach
                    <p class="lnf-next" data-lnf-next aria-hidden="true">{{ implode(' ', array_column($stage['phrases'][1]['words'] ?? [], 'text')) }}</p>
                </div>
                <a href="{{ $links['start'] }}" class="lnf-start" data-funnel-start><span>{{ __('pages.landing.start') }}</span> <small class="lnf-app">{{ __('landing.paths.app') }}</small></a>
            </div>
            <p class="lnf-sr" role="status" aria-live="polite" data-lnf-live data-playing="{{ __('landing.live.playing', ['song' => $song]) }}" data-stopped="{{ __('landing.live.stopped') }}" data-alone="{{ __('landing.live.alone', ['part' => ':part']) }}" data-all="{{ __('landing.live.all') }}"></p>
        @endif
    </div>

    {{-- The player's words for loading, a slow load and a failure (js/public/play-state.js reads them by this id, shows
         them and says them to a screen reader): here the load is the recorded voices' download. --}}
    <template id="s-play-words" data-loading="{{ __('landing.loading') }}" data-slow="{{ __('pages.site.play_slow') }}" data-failed="{{ __('landing.failed') }}"></template>
    {{-- The app's first screen, fetched while the visitor reads: timing only. --}}
    @include('site._app-prefetch', ['prefetch' => \App\Support\Site\AppPrefetch::landing()])
    {{-- The funnel (the backend's $funnel): whether counts are on, and the experiment enrolling, if any. --}}
    @php($funnelData = $funnel ?? ['counts' => false, 'experiment' => null])
    <script type="application/json" data-funnel>@json($funnelData)</script>
    <script type="module" src="/js/public/funnel.js"></script>
    <script type="module" src="/js/public/mixer.js"></script>
    <script type="module" src="/js/public/landing.js"></script>
    <script type="module" src="/js/public/landing-chord.js"></script>
</body>
</html>
