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

@section('paper', 'paper-songs')

{{-- One part of a song: dusk over the lake. --}}
@section('sky', 'dusk')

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
    <main>
        {{-- The top, at dusk over the lake (Hillel's drawings, 2026-12-24, and his designer's of the 25th; web/css/paper-songs.css): the trail, the
             heading and the lead, then the player on a sheet over the painting's foot, with the way into the app under it: who comes
             here comes to hear a part, so Play is first (2026-12-25). Then every part as a tile to switch to, this one filled in its
             color, with the part's own line and its facts; a wide screen has that sheet beside the heading. Be the voice, where it's
             asked, comes last. --}}
        <section class="pp-top pp-on-night pt-top" aria-labelledby="page-h">
            <x-site.sky hour="dusk" at="--dy:150;--sa:.56" />
            <div class="pt-words">
                <nav class="s-crumb" aria-label="{{ __('site.song_part.crumb') }}"><a href="/songs">{{ __('site.song_part.songs') }}</a><span aria-hidden="true">/</span>@if ($songPart['home'] !== null)<a href="{{ $songPart['home']['path'] }}">{{ $songPart['home']['name'] }}</a><span aria-hidden="true">/</span>@endif<a href="{{ $s['pageUrl'] }}" translate="no">{{ $s['title'] }}</a><span aria-hidden="true">/</span><span aria-current="page">{{ $p['name'] }}</span></nav>
                <h1 id="page-h" @class(['sg-long' => mb_strlen($heading) > 30])>{{ \App\Support\Site\Title::red($heading, str_contains($heading, ': ') ? \Illuminate\Support\Str::afterLast($heading, ': ') : null, row: true) }}</h1>
                <p class="s-lede">{{ __($melody ? 'site.song_part.lead_melody' : 'site.song_part.lead', $fill) }}</p>
                {{-- Welcome back (part_welcome_back): hidden until js/public/part-back.js finds this device opened this part
                     on an earlier day; then one quiet line, in the part note's place and look, into the app at this part. --}}
                @if (\App\Support\Pages\SongParts::welcomeBack() && $s['free'])
                    <p class="pt-back" data-part-back hidden><a href="{{ $songPart['backUrl'] }}" class="pp-lk" data-part-back-go>{{ __('site.song_part.back', ['song' => $s['title'], 'part' => mb_strtolower($p['name'])]) }}</a></p>
                @endif
                {{-- Its versions, where the UK sings it another way (site._song-versions), above the part's own facts. --}}
                @include('site._song-versions', ['versions' => $songPart['versions'] ?? [], 'song' => $s['pageSlug']])
                {{-- The song's chords for guitar and ukulele (App\Support\Pages\ChordPages), while chord_pages is on, English pages only. --}}
                @if (($songPart['chordsUrl'] ?? null) !== null)
                    <p class="s-chords-link"><a href="{{ $songPart['chordsUrl'] }}" class="pp-lk" data-chords-link><x-site.arrow-end :text="__('site.song_chords.link')" spaced /></a></p>
                @endif
            </div>
            <div class="pp-sheet pp-sheet-white pt-panel">
                @if ($s['free'])
                    <div class="s-spart-player" data-part-player></div>
                    <script type="application/json" data-part-player-data>@json(\App\Support\Pages\SongPartPage::player($songPart))</script>
                    {{-- Take your part with you (docs/plus-sales-plan.md, 3, part_page; Hillel, 2026-11-28): only while tracks_plus is
                         on, never self-hosted. The button is the one action, to the app's practice track export for this part (its
                         track sheet sells it), beside its offer. Once the part has played through, on a device that came on an
                         earlier day and within the app's one-ask rules (js/public/part-plus.js), the play-through line takes the
                         offer's place, with Not now inline: never a second row saying it again. --}}
                    @if (\App\Support\Pages\SongParts::plusLine())
                        <div class="pt-take" data-pp-take>
                            <a href="{{ $songPart['startUrl'] }}&amp;take=louder" class="btn-secondary pt-take-go" data-pp-take-go><x-site.icon name="headphones" size="18" /> {{ __('site.song_part.take') }}</a>
                            <p class="pt-take-offer" data-pp-take-offer>{{ __('site.song_part.take_offer') }}</p>
                            <p class="pt-take-offer pt-plus" role="status" data-pp-plus hidden>{{ __('site.song_part.plus_line', ['part' => mb_strtolower($p['name']), 'song' => $s['title']]) }} <button type="button" class="pt-plus-not" data-pp-plus-not>{{ __('site.song_part.plus_not') }}</button></p>
                        </div>
                    @endif
                @endif
                {{-- One primary: Learn this part, the page's step into the app (Hillel's pick, 2026-12-13: "a clearer primary step");
                     the player's Play is the player's own control. --}}
                <div class="pt-foot">
                    <p>{{ __($s['free'] ? 'site.song_part.foot' : (($songPart['withheld'] ?? false) ? 'site.song_part.withheld_note' : 'site.song_part.plus_note')) }}</p>
                    {{-- The primary and Share as one row, so the foot never gains one (game mode stacks the foot's items), and what
                         Learn this part costs right under it, never pushed to the row's far end on a wide screen. --}}
                    <div class="pt-go">
                    <div class="pt-go-row">
                        <a href="{{ $songPart['startUrl'] }}" class="btn-primary btn-lg" data-part-start>{{ __('site.song_part.start') }} <x-site.icon name="arrow" size="18" /></a>
                        @include('site._share', ['surface' => 'page-part', 'url' => $songPart['canonical'], 'title' => $s['title'], 'lg' => true, 'text' => __('site.share.text_part', ['part' => mb_strtolower($p['name']), 'song' => $s['title']])])
                    </div>
                    {{-- What it costs, said before the tap (the whole-app UX review, item 15): outside the songs a guest sings
                         whole (config templates.free), the app asks for a free account after the first line. --}}
                    @unless (in_array($s['slug'], (array) config('templates.free'), true))
                        <p class="pt-cost" data-part-cost>{{ __('site.song_part.start_cost') }}</p>
                    @endunless
                    </div>
                </div>
            </div>
            <div class="pp-sheet pt-switch">
                <h2 id="switch-h" class="pp-eb">{{ __('site.song_part.switch') }}</h2>
                <ul class="pt-tiles" aria-labelledby="switch-h">
                    @foreach ($songPart['parts'] as $other)
                        @php($range = __('site.song_part.other_range', ['low' => \App\Support\Languages\NoteNames::name($other['lowName']), 'high' => \App\Support\Languages\NoteNames::name($other['highName'])]))
                        <li>
                            @if ($other['current'])
                                <span class="pt-tile s-v{{ ($loop->iteration - 1) % 4 + 1 }}" aria-current="page"><b class="pp-t">{{ $other['name'] }}</b>@if ($other['melody']) <span class="sb-tune">{{ __('site.song_part.melody_tag') }}</span>@endif <span class="pt-range"><span translate="no">{{ $range }}</span> · {{ __('site.song_part.yours') }}</span></span>
                            @else
                                <a href="{{ $other['url'] }}" class="pt-tile s-v{{ ($loop->iteration - 1) % 4 + 1 }}"><b class="pp-t">{{ $other['name'] }}</b>@if ($other['melody']) <span class="sb-tune">{{ __('site.song_part.melody_tag') }}</span>@endif <span class="pt-range" translate="no">{{ $range }}</span></a>
                            @endif
                        </li>
                    @endforeach
                </ul>
                @if (\Illuminate\Support\Facades\Lang::has('song_parts.'.$s['slug'].'.'.$p['key']))
                    <p class="pt-note">{{ __('song_parts.'.$s['slug'].'.'.$p['key']) }}</p>
                @endif
                <dl class="pt-facts">
                    <div><dt>{{ __('site.song_part.range') }}</dt><dd translate="no">{{ __('site.song_part.range_value', $fill) }}</dd></div>
                    <div><dt>{{ __('site.song_part.key') }}</dt><dd translate="no">{{ \App\Support\Languages\NoteNames::name($s['key']) }}</dd></div>
                    <div><dt>{{ __('site.song_part.voice') }}</dt><dd>
                        @if ($songPart['guide']['realVoice'])
                            @if ($songPart['guide']['credit'] !== null && $songPart['guide']['creditHandle'] !== null)
                                <a href="{{ '/@'.$songPart['guide']['creditHandle'] }}" class="pp-lk">{{ __('site.song_part.sung_by', ['name' => $songPart['guide']['credit']]) }}</a>
                            @elseif ($songPart['guide']['credit'] !== null)
                                {{ __('site.song_part.sung_by', ['name' => $songPart['guide']['credit']]) }}
                            @else
                                {{ __('site.song_part.sung_by_anon') }}
                            @endif
                        @elseif (($songPart['guide']['source'] ?? null) === 'ai')
                            @include('site._ai-voice', ['basedOn' => $songPart['guide']['aiBasedOn'] ?? null, 'wanted' => null]) <a href="/about/ai-voices" class="pp-lk">{{ __('pages.song.ai.about') }}</a>
                        @else
                            {{ __('site.song_part.synth') }}
                        @endif
                    </dd></div>
                </dl>
            </div>
            {{-- Be the voice as a card (Hillel, 2026-11-29, his mockup shots-review/be-the-voice/hillel-mockup.png), after the player and Switch
                 part since 2026-12-25: the ask with a round arrow to it, the note, then who it's for and how guide voices work.
                 Only while no real singer guides the part, behind lend_voice. --}}
            @php($ai = ($songPart['guide']['source'] ?? null) === 'ai')
            @if (! $songPart['guide']['realVoice'] && \App\Support\Pages\SongParts::lendVoice())
                <aside class="pp-sheet pp-sheet-white pt-voice s-v{{ (int) collect($songPart['parts'])->search(fn (array $other): bool => $other['current']) + 1 }}" aria-labelledby="bv-h">
                    <h2 id="bv-h"><a href="{{ $songPart['startUrl'] }}" data-be-voice="{{ $p['key'] }}"><span class="pp-t">{{ $ai ? __('pages.song.ai.wanted') : __('pages.song.be_voice', ['part' => mb_strtolower($p['name'])]) }}</span><span class="pt-voice-go" aria-hidden="true"><x-site.icon name="arrow" size="18" /></span></a></h2>
                    <p>{{ __($ai ? 'pages.song.ai.why' : 'pages.song.be_voice_why') }}</p>
                    <p class="pt-voice-foot"><span>{{ __('pages.song.be_voice_age') }}</span> <a href="/features/real-voices" class="pp-lk">{{ __('pages.landing.guide.more') }}</a></p>
                </aside>
            @endif
        </section>
        @if (($songPart['fly'] ?? null) !== null)
            @include('site._fly-pitch', ['card' => \App\Support\Site\FlyPitch::card('part', to: $songPart['fly']['card'])])
        @endif

        {{-- How to learn it: the player's three ways as three numbered steps, in columns from 900 px. --}}
        <section class="s-wrap pt-how" aria-labelledby="how-h">
            @php($how = __('site.song_part.how', $fill))
            <h2 id="how-h" class="pp-t">{{ \App\Support\Site\Title::red($how, str_contains($how, 'the '.$fill['part']) ? \Illuminate\Support\Str::after($how, \Illuminate\Support\Str::before($how, 'the '.$fill['part'])) : \Illuminate\Support\Str::after($how, \Illuminate\Support\Str::before($how, $fill['part']))) }}</h2>
            <div class="pp-sheet pp-cells pt-steps"><ol>
                @foreach ((array) \Illuminate\Support\Facades\Lang::get('site.song_part.steps') as $step)
                    <li><p class="pt-step pp-t"><span aria-hidden="true">{{ $loop->iteration }}</span> {{ __('site.song_part.player.'.['hear', 'withOthers', 'sing'][$loop->index]) }}</p><p>{{ $step }}</p></li>
                @endforeach
            </ol></div>
            <div class="sg-ways">
            {{-- Directors find their singers' parts here (the carol season's part searches, 2026-11-28): one plain line to
                 their page, on every part page but a round's. Its tag is the song pages' own (config counts.sources). --}}
            @unless ($songPart['round'])
                <p class="s-directors-link"><a href="/for/choir-directors?ref=for-choirs-songs" class="pp-lk"><x-site.arrow-end :text="__('pages.songs.for_choirs')" spaced /></a></p>
                {{-- Director path fix 4: under it, one quiet line to the set picker (set_links on); the renderer gives it the page's language. --}}
                @if (\App\Support\Pages\SongParts::setLinks())
                    <p><a href="{{ \App\Support\Languages\SiteLanguages::path(app()->getLocale(), '/set') }}?song={{ $s['slug'] }}&amp;ref=part-page-set" class="pp-lk" data-part-set>{{ __('site.song_part.set_way') }}</a></p>
                @endif
            @endunless
            </div>
        </section>

        {{-- About the song, two columns from 900 px: its name and credits at left, its story and the ways on at right. --}}
        @if (($s['about'] ?? null) !== null || $s['description'] !== '')
            @include('site._song-about', ['heading' => __('site.song_part.about', $fill), 'credits' => $s['credits'], 'text' => $s['about'] ?? $s['description'], 'songPage' => [$s['pageUrl'], __('site.song_part.song_page', $fill)], 'home' => $songPart['home'], 'red' => $s['title']])
        @endif

        @include('site.tools._about', ['tie' => __('site.song_part.tie'), 'tryLink' => __('site.song_part.try_link'), 'try' => $songPart['startUrl'], 'links' => ['app' => \App\Support\Http\Hosts::app('/')]])
        @include('site.tools._directory', ['directory' => \App\Support\Site\SitePages::directory()])
        {{-- Suggest a correction, above the night the page ends in (the foot leaves it out). --}}
        @php($correction = \App\Support\Site\Correction::here())
        @if ($correction !== null)
            <div class="s-wrap s-fix-wrap"><x-site.correction :type="$correction['type']" :title="$correction['title']" /></div>
        @endif
        @php($end = __('site.song_part.end_title'))
        @include('site.x._dark-band', ['form' => 'row', 'id' => 'end-h', 'title' => $end, 'gold' => \App\Support\Site\Title::tail($end), 'button' => [__('site.song_part.start'), $songPart['startUrl']]])
    </main>
    <x-site.footer :correct="false" />
    @if ($s['free'])
        <script type="module" src="/js/public/song-part-page.js"></script>
    @endif
    @if (($songPart['versions'] ?? []) !== [])
        <script type="module" src="/js/public/song-version.js"></script>
    @endif
@endsection
