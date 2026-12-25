{{-- About (/about), in the redesign's sections: Hillel's own note on why Stackapella exists (his
     words, signed, approved as is) in a reading column; who made it, his three music apps and two
     old videos (Hillel, 2026-10-30); its promises on the ink band (Hillel: yes);
     the company as facts; that it's open source (once the open_source flag is on); for mudeo's
     singers alone (MudeoArrival), where it came from; and the last word. In Hillel's 2026-12 About design (design-rules.md,
     "Site style"): the note beside the title, signed with his initials; the three apps as a timeline of discs, each video
     under its app; the promises as cards; open source beside the company's facts; the last word as a rounded band. --}}
@extends('public.layout')

@section('sky', 'night')

@section('head')
    @include('pages._head')
@endsection

{{-- Painted (Hillel, 2026-12-24; css/paper-about.css): the lake at night behind the title and the top of the note, the note and the promises on
     paper, a small painting under the title on a wide screen, the last word in the night. --}}
@section('paper', 'paper-about')
@php($red = fn (string $title): \Illuminate\Support\HtmlString => \App\Support\Site\Title::red($title, \App\Support\Site\Title::tail($title)))

@section('content')
    <x-site.header :app-url="$links['app']" />
    <main class="sr-about">
        <section class="s-featurehead s-abouthead sr-about-top pp-top pp-on-night" aria-labelledby="page-h">
            <x-site.sky hour="night" flip at="--sa:.62" />
            <div class="s-wrap sr-about-head">
            <div>
                <p class="s-eyebrow"><span class="s-dots" aria-hidden="true">@foreach ([1, 2, 3, 4] as $n)<b class="s-v{{ $n }}"></b>@endforeach</span>{{ __('site.about.eyebrow') }}</p>
                <h1 id="page-h">{{ \App\Support\Site\Title::red(__('site.about.note_heading'), 'Stackapella') }}</h1>
                <p class="s-lede">{{ __('site.about.lead') }}</p>
                <div class="sr-about-pic pp-sheet pp-sheet-white" aria-hidden="true"><picture><source srcset="/icons/home/path-lead.avif" type="image/avif"><img src="/icons/home/path-lead.webp" width="680" height="437" alt="" loading="lazy" decoding="async"></picture></div>
            </div>
            <article class="s-letter-note s-letter-read sr-about-note pp-sheet">
                {{-- "Hi, I'm Hillel." on a line of its own, as a letter opens; the same words in the same order. --}}
                @foreach ($note as $paragraph)
                    @if ($loop->first && preg_match('/^(.{2,40}?[.!])\s+(.+)$/su', (string) $paragraph, $hello) === 1)
                        <p class="sr-hello">{{ new \Illuminate\Support\HtmlString($hello[1]) }}</p>
                        <p>{{ new \Illuminate\Support\HtmlString($hello[2]) }}</p>
                    @else
                        <p>{{ $paragraph }}</p>
                    @endif
                @endforeach
                <div class="sr-sig">
                    <span class="sr-initials" aria-hidden="true">{{ collect(explode(' ', (string) config('site.founder')))->map(fn (string $word): string => mb_substr($word, 0, 1))->take(2)->implode('') }}</span>
                    <div>
                        <p class="s-sig">{{ $signature }}</p>
                        <p class="sr-role">{{ __('site.about.maker_role') }}</p>
                    </div>
                </div>
            </article>
            </div>
        </section>

        {{-- Who made this (Hillel's words, 2026-10-30), three stops on one dotted flight: his two companies as plain followed links, his
             three music apps as a short story, and two old videos as player-like cards with stills from the
             videos (mudeo's is its YouTube thumbnail, Hillel 2026-11-14), kept on our server, that open YouTube
             in a new tab (no embed, nothing loaded from YouTube). --}}
        <section class="s-wrap s-sec s-maker" aria-labelledby="maker-h">
            <div class="sr-maker-intro">
            <h2 id="maker-h" class="s-title">{{ $red(__('site.about.maker.heading')) }}</h2>
            <p class="s-lede s-maker-intro">{{ __('site.about.maker.intro_start') }} <a href="https://invoiceninja.com" rel="noopener" class="s-lk">{{ __('site.about.maker.invoice_ninja') }}</a> {{ __('site.about.maker.intro_and') }} <a href="https://eventschedule.com" rel="noopener" class="s-lk">{{ __('site.about.maker.event_schedule') }}</a>{{ __('site.about.maker.intro_end') }}</p>
            </div>
            @php($videos = ['music_maker_pro' => ['https://www.youtube.com/watch?v=DIYLPU__dmk', '/icons/about/music-maker-pro.jpg'], 'mudeo_show' => ['https://www.youtube.com/watch?v=QFmrgkIwAds', '/icons/about/mudeo-boring-show.jpg']])
            @php($videoKeys = array_keys((array) \Illuminate\Support\Facades\Lang::get('site.about.maker.videos')))
            {{-- Each old video under the app it shows (the first two apps), as in his design. --}}
            <div class="sr-way">
            <svg viewBox="0 0 100 42" preserveAspectRatio="none" aria-hidden="true"><path d="M5 21 C14 10 24 32 34 24" /><path d="M39.5 18 C48 4 57 8 64 14" /></svg>
            <ol class="s-howsteps s-maker-steps sr-timeline">
                @foreach ((array) \Illuminate\Support\Facades\Lang::get('site.about.maker.steps') as $step)
                    <li class="s-v{{ $loop->iteration }}"><span class="s-disc" aria-hidden="true">{{ $loop->iteration }}</span>@if ($loop->last)<img class="sr-plane" src="/icons/home/plane.webp" alt="" width="160" height="103" loading="lazy" decoding="async">@endif<div><h3>{{ $step['title'] }}</h3><p>{{ $step['body'] }}</p>
                        @if (isset($videoKeys[$loop->index]))
                            @php($key = $videoKeys[$loop->index])
                            @php($video = (array) __('site.about.maker.videos.'.$key))
                            <a class="s-video" href="{{ $videos[$key][0] }}" target="_blank" rel="noopener" aria-label="{{ __('site.about.maker.watch', ['title' => $video['title']]) }}">
                                <span class="s-video-frame pp-sheet pp-sheet-white">
                                    <img src="{{ $videos[$key][1] }}" width="960" height="540" alt="" loading="lazy">
                                    <span class="s-video-play" aria-hidden="true"><x-site.icon name="play" size="30" /></span>
                                    <span class="s-video-len">{{ $video['length'] }}</span>
                                </span>
                                <span class="s-video-title">{{ $video['title'] }}</span>
                            </a>
                        @elseif ($loop->last && ($line = \App\Support\Pages\LineLanes::of('amazing-grace')) !== null)
                            <div class="sr-lanes pp-sheet pp-sheet-white"><x-site.lanes :song="$line" bare :now="$line['parts'][0]['notes'][1]['beat'] ?? null" :label="$line['title'].': '.collect($line['parts'])->pluck('name')->join(', ')" /></div>
                        @endif
                    </div></li>
                @endforeach
            </ol>
            </div>
        </section>

        <section class="s-wrap s-sec sr-promises" aria-labelledby="promises-h">
            <p class="s-kick">{{ __('site.about.promises_kick') }}</p>
            <h2 id="promises-h" class="s-title">{{ $red(__('site.about.promises_title')) }}</h2>
            <ul class="s-ticks sr-promise-cards pp-sheet">
                @foreach ((array) \Illuminate\Support\Facades\Lang::get('site.about.promises') as $promise)
                    <li><x-site.icon name="check" size="18" />{{ $promise }}</li>
                @endforeach
            </ul>
        </section>

        {{-- Open source (once the open_source flag is on) beside the company's facts; the facts alone until then. --}}
        <section @class(['s-wrap', 's-sec', 'sr-company', 'sr-company-open' => $openSource]) aria-labelledby="company-h">
            @if ($openSource)
                <div>
                    <h2 id="open-h" class="s-title">{{ $red(__('site.about.open_source_title')) }}</h2>
                    <p class="s-sub">{{ __('site.about.open_source') }}</p>
                    <p class="s-more"><a href="/open-source" class="btn-secondary">{{ __('site.about.open_source_more') }}</a></p>
                </div>
            @endif
            <div class="sr-factbox pp-sheet pp-sheet-white">
                <h2 id="company-h" class="s-kick">{{ __('site.about.company_title') }}</h2>
                <dl class="s-factcard">
                    <div><dt>{{ __('site.about.facts.address') }}</dt><dd>{{ __('site.about.company') }}</dd></div>
                    <div><dt>{{ __('site.about.facts.contact') }}</dt><dd><a href="mailto:{{ config('site.contact_email') }}" class="link">{{ config('site.contact_email') }}</a></dd></div>
                    <div><dt>{{ __('site.about.facts.press') }}</dt><dd><a href="/press" class="s-arrow" style="margin-top: 0">{{ __('site.about.press') }} <x-site.icon name="arrow" size="16" /></a></dd></div>
                </dl>
            </div>
        </section>

        @if ($mudeo !== [])
            <section id="mudeo" class="s-wrap s-sec" aria-labelledby="mudeo-h">
                <div class="s-letter pp-sheet">
                    <div>
                        <p class="s-k">{{ \App\Support\Site\Icons::mark(24) }} {{ __('pages.landing.mudeo.eyebrow') }}</p>
                        <h2 id="mudeo-h">{{ __('site.about.mudeo.heading') }}</h2>
                    </div>
                    <div>
                        @foreach ($mudeo as $paragraph)
                            <p>{{ $paragraph }}</p>
                        @endforeach
                        <p class="s-sig">{{ __('pages.landing.mudeo.signature') }}</p>
                    </div>
                </div>
            </section>
        @endif

        <x-site.night :title="__('pages.site.final_title')">
            <a href="{{ $links['start'] }}" class="btn-primary btn-lg">{{ __('pages.site.start') }} <small class="s-close-cue">{{ __('landing.paths.app') }}</small> <x-site.icon name="arrow" size="18" /></a>
            <p>{{ __('pages.site.final_body') }}</p>
        </x-site.night>
    </main>
    <x-site.footer />
@endsection
