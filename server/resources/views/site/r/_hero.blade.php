{{-- The page hero (design-rules.md, "Site style": big tight headlines, one lede, the eyebrow, and "The two-column hero
     may hold a side list"). Used with @component so a page can put its own search or buttons under the lede ($slot).
     `size` is the title's size by page type: hub (72 at 1280), product (64), reference (60) or doc (56). `side` is an
     optional list of rows for the panel on the right, each ['label' => .., 'url' => .., 'icon' => .., 'tint' => 1..4],
     under `sideLabel`. `id` is the title's id. --}}
@php($side = $side ?? [])
<section @class(['s-wrap', 'sr-hero', 'sr-hero-'.($size ?? 'hub'), 'sr-hero-split' => $side !== []]) aria-labelledby="{{ $id ?? 'page-h' }}">
    <div class="sr-hero-main">
        @if (! empty($eyebrow))
            @include('site.r._eyebrow', ['label' => $eyebrow, 'dots' => $dots ?? true])
        @endif
        <h1 id="{{ $id ?? 'page-h' }}">{{ $title }}</h1>
        @if (! empty($lede))
            <p class="sr-lede">{{ $lede }}</p>
        @endif
        @if (trim((string) ($slot ?? '')) !== '')
            <div class="sr-hero-more">{{ $slot }}</div>
        @endif
    </div>
    @if ($side !== [])
        <div class="sr-hero-side">
            @if (! empty($sideLabel))
                <h2 id="{{ $sideId ?? 'side-h' }}" class="sx-label">{{ $sideLabel }}</h2>
            @endif
            <ul class="sr-siderows" @if (! empty($sideLabel)) aria-labelledby="{{ $sideId ?? 'side-h' }}" @endif>
                @foreach ($side as $row)
                    <li><a href="{{ $row['url'] }}"><span class="sr-tile s-v{{ $row['tint'] ?? $loop->iteration }}" aria-hidden="true"><x-site.icon :name="$row['icon']" size="18" /></span><span>{{ $row['label'] }}</span><span class="sr-arrow" aria-hidden="true">&rarr;</span></a></li>
                @endforeach
            </ul>
        </div>
    @endif
</section>
