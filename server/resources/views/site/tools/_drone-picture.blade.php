{{-- Beside the drone's questions (Hillel's drawings, 2026-12-25): a held note that wobbles while it's out of tune and runs even once it's in,
     and the page's own table of pure intervals as bars against the piano's line, each as long as its ratio says (its cents from the
     nearest hundred). The words are the page's: its second step's first sentence, its table's heads and names. --}}
@php($at = collect((array) $page['guide'])->search(fn (array $section): bool => ! empty($section['table'])))
@if ($at !== false)
@php($table = $page['guide'][$at]['table'])
<figure class="s-drone-pic pp-sheet">
    <div class="s-drone-wobble">
        <svg viewBox="0 0 200 40" preserveAspectRatio="none" aria-hidden="true"><path d="{{ \App\Support\Site\SmallPictures::wobble() }}" /></svg>
        <p><span>{{ __('site.tools.pages.drone.picture.out') }}</span><span>{{ __('site.tools.pages.drone.picture.in') }}</span></p>
    </div>
    <figcaption>{{ preg_split('/(?<=[.!])\s+/u', (string) $page['how'][1])[0] }}</figcaption>
    <p class="s-drone-pure-h">{{ $table['head'][2] }}</p>
    <dl class="s-drone-pure">
        @foreach (\App\Support\Site\SmallPictures::pure((array) $table['rows']) as $row)
            <div><dt>{{ $row['name'] }}</dt><dd><i aria-hidden="true" style="--from: {{ $row['from'] }}%; --long: {{ $row['long'] }}%"></i><span>{{ $row['say'] }}</span></dd></div>
        @endforeach
    </dl>
    <p class="s-drone-more"><a href="#guide-{{ $at + 1 }}" class="s-lk">{{ $page['guide'][$at]['heading'] }}</a></p>
</figure>
@endif
