{{-- Self-host (/selfhost; docs/open-source-plan.md, 5.3) as a doc page in Hillel's 2026-12 design: the title, lead and
     buttons beside a small dark card saying whether you should; then "On this page" as a sticky side list on wide screens
     (with the terms, the README's steps and the notices) beside the ruled sections: what you need, how to install it (on
     numbered discs), what SELF_HOSTED changes, what isn't included, what a fresh install connects to, what's yours to
     run, what you can bring, and choirs and schools. Commands, settings and paths are set as code (CodeWords). There
     only with the open_source flag on. Words: lang/en/site.php. --}}
@extends('public.layout')

@section('head')
    @include('pages._head')
@endsection

@section('content')
    <x-site.header :app-url="$links['app']" />
    <main class="sh">
        <section class="s-wrap s-head sh-head" aria-labelledby="page-h">
            <div>
                <p class="s-eyebrow"><span class="s-dots" aria-hidden="true">@foreach ([1, 2, 3, 4] as $n)<b class="s-v{{ $n }}"></b>@endforeach</span>{{ __('site.selfhost.eyebrow') }}</p>
                <h1 id="page-h">{{ __('site.selfhost.headline') }}</h1>
                <p class="s-lead">{{ __('site.selfhost.lead') }}</p>
                <div class="s-actions">
                    <a href="{{ $repo }}" class="btn-primary btn-lg" rel="noopener">{{ __('site.selfhost.github') }} <x-site.icon name="arrow" size="18" /></a>
                    <a href="/open-source" class="btn-secondary btn-lg">{{ __('site.selfhost.open_source') }}</a>
                </div>
            </div>
            <aside class="sh-should" aria-labelledby="should-h">
                <h2 id="should-h">{{ __('site.selfhost.should_title') }}</h2>
                <p>{{ __('site.selfhost.should') }}</p>
            </aside>
        </section>

        @php($listed = ['need', 'install', 'unlocked', 'missing', 'connects', 'yours'])
        <div class="s-wrap sh-doc">
            <nav class="sr-gtoc sh-toc" aria-labelledby="toc-h">
                <h2 id="toc-h" class="sx-label">{{ __('pages.help.on_this_page') }}</h2>
                <ul>
                    @foreach ([...$listed, 'optional', 'choirs'] as $part)
                        <li><a href="#sh-{{ $part }}">{{ __('site.selfhost.'.$part.'_title') }}</a></li>
                    @endforeach
                </ul>
                <ul class="sh-toc-more">
                    <li><a href="/legal/self-hosting-terms">{{ __('site.selfhost.terms') }}</a></li>
                    <li><a href="{{ $repo }}#running-it-yourself" rel="noopener">{{ __('site.selfhost.readme') }}</a></li>
                    <li><a href="{{ \App\Support\Site\OpenSource::repo('THIRD-PARTY-NOTICES.md') }}" rel="noopener">{{ __('site.selfhost.notices') }}</a></li>
                </ul>
            </nav>

            <div class="sh-body">
                @foreach ($listed as $part)
                    <section class="sh-sec" id="sh-{{ $part }}" aria-labelledby="sh-{{ $part }}-h">
                        <h2 id="sh-{{ $part }}-h">{{ \App\Support\Site\CodeWords::mark(__('site.selfhost.'.$part.'_title')) }}</h2>
                        @if ($part === 'install')
                            <ol class="sh-steps">
                                @foreach ($lists['install'] as $step)
                                    <li><b aria-hidden="true">{{ $loop->iteration }}</b><span>{{ \App\Support\Site\CodeWords::mark($step) }}</span></li>
                                @endforeach
                            </ol>
                        @else
                            <ul class="s-points sh-points">
                                @foreach ($lists[$part] as $point)
                                    <li><x-site.icon :name="$part === 'missing' ? 'minus' : 'check'" size="18" /><span>{{ \App\Support\Site\CodeWords::mark($point) }}</span></li>
                                @endforeach
                            </ul>
                        @endif
                    </section>
                @endforeach
                @foreach (['optional', 'choirs'] as $part)
                    <section class="sh-sec" id="sh-{{ $part }}" aria-labelledby="sh-{{ $part }}-h">
                        <h2 id="sh-{{ $part }}-h">{{ __('site.selfhost.'.$part.'_title') }}</h2>
                        <p>{{ \App\Support\Site\CodeWords::mark(__('site.selfhost.'.$part)) }}</p>
                    </section>
                @endforeach
            </div>
        </div>
    </main>
    <x-site.footer />
@endsection
