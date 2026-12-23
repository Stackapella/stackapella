{{-- A song's part page, /songs/<song>/<part> (docs/seo-growth-plan.md, item 1; SongPartPagesController gives
     $songPart, App\Support\Pages\SongParts): the part's name as the heading, its range and key, the frontend's player
     for a free song (the part alone, with the others, or sung with each note lit; js/public/song-part-page.js mounts
     it) or the app for a Plus one, then how to learn it, the song, the About panel and the free tools; every part as a chip to switch to.
     Words: site.song_part. --}}
@php($s = $songPart['song'])
@php($p = $songPart['part'])
@php($melody = $p['key'] === ($s['melodyPart'] ?? null))
@php($fill = ['song' => $s['title'], 'part' => mb_strtolower($p['name']), 'key' => \App\Support\Languages\NoteNames::name($s['key']), 'low' => \App\Support\Languages\NoteNames::name($p['lowName']), 'high' => \App\Support\Languages\NoteNames::name($p['highName'])])
@php($heading = __($melody ? 'site.song_part.headline_melody' : 'site.song_part.headline', $fill))
{{-- In the page's title and description a round is named without its "(round)"; the description says round. --}}
@php($metaFill = [...$fill, 'song' => $songPart['round'] ? \App\Support\Pages\SongParts::searchTitle($s['title']) : $s['title']])
@php($partTitle = __($songPart['round'] ? 'site.song_part.title_round' : ($melody ? 'site.song_part.title_melody' : 'site.song_part.title'), $metaFill))
{{-- "...: Free Learning Track" (": Hear It Free" while tracks_plus is on, tracks.php) only where the whole title stays within 60 characters; else the part alone. --}}
@php($learnTitle = \App\Support\Site\Teams::text('site.song_part.title_learn', ['title' => $partTitle]))
@php($metaTitle = mb_strlen($learnTitle) <= 60 ? $learnTitle : $partTitle)
{{-- SATB named where it's true (docs/search-content-plan.md, item 4): choirs search it. --}}
@php($description = __($songPart['round'] ? 'site.song_part.description_round' : ($songPart['satb'] ? 'site.song_part.description_satb' : 'site.song_part.description'), $metaFill))
@extends('public.layout', ['title' => \App\Support\Site\SitePages::title($metaTitle)])

@section('arcade')
@endsection

@section('head')
    <meta name="description" content="{{ $description }}">
    <meta property="og:site_name" content="{{ __('meta.brand') }}">
    <meta property="og:title" content="{{ $metaTitle }}">
    <meta property="og:description" content="{{ $description }}">
    <meta property="og:url" content="{{ $songPart['canonical'] }}">
    <meta property="og:type" content="music.song">
    <meta property="og:image" content="{{ $image }}">
    <meta name="twitter:card" content="summary_large_image">
    <link rel="canonical" href="{{ $songPart['canonical'] }}">
    <x-site.json-ld :data="\App\Support\Site\StructuredData::songPart($songPart, $heading)" />
@endsection

@section('content')
    <x-site.header />
    {{-- .sp-part: the part pages in Hillel's site style (docs/site-style-rollout.md, row 1), an elevation scoped as the song pages' .sp-song. --}}
    <main class="sp-part">
        {{-- The top, two columns from 900 px (Hillel's redesign, 2026-11-10: "it makes better use of space"), top-aligned
             since his Be the voice mockup (2026-11-29): the trail, the heading, the lead, the part's own line and its facts
             in one ruled row at left; at right Be the voice as a card, then every part as a chip to switch to, this one
             filled. Then the player as one full-width panel, with the way into the app at its foot. A phone stacks it all
             in the same order. --}}
        <section class="s-wrap s-head s-spart" aria-labelledby="page-h">
            <div class="s-spart-hero s-spart-top">
                <div>
                    <nav class="s-crumb" aria-label="{{ __('site.song_part.crumb') }}"><a href="/songs">{{ __('site.song_part.songs') }}</a><span aria-hidden="true">/</span>@if ($songPart['home'] !== null)<a href="{{ $songPart['home']['path'] }}">{{ $songPart['home']['name'] }}</a><span aria-hidden="true">/</span>@endif<a href="{{ $s['pageUrl'] }}" translate="no">{{ $s['title'] }}</a><span aria-hidden="true">/</span><span aria-current="page">{{ $p['name'] }}</span></nav>
                    <h1 id="page-h">{{ $heading }}</h1>
                    <p class="s-lead">{{ __($melody ? 'site.song_part.lead_melody' : 'site.song_part.lead', $fill) }}</p>
                    {{-- Welcome back (part_welcome_back): hidden until js/public/part-back.js finds this device opened this part
                         on an earlier day; then one quiet line, in the part note's place and look, into the app at this part. --}}
                    @if (\App\Support\Pages\SongParts::welcomeBack() && $s['free'])
                        <p class="s-spart-note" data-part-back hidden><a href="{{ $songPart['backUrl'] }}" class="s-lk" data-part-back-go>{{ __('site.song_part.back', ['song' => $s['title'], 'part' => mb_strtolower($p['name'])]) }}</a></p>
                    @endif
                    {{-- Its versions, where the UK sings it another way (site._song-versions), above the part's own facts. --}}
                    @include('site._song-versions', ['versions' => $songPart['versions'] ?? [], 'song' => $s['pageSlug']])
                    @if (\Illuminate\Support\Facades\Lang::has('song_parts.'.$s['slug'].'.'.$p['key']))
                        <p class="s-spart-note">{{ __('song_parts.'.$s['slug'].'.'.$p['key']) }}</p>
                    @endif
                    <dl class="s-spart-facts">
                        <div><dt>{{ __('site.song_part.range') }}</dt><dd translate="no">{{ __('site.song_part.range_value', $fill) }}</dd></div>
                        <div><dt>{{ __('site.song_part.key') }}</dt><dd translate="no">{{ \App\Support\Languages\NoteNames::name($s['key']) }}</dd></div>
                        <div><dt>{{ __('site.song_part.voice') }}</dt><dd>
                            @if ($songPart['guide']['realVoice'])
                                @if ($songPart['guide']['credit'] !== null && $songPart['guide']['creditHandle'] !== null)
                                    <a href="{{ '/@'.$songPart['guide']['creditHandle'] }}" class="s-lk">{{ __('site.song_part.sung_by', ['name' => $songPart['guide']['credit']]) }}</a>
                                @elseif ($songPart['guide']['credit'] !== null)
                                    {{ __('site.song_part.sung_by', ['name' => $songPart['guide']['credit']]) }}
                                @else
                                    {{ __('site.song_part.sung_by_anon') }}
                                @endif
                            @elseif (($songPart['guide']['source'] ?? null) === 'ai')
                                @include('site._ai-voice', ['basedOn' => $songPart['guide']['aiBasedOn'] ?? null, 'wanted' => null]) <a href="/about/ai-voices" class="s-lk">{{ __('pages.song.ai.about') }}</a>
                            @else
                                {{ __('site.song_part.synth') }}
                            @endif
                        </dd></div>
                    </dl>
                    {{-- The song's chords for guitar and ukulele (App\Support\Pages\ChordPages), while chord_pages is on, English pages only. --}}
                    @if (($songPart['chordsUrl'] ?? null) !== null)
                        <p class="s-chords-link"><a href="{{ $songPart['chordsUrl'] }}" class="s-lk" data-chords-link><x-site.arrow-end :text="__('site.song_chords.link')" spaced /></a></p>
                    @endif
                </div>
                <div class="s-spart-side">
                    {{-- Be the voice as a card above Switch part (Hillel, 2026-11-29: "'be the voice' should be hghlighted in teh
                         top right", his mockup shots-review/be-the-voice/hillel-mockup.png): the ask with a round arrow to it,
                         the note, then who it's for and how guide voices work. Only while no real singer guides the part,
                         behind lend_voice. Its dot is the part's own colour. --}}
                    @php($ai = ($songPart['guide']['source'] ?? null) === 'ai')
                    @if (! $songPart['guide']['realVoice'] && \App\Support\Pages\SongParts::lendVoice())
                        <aside class="s-spart-bv s-v{{ (int) collect($songPart['parts'])->search(fn (array $other): bool => $other['current']) + 1 }}" aria-labelledby="bv-h">
                            <h2 id="bv-h" class="s-spart-bv-h"><a href="{{ $songPart['startUrl'] }}" class="s-spart-bv-go" data-be-voice="{{ $p['key'] }}"><span>{{ $ai ? __('pages.song.ai.wanted') : __('pages.song.be_voice', ['part' => mb_strtolower($p['name'])]) }}</span><span class="s-spart-bv-arrow" aria-hidden="true"><x-site.icon name="arrow" size="18" /></span></a></h2>
                            <p class="s-spart-bv-why">{{ __($ai ? 'pages.song.ai.why' : 'pages.song.be_voice_why') }}</p>
                            <p class="s-spart-bv-foot"><span>{{ __('pages.song.be_voice_age') }}</span> <a href="/features/real-voices" class="s-lk">{{ __('pages.landing.guide.more') }}</a></p>
                        </aside>
                    @endif
                    <h2 id="switch-h" class="s-kick s-spart-switch">{{ __('site.song_part.switch') }}</h2>
                    <ul class="s-spart-chips" aria-labelledby="switch-h">
                        @foreach ($songPart['parts'] as $other)
                            <li>
                                @if ($other['current'])
                                    <span class="s-spart-chip s-v{{ $loop->iteration }}" aria-current="page"><b>{{ $other['name'] }}</b><span translate="no">{{ __('site.song_part.other_range', ['low' => \App\Support\Languages\NoteNames::name($other['lowName']), 'high' => \App\Support\Languages\NoteNames::name($other['highName'])]) }}</span>@if ($other['melody'])<span class="s-spart-tag">{{ __('site.song_part.melody_tag') }}</span>@endif</span>
                                @else
                                    <a href="{{ $other['url'] }}" class="s-spart-chip s-v{{ $loop->iteration }}"><b>{{ $other['name'] }}</b><span translate="no">{{ __('site.song_part.other_range', ['low' => \App\Support\Languages\NoteNames::name($other['lowName']), 'high' => \App\Support\Languages\NoteNames::name($other['highName'])]) }}</span>@if ($other['melody'])<span class="s-spart-tag">{{ __('site.song_part.melody_tag') }}</span>@endif</a>
                                @endif
                            </li>
                        @endforeach
                    </ul>
                </div>
            </div>

            <div class="s-spart-panel">
                @if ($s['free'])
                    <div class="s-spart-player" data-part-player></div>
                    <script type="application/json" data-part-player-data>@json(\App\Support\Pages\SongPartPage::player($songPart))</script>
                    {{-- Take your part with you (docs/plus-sales-plan.md, 3, part_page; Hillel, 2026-11-28): only while tracks_plus is
                         on, never self-hosted. The button is the one action, to the app's practice track export for this part (its
                         track sheet sells it), beside its offer. Once the part has played through, on a device that came on an
                         earlier day and within the app's one-ask rules (js/public/part-plus.js), the play-through line takes the
                         offer's place, with Not now inline: never a second row saying it again. --}}
                    @if (\App\Support\Pages\SongParts::plusLine())
                        <div class="s-spart-take" data-pp-take>
                            <a href="{{ $songPart['startUrl'] }}&amp;take=louder" class="btn-secondary s-spart-take-go" data-pp-take-go><x-site.icon name="headphones" size="18" /> {{ __('site.song_part.take') }}</a>
                            <p class="s-spart-take-offer" data-pp-take-offer>{{ __('site.song_part.take_offer') }}</p>
                            <p class="s-spart-take-offer s-spart-plus" role="status" data-pp-plus hidden>{{ __('site.song_part.plus_line', ['part' => mb_strtolower($p['name']), 'song' => $s['title']]) }} <button type="button" class="s-spart-plus-not" data-pp-plus-not>{{ __('site.song_part.plus_not') }}</button></p>
                        </div>
                    @endif
                @endif
                {{-- One primary: Learn this part, the page's step into the app (Hillel's pick, 2026-12-13: "a clearer primary step");
                     the player's Play is the player's own control. --}}
                <div class="s-spart-foot">
                    <p>{{ __($s['free'] ? 'site.song_part.foot' : (($songPart['withheld'] ?? false) ? 'site.song_part.withheld_note' : 'site.song_part.plus_note')) }}</p>
                    {{-- The primary and Share as one row, so the foot never gains one (game mode stacks the foot's items), and what
                         Learn this part costs right under it, never pushed to the row's far end on a wide screen. --}}
                    <div class="s-spart-go">
                    <div style="display:flex;flex-wrap:wrap;align-items:center;gap:12px;min-width:0;max-width:100%">
                        <a href="{{ $songPart['startUrl'] }}" class="btn-primary" style="flex:1 1 auto" data-part-start>{{ __('site.song_part.start') }} <x-site.icon name="arrow" size="18" /></a>
                        @include('site._share', ['surface' => 'page-part', 'url' => $songPart['canonical'], 'title' => $s['title'], 'text' => __('site.share.text_part', ['part' => mb_strtolower($p['name']), 'song' => $s['title']])])
                    </div>
                    {{-- What it costs, said before the tap (the whole-app UX review, item 15): outside the four songs a guest sings
                         whole (config templates.free), the app asks for a free account after the first line. --}}
                    @unless (in_array($s['slug'], (array) config('templates.free'), true))
                        <p class="s-spart-cost" data-part-cost>{{ __('site.song_part.start_cost') }}</p>
                    @endunless
                    </div>
                </div>
            </div>
@if (($songPart['fly'] ?? null) !== null)
            @include('site._fly-pitch', ['card' => \App\Support\Pages\SongPartPage::flyCard($songPart), 'pitchWrap' => false])
@endif
        </section>

        {{-- How to learn it: the player's three ways as three numbered steps, in columns from 900 px. --}}
        <section class="s-wrap s-sec2 s-spart-how" aria-labelledby="how-h">
            <h2 id="how-h">{{ __('site.song_part.how', $fill) }}</h2>
            <ol class="s-spart-steps">
                @foreach ((array) \Illuminate\Support\Facades\Lang::get('site.song_part.steps') as $step)
                    <li><span class="s-spart-step-k">{{ __('site.song_part.step', ['n' => sprintf('%02d', $loop->iteration), 'name' => __('site.song_part.player.'.['hear', 'withOthers', 'sing'][$loop->index])]) }}</span><p>{{ $step }}</p></li>
                @endforeach
            </ol>
            {{-- Directors find their singers' parts here (the carol season's part searches, 2026-11-28): one plain line to
                 their page, on every part page but a round's. Its tag is the song pages' own (config counts.sources). --}}
            @unless ($songPart['round'])
                <p class="s-carols-link s-directors-link"><a href="/for/choir-directors?ref=for-choirs-songs" class="s-lk"><x-site.arrow-end :text="__('pages.songs.for_choirs')" spaced /></a></p>
                {{-- Director path fix 4: under it, one quiet line to the set picker (set_links on); the renderer gives it the page's language. --}}
                @if (\App\Support\Pages\SongParts::setLinks())
                    <p class="s-spart-set-way"><a href="{{ \App\Support\Languages\SiteLanguages::path(app()->getLocale(), '/set') }}?song={{ $s['slug'] }}&amp;ref=part-page-set" class="s-lk" data-part-set>{{ __('site.song_part.set_way') }}</a></p>
                @endif
            @endunless
        </section>

        {{-- About the song, two columns from 900 px: its name and credits at left, its story and the ways on at right. --}}
        @if (($s['about'] ?? null) !== null || $s['description'] !== '')
            @include('site._song-about', ['heading' => __('site.song_part.about', $fill), 'credits' => $s['credits'], 'text' => $s['about'] ?? $s['description'], 'songPage' => [$s['pageUrl'], __('site.song_part.song_page', $fill)], 'home' => $songPart['home']])
        @endif

        @include('site.tools._about', ['tie' => __('site.song_part.tie'), 'tryLink' => __('site.song_part.try_link'), 'try' => $songPart['startUrl'], 'links' => ['app' => \App\Support\Http\Hosts::app('/')]])
        @include('site.tools._directory', ['directory' => \App\Support\Site\SitePages::directory()])
    </main>
    <x-site.footer />
    @if ($s['free'])
        <script type="module" src="/js/public/song-part-page.js"></script>
    @endif
    @if (($songPart['versions'] ?? []) !== [])
        <script type="module" src="/js/public/song-version.js"></script>
    @endif
@endsection
