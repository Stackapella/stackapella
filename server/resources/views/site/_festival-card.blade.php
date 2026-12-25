{{-- A festival's card (App\Support\Pages\Festivals::card; Hillel's Jewish Songs redesign, 2026-11-12, one painted sheet since
     his drawings of 2026-12-24): the festival large with how soon (or until when it's on) and its first day; past a dashed
     line its songs (at most three) to learn in time, each to its page, and the way to its collection. The Jewish songs
     page's countdown and /songs's "Coming up" both. Its data- attributes let js/public/coming-up.js say it again on the
     visitor's own day. `id` names it; `hidden` hides it until the script picks it. `also` (/songs) is every festival's
     card, for the line naming the next one after it: written once, and moved by the script to the card it picks. There a leaf of
     a tear-off calendar is pinned to the corner too: the festival's first day, and today's while it's on. --}}
<aside @class(['fc', $class ?? '', 'fc-lamp' => $card['key'] === 'hanukkah']) aria-labelledby="{{ $id }}-k" data-festival data-key="{{ $card['key'] }}" data-band="{{ $card['band'] }}" data-from="{{ $card['from'] }}" data-until="{{ $card['until'] }}" data-ahead="{{ $card['ahead'] }}" @if ($card['evening']) data-evening @endif data-t-kick="{{ $card['kick'] }}" data-t-kick-on="{{ $card['kickOn'] }}" data-t-one="{{ $card['one'] }}" data-t-other="{{ $card['other'] }}" data-t-tonight="{{ $card['tonight'] }}" data-t-today="{{ $card['today'] }}" @if ($hidden ?? false) hidden @endif>
    <div class="fc-when" data-festival-top>
        {{-- Hanukkah's card carries the lamp, small in its top-right corner (docs/design-rules.md, "A motif draws its whole object"). --}}
        @if ($card['key'] === 'hanukkah')
            {{ \App\Support\Pages\Hanukkiah::svg('s-hk s-hk-card') }}
        @endif
        @if (($also ?? null) !== null)
            {{-- The date is said in words beside it. --}}
            @php($leaf = ($card['on'] ? now() : \Carbon\Carbon::parse($card['from']))->locale(app()->getLocale()))
            <span class="fc-leaf pp-day" aria-hidden="true" data-leaf><b data-leaf-month>{{ $leaf->isoFormat('MMMM') }}</b><strong class="pp-t" data-leaf-day>{{ $leaf->day }}</strong><small data-leaf-weekday>{{ $leaf->isoFormat('dddd') }}</small></span>
        @endif
        <p id="{{ $id }}-k" class="pp-eb" data-kick>{{ $card['on'] ? $card['kickOn'] : $card['kick'] }}</p>
        <p class="fc-name pp-t">{{ $card['name'] }}</p>
        <p class="fc-day"><b data-when @if ($card['on']) hidden @endif>{{ $card['when'] }}</b> <span data-start @if ($card['on']) hidden @endif>{{ $card['start'] }}</span><span data-until @unless ($card['on']) hidden @endunless>{{ $card['untilLine'] }}</span></p>
        @if (($also ?? null) !== null)
            <div data-alsos>
                @foreach ($also as $i => $other)
                    <p class="fc-also" data-also="{{ $i }}" @if ($i !== $alsoAt) hidden @endif>{{ __('pages.songs.next.also') }} <a href="{{ $other['link']['url'] }}" class="pp-lk">{{ $other['name'] }}</a>, <span data-when>{{ $other['on'] ? $other['untilLine'] : $other['when'] }}</span></p>
                @endforeach
            </div>
        @endif
    </div>
    @if ($card['learn'] !== null || $card['link'] !== null)
    <div class="fc-songs">
        @if ($card['learn'] !== null)
            <p class="fc-learn pp-eb" data-learn data-t-learn="{{ $card['learn'] }}" data-t-learn-on="{{ $card['learnOn'] }}">{{ $card['on'] ? $card['learnOn'] : $card['learn'] }}</p>
            <ul>
                @foreach ($card['songs'] as $song)
                    <li><a href="{{ $song['url'] }}"><b translate="no">{{ $song['title'] }}</b>@if (($song['level'] ?? null) !== null)<span class="fc-level">{{ $song['level'] }}</span>@endif<x-site.icon name="arrow" size="18" /></a></li>
                @endforeach
            </ul>
            {{-- Our guide to the festival's songs for a choir, when there is one (the Hanukkah guide): its own line under the
                 songs, never one of them (a Reddit commenter took "A three-week plan" for a song, 2026-12-09), and only before
                 the festival begins: once it's on, there's no time to plan. js/public/coming-up.js hides it on the visitor's
                 own day too. --}}
            @php($guide = 'site.collections.jewish-songs.count_guide.'.$card['key'])
            @if (trans()->has($guide) && ! $card['on'])
                <p class="fc-guide" data-guide>{{ __($guide) }} <a href="/guides/{{ $card['key'] }}-songs-for-choir" class="pp-lk">{{ __('site.collections.jewish-songs.count_guide_link') }}</a></p>
            @endif
        @endif
        @if ($card['link'] !== null)
            <p class="fc-all"><a href="{{ $card['link']['url'] }}" class="pp-lk"><x-site.arrow-end :text="$card['link']['label']" size="18" spaced /></a></p>
        @endif
    </div>
    @endif
</aside>
