{{-- A song's page at /songs/<slug> (SongPagesController::show; Hillel's design, Danny Boy v2, "Responsive wrapping
     fixes", and his "the definitive page for each song", docs/seo-growth-plan.md; the hero's player, Hillel 2026-11-13,
     "it should be easy to hear the song on the song page", option C of the song page review): the top in the
     morning's valley (Hillel's drawings, 2026-12-24; web/css/paper-songs.css), with the whole song to play in lanes, each
     part's heard alone, and the part you sing picked on a sheet at left, with Learn naming it; every verse, one sung line a line; "How each part goes", each part's
     range on one scale, its one true tag and where it goes in the words; then its story (SongStories) with its contents,
     timeline, questions and numbered sources, else its About; what to sing next; the page's last word. --}}
@extends('public.layout', ['title' => \App\Support\Site\SitePages::title($meta['pageTitle'])])

@section('paper', 'paper-songs')

@section('head')
    {{-- How it looks when shared: the song's own card (SongCards) once the server has drawn it,
         home's until then; both 1200 by 630. --}}
    @php($image = $meta['image'] ?? \App\Support\Sharing\LinkCards::fallback())
    @php($imageAlt = $meta['imageAlt'] ?? __('site.meta.app.default.image_alt'))
    <meta name="description" content="{{ $meta['description'] }}">
    <meta property="og:site_name" content="{{ __('meta.brand') }}">
    <meta property="og:title" content="{{ $meta['pageTitle'] }}">
    <meta property="og:description" content="{{ $meta['description'] }}">
    <meta property="og:url" content="{{ $meta['url'] }}">
    <meta property="og:type" content="music.song">
    <meta property="og:image" content="{{ $image }}">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta property="og:image:alt" content="{{ $imageAlt }}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="{{ $meta['pageTitle'] }}">
    <meta name="twitter:description" content="{{ $meta['description'] }}">
    <meta name="twitter:image" content="{{ $image }}">
    <meta name="twitter:image:alt" content="{{ $imageAlt }}">
    <link rel="canonical" href="{{ $meta['url'] }}">
    <x-site.json-ld :data="\App\Support\Site\StructuredData::song($song, $story, $line !== null ? __('pages.song.score.full_title.'.($score['voicing'] ?? 'parts'), ['title' => $song['title'], 'count' => count($line['parts'])]) : null)" />
@endsection

@section('content')
    <x-site.header />
    {{-- The part Learn names until one is picked: the melody's (Hillel's "Melody first"). --}}
    @php($first = collect($cards)->firstWhere('melody', true) ?? ($cards[0] ?? null))
    {{-- Each part's row in the player says its tag and range ("Melody · B3 to E5"), so the choice is made where you hear;
         the range is its own piece, kept on one line. --}}
    {{-- A round's parts all sing the tune, entering in turn: each one's tag says so, never Melody and Harmony. --}}
    @php($tagOf = \App\Support\Pages\SongParts::round($song['genre']) ? static fn (array $card): string => 'tune' : static fn (array $card): string => $card['tag'])
    @php($rangeOf = static fn (array $card): string => __('pages.song.range', ['low' => \App\Support\Pages\Carols::signs($card['low']), 'high' => \App\Support\Pages\Carols::signs($card['high'])]))
    @if ($line !== null)
        {{-- The score in words (its text alternative): what it is, and each part's range. --}}
        @php($scoreKind = __('pages.song.score.kind.'.($score['voicing'] ?? 'parts'), ['count' => count($line['parts'])]))
        @php($scoreAlt = \App\Support\Pages\SongScore::alt($song['title'], $score, $cards, count($line['parts'])))
        @php($byKey = collect($cards)->keyBy('key'))
        @php($line['parts'] = array_map(static fn (array $part): array => $byKey->has($part['key']) ? [...$part, 'line' => __('pages.song.tag.'.$tagOf($byKey->get($part['key']))), 'rangeLine' => $rangeOf($byKey->get($part['key']))] : $part, $line['parts']))
    @endif
    <main data-sg-page>
        {{-- Learn's part for each pick (js/public/song-page.js follows the player's "I sing this"). --}}
        @if ($first !== null)
            <script type="application/json" data-learn-parts data-first="{{ $first['key'] }}">@json(collect($cards)->mapWithKeys(fn (array $card): array => [$card['key'] => ['name' => mb_strtolower($card['name']), 'href' => $learn[$card['key']]]]))</script>
        @endif
        {{-- The top: where you are, the song, its facts as chips and its lead, then the whole song to play, a lane a part
             (beside them on a wide screen), then on a sheet the part you sing (the tune's until you pick), Learn it, Share, and
             Check my range (under the lead on a wide screen). --}}
        <section class="pp-top sg-top" aria-labelledby="page-h">
            <x-site.sky hour="golden" flip at="--fx:10%;--z:1.25;--mx:24%;--my:50%;--mw:44%;--mh:34%;--ma:.82" />
            {{-- With its player, the two columns are one player (js/public/mixer.js): the part picked at left, the score's
                 card at right (Hillel's design, 2026-11-16). --}}
            <div class="s-wrap sg-hero" @if ($line !== null) id="song-mixer" data-player role="group" aria-labelledby="song-mixer-title" @endif>
                <div class="sg-text">
                    <x-site.crumbs :trail="[[__('pages.song.eyebrow'), '/songs'], ...($home !== null ? [[$home['name'], $home['path']]] : []), [$song['title'], null, true]]" :ld="true" />
                    <h1 id="page-h" @class(['sg-long' => mb_strlen($song['title']) > 24]) translate="no">{{ \App\Support\Site\Title::last($song['title']) }}</h1>
                    <ul class="sg-chips">
                        <li class="pp-pill pp-pill-gold">{{ __(($song['account'] ?? false) ? 'pages.song.free_account' : 'pages.song.free') }}</li>
                        <li class="pp-pill">{{ ($score['voicing'] ?? null) !== null ? __('pages.song.score.voicing.'.$score['voicing'], ['count' => count($song['parts'])]) : __('pages.songs.parts', ['count' => count($song['parts'])]) }}</li>
                        @if (\Illuminate\Support\Facades\Lang::has('pages.song.difficulty.'.$song['difficulty']))
                            <li class="pp-pill">{{ __('pages.song.difficulty.'.$song['difficulty']) }}</li>
                        @endif
                        {{-- The kinds of song it is live in its story's At a glance; a song without a story keeps them here. --}}
                        @if ($story === null)
                            @foreach ($song['genre'] as $genre)
                                <li class="pp-pill">{{ \App\Support\Languages\SongWords::genre($genre) }}</li>
                            @endforeach
                        @endif
                        {{-- How long it is: its bars and its time, where the page plays it. --}}
                        @if ($line !== null)
                            <li class="pp-pill">{{ $score['bars'] !== null ? __('pages.song.score.bars_length', ['count' => $score['bars'], 'length' => $score['length']]) : $score['length'] }}</li>
                        @endif
                    </ul>
                    {{-- The facts first, then the lead (Hillel's design, 2026-11-16). --}}
                    {{-- Another version shown (SongVersions: the UK's), its own description, since the story's lead tells the song's own tune. --}}
                    <p class="s-lede">{{ $story !== null && $story['lead'] !== '' && $song['slug'] === $song['pageSlug'] ? $story['lead'] : $song['description'] }}</p>
                    {{-- Its versions, where the UK sings it another way (site._song-versions): small, under the lead. --}}
                    @include('site._song-versions', ['versions' => $song['versions'] ?? [], 'song' => $song['pageSlug']])
                </div>
                @if ($line !== null)
                    <div class="sg-try">
                        {{-- An AI part may sing here: the page names it on its part (aiVoices, mixer.js); other players never play one. --}}
                        @include('public._song-score', ['line' => [...$line, 'aiVoices' => true]])
                    </div>
                @elseif ($song['previewUrl'] !== null)
                    <div class="pp-sheet pp-sheet-white sg-listen">
                        <h2 class="pp-t">{{ __('pages.song.listen') }}</h2>
                        <p>{{ __('pages.song.listen_note') }}</p>
                        <audio controls preload="none" src="{{ $song['previewUrl'] }}" type="{{ $song['previewType'] }}"></audio>
                    </div>
                @endif
                @if ($line !== null)
                    {{-- Your part: the tune's until you choose (it shows chosen, and is: the player sings it forward and
                         Learn names it). One radio a part, read by the player as its picks. --}}
                    <div class="pp-sheet sg-pick">
                        <p class="pp-eb" id="song-pick-h">{{ __('pages.song.score.pick') }}</p>
                        <div class="sg-seg" role="radiogroup" aria-labelledby="song-pick-h">
                            @foreach ($line['parts'] as $part)
                                @php($mine = $part['key'] === $line['you'])
                                <button type="button" role="radio" class="s-v{{ $part['color'] }}" aria-checked="{{ $mine ? 'true' : 'false' }}" tabindex="{{ $mine ? '0' : '-1' }}" data-pick="{{ $part['key'] }}" aria-label="{{ $mine ? __('pages.landing.hero.your_part', ['part' => $part['name']]) : __('pages.landing.hero.mine_label', ['part' => $part['name']]) }}" data-label="{{ __('pages.landing.hero.mine_label', ['part' => $part['name']]) }}" data-label-you="{{ __('pages.landing.hero.your_part', ['part' => $part['name']]) }}">{{ $part['name'] }}</button>
                            @endforeach
                        </div>
                        @include('public._song-actions')
                    </div>
                @else
                    <div class="pp-sheet sg-pick">
                        @include('public._song-actions')
                    </div>
                @endif
            </div>
        </section>

        {{-- The whole score, opened from the card's "Full score": as a printed octavo reads, its title block and its rights
             line here, its systems engraved by js/public/score.js. Never where the song is withheld (no player, no score). --}}
        @if ($line !== null)
            <section class="s-wrap s-score-full sg-full" id="song-full-score" data-score-full-view aria-labelledby="song-full-score-h" hidden>
                <div class="s-score-full-head">
                    <h2 id="song-full-score-h" class="pp-t">{{ __('pages.song.score.full_title.'.($score['voicing'] ?? 'parts'), ['title' => $song['title'], 'count' => count($line['parts'])]) }}</h2>
                    <button type="button" class="btn-secondary" data-score-full-close>{{ __('pages.song.score.close') }}</button>
                </div>
                <div class="s-score-paper" translate="no">
                    <p class="s-score-title">{{ $song['title'] }}</p>
                    <p class="s-score-kind">{{ $scoreKind }}</p>
                    <p class="s-score-credits"><span>{{ $song['credits'][0] ?? '' }}</span><span>{{ $song['credits'][1] ?? '' }}@if (count($song['credits']) > 1)<br>@endif{{ __('pages.song.score.arranged') }}</span></p>
                    <div data-score-full-systems aria-hidden="true"></div>
                    <p class="s-score-rights">{{ __('pages.song.score.rights') }}</p>
                </div>
            </section>
        @endif

        {{-- Every verse, one sung line a line, stanzas apart; a long line wraps under itself (a hanging indent). --}}
        @if ($lines !== [])
            <section class="sg-words" aria-labelledby="verse-h">
                <div class="s-wrap sg-words-in">
                    <div>
                        <h2 id="verse-h" class="pp-t">{{ \App\Support\Site\Title::last(__('pages.song.words_heading')) }}</h2>
                        @if ($song['credits'] !== [])
                            <p class="sg-credits">@foreach ($song['credits'] as $credit)<span>{{ $credit }}</span>@endforeach</p>
                        @endif
                    </div>
                    @include('public._song-words', ['lines' => $lines, 'labels' => $labels ?? [], 'intro' => $wordsIntro ?? '', 'sungLanguage' => $sungLanguage ?? null, 'toggle' => \App\Support\Pages\SongPage::meaningToggle($lines)])
                </div>
            </section>
        @endif

        {{-- Fly the Song's card, on the page of a song it can fly, only while the game is open to everyone and can fly it here (App\Support\Templates\FlySong). --}}
        @if (($flyUrl ?? null) !== null)
            @include('site._fly-pitch', ['card' => \App\Support\Site\FlyPitch::card('song', to: $flyUrl)])
        @endif

        {{-- How each part goes: a row a part, its tag, its range on the page's one scale and its guide voice, then where it
             goes in the words (kept whole and unfolded: it's the page's facts) and its own page to practice it. Nothing to
             pick here: the hero's player picks. --}}
        @if ($cards !== [])
            <section id="parts" class="s-wrap sg-parts" aria-labelledby="parts-h">
                <div class="sg-head">
                    <h2 id="parts-h" class="pp-t">{{ \App\Support\Site\Title::last(__('pages.song.how'), 2) }}</h2>
                    <div>
                    <p>{{ __('pages.song.how_lead') }}</p>
                    @php($keyTempo = \App\Support\Pages\SongPage::keyTempo($song['key'] ?? '', (float) ($song['tempo'] ?? 0), (bool) ($song['changesKey'] ?? false), (bool) ($song['changesMetre'] ?? false)))
                    @if ($keyTempo !== null)
                        <p class="sg-keyline">{{ $keyTempo }}</p>
                    @endif
                    </div>
                </div>
                <ul class="pp-sheet pp-sheet-white sg-how">
                    @foreach ($cards as $card)
                        <li id="{{ $card['key'] }}" class="sg-row s-v{{ $card['color'] }}" data-part="{{ $card['key'] }}">
                            <div class="sg-facts">
                                <span class="sg-disc" aria-hidden="true">{{ mb_substr($card['name'], 0, 1) }}</span>
                                <h3 class="pp-t">{{ $card['name'] }}</h3>
                                <span class="sg-tag">{{ __('pages.song.tag.'.$tagOf($card)) }}</span>
                                <p class="sg-range" translate="no">{{ __('pages.song.range', ['low' => \App\Support\Pages\Carols::signs($card['low']), 'high' => \App\Support\Pages\Carols::signs($card['high'])]) }}</p>
                                <span class="sb-bar" aria-hidden="true"><i style="--lo: {{ $card['from'] }}%; --hi: {{ $card['to'] }}%"></i></span>
                                {{-- Its guide voice: a real singer's, credited as its part page credits it, or the app's own with the ask to sing it. --}}
                                @php($guide = $guides[$card['key']] ?? null)
                                <p class="sg-voice">
                                    @if ($guide !== null && $guide['realVoice'])
                                        <b>{{ __('pages.song.voice_real') }}</b>
                                        @if ($guide['credit'] !== null && $guide['creditHandle'] !== null)
                                            <a href="{{ '/@'.$guide['creditHandle'] }}" class="pp-lk">{{ __('site.song_part.sung_by', ['name' => $guide['credit']]) }}</a>
                                        @elseif ($guide['credit'] !== null)
                                            <span>{{ __('site.song_part.sung_by', ['name' => $guide['credit']]) }}</span>
                                        @endif
                                    @elseif ($guide !== null && ($guide['source'] ?? null) === 'ai')
                                        {{-- An AI voice, said once on its part (design rules, "AI: plain about it, never loud"). --}}
                                        @include('site._ai-voice', ['basedOn' => $guide['aiBasedOn'] ?? null, 'wanted' => $lendVoice ? $learn[$card['key']] : null, 'part' => $card['key']])
                                    @else
                                        <span>{{ __('pages.song.voice_generated') }}</span>
                                        @if ($lendVoice)
                                            <a href="{{ $learn[$card['key']] }}" class="pp-lk" data-be-voice="{{ $card['key'] }}">{{ __('pages.song.be_voice', ['part' => mb_strtolower($card['name'])]) }}</a>
                                        @endif
                                    @endif
                                </p>
                            </div>
                            <div class="sg-row-text">
                                @if (\Illuminate\Support\Facades\Lang::has('song_parts.'.$song['slug'].'.'.$card['key']))
                                    <p class="sg-part-note">{{ __('song_parts.'.$song['slug'].'.'.$card['key']) }}</p>
                                @endif
                                @if ($card['url'] !== null)
                                    <a href="{{ $card['url'] }}" class="btn-secondary sg-practice" data-part-link="{{ $card['key'] }}">{{ __('pages.song.practise', ['part' => mb_strtolower($card['name'])]) }} <x-site.icon name="arrow" size="16" /></a>
                                @endif
                            </div>
                        </li>
                    @endforeach
                </ul>
                {{-- The ask to sing a waiting part, and once a part is sung by AI, the one link to About AI voices. --}}
                @php($aiParts = collect($guides)->contains('source', 'ai'))
                @php($asking = $lendVoice && collect($guides)->contains('realVoice', false))
                @if ($asking || $aiParts)
                    <p class="sg-voices-note">@if ($asking){{ __($aiParts ? 'pages.song.ai.note' : 'pages.song.be_voice_note') }} <a href="/features/real-voices" class="pp-lk">{{ __('pages.landing.guide.more') }}</a>@endif @if ($aiParts)<a href="/about/ai-voices" class="pp-lk">{{ __('pages.song.ai.about') }}</a>@endif</p>
                @endif
            </section>
        @endif

        @if ($story !== null)
            @include('public._song-story', ['story' => $story, 'song' => $song, 'quoteN' => $quoteN, 'genres' => array_map(static fn (string $genre): string => \App\Support\Languages\SongWords::genre($genre), $song['genre'])])
        @elseif ($song['about'] !== null)
            {{-- Its About, as its part pages tell it (site._song-about), until it has a story. --}}
            @include('site._song-about', ['heading' => __('site.song_part.about', ['song' => $song['title']]), 'credits' => $lines === [] ? $song['credits'] : [], 'text' => $song['about'], 'songPage' => null, 'home' => null, 'ruled' => false, 'red' => $song['title']])
        @endif

        {{-- What to sing next: the story's own picks, each with why, else three more at its level; then its collection. --}}
        @if (($story['next'] ?? []) !== [] || $more !== [])
            <section class="s-wrap sg-more-songs" aria-labelledby="more-h">
                <h2 id="more-h" class="pp-t">{{ __('pages.song.more') }}</h2>
                @if (($story['next'] ?? []) !== [])
                    <div class="pp-sheet pp-sheet-white pp-cells sg-next"><ul>
                        @foreach ($story['next'] as $next)
                            <li><a href="/songs/{{ $next['slug'] }}"><b translate="no">{{ $next['title'] }}</b><span>{{ \Illuminate\Support\Str::ucfirst($next['reason']) }}</span></a></li>
                        @endforeach
                    </ul></div>
                @else
                    <div class="pp-sheet pp-sheet-white pp-cells sg-next"><ul>
                        @foreach ($more as $other)
                            <li><a href="/songs/{{ $other['slug'] }}"><b translate="no">{{ $other['title'] }}</b><span>{{ __('pages.songs.parts', ['count' => count($other['parts'])]) }}@if ($other['genre'] !== []) · {{ \App\Support\Languages\SongWords::genre($other['genre'][0]) }}@endif · {{ __('pages.song.free') }}</span></a></li>
                        @endforeach
                    </ul></div>
                @endif
                <div class="sg-ways">
                @include('site._collection-link', ['home' => $home])
                {{-- The part pages' line to the directors' page (site/song-part), on every song but a round. --}}
                @unless (\App\Support\Pages\SongParts::round($song['genre']))
                    <p class="s-directors-link"><a href="/for/choir-directors?ref=for-choirs-songs" class="pp-lk"><x-site.arrow-end :text="__('pages.songs.for_choirs')" spaced /></a></p>
                @endunless
                {{-- Its chords for guitar and ukulele (App\Support\Pages\ChordPages), while chord_pages is on, English pages only. --}}
                @if (($chordsUrl ?? null) !== null)
                    <p class="s-chords-link"><a href="{{ $chordsUrl }}" class="pp-lk" data-chords-link><x-site.arrow-end :text="__('site.song_chords.link')" spaced /></a></p>
                @endif
                <p><a href="/songs" class="pp-lk"><x-site.arrow-end :text="__('pages.songs.headline')" spaced /></a></p>
                </div>
            </section>
        @endif

        {{-- Suggest a correction, above the night the page ends in (the foot leaves it out). --}}
        @php($correction = \App\Support\Site\Correction::here())
        @if ($correction !== null)
            <div class="s-wrap s-fix-wrap"><x-site.correction :type="$correction['type']" :title="$correction['title']" /></div>
        @endif

        {{-- The page's own last word: the question it opens with, and the hero's Learn again, following the pick (js/public/song-page.js). --}}
        @if ($first !== null)
            @php($ask = __('pages.song.score.pick'))
            @include('site.x._dark-band', ['form' => 'row', 'id' => 'end-h', 'title' => $ask, 'gold' => str_ends_with($ask, ' do you sing?') ? 'do you sing?' : \App\Support\Site\Title::tail($ask), 'line' => __('pages.song.start_note'), 'button' => [
                new \Illuminate\Support\HtmlString('<span data-learn-label>'.e(__('pages.song.learn_part', ['part' => mb_strtolower($first['name'])])).'</span>'), $learn[$first['key']],
                new \Illuminate\Support\HtmlString('data-learn data-label="'.e(__('pages.song.learn_part', ['part' => ':part'])).'"'),
            ]])
        @else
            @include('site.x._dark-band', ['form' => 'row', 'id' => 'end-h', 'title' => __('pages.song.end_title', ['title' => $song['title']]), 'line' => __('pages.song.start_note'), 'button' => [__('pages.song.start'), $song['startUrl']]])
        @endif
    </main>
    <x-site.footer :correct="false" />
@endsection

@section('scripts')
    {{-- The app's first screen, fetched while the visitor reads (first-session review, item 3): timing only. --}}
    @include('site._app-prefetch', ['prefetch' => \App\Support\Site\AppPrefetch::song()])
    @if ($line !== null)
        <script type="module" src="/js/public/mixer.js"></script>
    @endif
    <script type="module" src="/js/public/song-page.js"></script>
    @if ($story !== null)
        <script type="module" src="/js/public/guide-toc.js"></script>
    @endif
    @if (($choirTeaser ?? false) && ($choirLive ?? null) === null)
        <script type="module" src="/js/public/choir-teaser.js"></script>
    @endif
    @if (($song['versions'] ?? []) !== [])
        <script type="module" src="/js/public/song-version.js"></script>
    @endif

@endsection
