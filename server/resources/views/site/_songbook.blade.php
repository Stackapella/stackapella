{{-- A songbook (the carols page and the song collections, SongCollections): each song as a card, its number, an optional
     place-and-year chip (`places`: a words key whose children are by song; or `chips`, a tag by song, the Jewish songs' festivals), its first line to play (mixer.js), its line
     from the song file and its parts as lanes, each with its range and a link to its page; with an "I sing" filter that rings one part on every card
     (js/public/carols.js). `songs` are Carols::card()s; `heading`, `sub` and `subPart` (":part") are the page's words, `crumb` the page's name, counted over the heading. --}}
@php($singParts = collect($songs)->flatMap(fn (array $song): array => $song['parts'])->unique('key')->mapWithKeys(fn (array $part): array => [$part['key'] => $part['name']])->all())
@php($scale = \App\Support\Pages\Carols::SCALE)
        {{-- Play and Stop for every card, drawn once. --}}
        {{ \App\Support\Site\Icons::sprite(['play', 'stop']) }}
        <section id="songbook" class="s-wrap sb-book" aria-labelledby="book-h" data-songbook>
            <div class="sb-head">
                <div>
                    @if (($crumb ?? null) !== null)
                        <p class="pp-eb">{{ count($songs) }} {{ $crumb }}</p>
                    @endif
                    <h2 id="book-h" class="pp-t">{{ $heading }}</h2>
                    <p class="sb-lead"><span data-book-sub data-any="{{ $sub }}" data-part="{{ $subPart }}">{{ $sub }}</span>
                        {{-- What a part tile does, said once (a singer: "it was hard to figure out how to change to listen to one
                             part or another"): each is a link to that part's own page, where it plays alone. --}}
                        <span>{{ __('site.carols.parts_hint') }}</span></p>
                    {{-- A page's own note on its cards (a round's parts all sing the tune, an octave apart). --}}
                    @if (($note ?? null) !== null)
                        <p class="sb-note">{{ $note }}</p>
                    @endif
                </div>
                {{-- Plain buttons (a menu on a phone), remembered only while the page is open. --}}
                <div class="sb-side">
                <div class="sb-sing">
                    <span class="sb-sing-k" id="sing-k">{{ __('site.carols.i_sing') }}</span>
                    <div class="sb-sing-seg" role="group" aria-labelledby="sing-k">
                        <button type="button" class="pp-chip" data-sing="" aria-pressed="true">{{ __('site.carols.any_part') }}</button>
                        @foreach ($singParts as $key => $name)
                            <button type="button" data-sing="{{ $key }}" aria-pressed="false" class="pp-chip s-v{{ ($loop->iteration - 1) % 4 + 1 }}"><i aria-hidden="true"></i>{{ $name }}</button>
                        @endforeach
                    </div>
                    <select class="sb-sing-menu" aria-labelledby="sing-k" data-sing-menu>
                        <option value="">{{ __('site.carols.any_part') }}</option>
                        @foreach ($singParts as $key => $name)
                            <option value="{{ $key }}">{{ $name }}</option>
                        @endforeach
                    </select>
                </div>
                {{-- What the bars show, before the first of them. --}}
                <p class="sb-scale">{{ __('site.carols.scale', ['low' => \App\Support\Pages\Carols::signs(\App\Support\Pages\SongPage::note($scale[0])), 'high' => \App\Support\Pages\Carols::signs(\App\Support\Pages\SongPage::note($scale[1]))]) }}</p>
                </div>
            </div>

            @php($at = static fn (int $midi): float => round(($midi - $scale[0]) / ($scale[1] - $scale[0]) * 100, 2))
            <div class="sb-cards" style="--mid: {{ $at(\App\Support\Pages\Carols::MIDDLE_C) }}%">
                @foreach ($songs as $carol)
                    @php($chip = ($chips ?? null) !== null && isset($chips[$carol['slug']]) ? $chips[$carol['slug']] : ($places !== null && trans()->has($places.'.'.$carol['slug']) ? __($places.'.'.$carol['slug']) : null))
                    <article id="carol-{{ $carol['slug'] }}" class="pp-sheet pp-sheet-white sb-card" aria-labelledby="carol-{{ $carol['slug'] }}-h" @if ($carol['line'] !== null) data-player @endif>
                        {{-- Its watercolor as a strip across the top (App\Support\Pages\SongPictures); a song with none has a strip of
                             the valley there, so the cards still line up. --}}
                        @if (($carol['picture'] ?? null) !== null)
                            @include('site._song-picture', ['picture' => $carol['picture'], 'song' => $carol, 'background' => true, 'strip' => true, 'credited' => false, 'class' => 'sb-pic', 'sizes' => '(min-width: 1200px) 370px, (min-width: 900px) 31vw, (min-width: 600px) 47vw, 240px'])
                        @else
                            <span class="sb-pic sb-wash" aria-hidden="true"></span>
                        @endif
                        <div class="sb-in">
                            <div class="sb-name">
                                <div>
                                    <p class="pp-eb">{{ __('site.carols.number', ['n' => sprintf('%02d', $loop->iteration)]) }}@if ($chip !== null) <span class="sb-place">{{ $chip }}</span>@endif</p>
                                    <h3 id="carol-{{ $carol['slug'] }}-h" class="pp-t" translate="no">{{ $carol['title'] }}</h3>
                                    {{-- Its key, how much of it and its level, from the song file; its story is on its own page. --}}
                                    @if ($carol['meta'] !== [])
                                        <p class="sb-meta">{{ implode(' · ', $carol['meta']) }}</p>
                                    @endif
                                </div>
                                {{-- Its first line in every part, in the guide voices (mixer.js), one carol at a time. --}}
                                @if ($carol['line'] !== null)
                                    <script type="application/json" data-song>@json($carol['line'])</script>
                                    <button type="button" class="s-play" data-play aria-label="{{ __('site.carols.play', ['song' => $carol['title']]) }}" data-label-play="{{ __('site.carols.play', ['song' => $carol['title']]) }}" data-label-stop="{{ __('site.carols.stop', ['song' => $carol['title']]) }}">
                                        <span class="s-i-play">{{ \App\Support\Site\Icons::use('play', 18) }}</span><span class="s-i-stop">{{ \App\Support\Site\Icons::use('stop', 18) }}</span>
                                    </button>
                                @endif
                            </div>
                            <ul class="sb-parts" aria-label="{{ __('site.carols.parts') }}">
                                @foreach ($carol['parts'] as $part)
                                    <li>
                                        <a href="{{ $part['url'] }}" class="sb-part s-v{{ ($loop->iteration - 1) % 4 + 1 }}" data-part-key="{{ $part['key'] }}">
                                            <span class="sb-part-n"><b>{{ $part['name'] }}</b>@if ($part['melody']) <span class="sb-tune">{{ __('site.song_part.melody_tag') }}</span>@endif</span>
                                            {{-- Its range on the songbook's one scale, D2 to A5 (Carols::SCALE), middle C marked; the words beside it say the same. --}}
                                            <span class="sb-bar" aria-hidden="true"><i style="--lo: {{ $at($part['low']) }}%; --hi: {{ $at($part['high']) }}%"></i></span>
                                            <span class="sb-range" translate="no">{{ __('site.song_part.other_range', ['low' => $part['lowName'], 'high' => $part['highName']]) }}</span>
                                        </a>
                                    </li>
                                @endforeach
                            </ul>
                            <p class="sb-more"><a href="{{ $carol['url'] }}" class="pp-lk"><x-site.arrow-end :text="__('site.carols.song_page', ['song' => $carol['title']])" spaced /></a></p>
                            {{-- Its picture's credit, where the photo's licence asks for one: under the card's words, never on so narrow a strip. --}}
                            @if (($carol['picture'] ?? null) !== null && $carol['picture']['credit'] !== null)
                                <p class="sb-credit">@include('site._picture-credit', ['picture' => $carol['picture']])</p>
                            @endif
                        </div>
                    </article>
                @endforeach
            </div>
            <div class="sb-foot">
                <p>{{ __('site.carols.more') }} <a href="{{ \App\Support\Http\Hosts::app('/contact') }}" class="pp-lk">{{ __('site.carols.write') }}</a></p>
            </div>
        </section>
