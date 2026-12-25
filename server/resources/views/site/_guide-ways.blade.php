{{-- Three ways a harmony moves with the tune, a small picture under the list that names them in "What is harmony" (Hillel's drawings,
     2026-12-24): for each, the tune's lane over the harmony's, level bars at the height of their notes. Words: pages.guides.ways. --}}
@php($ways = [[[24, 16, 9, 2], [27, 20, 13, 6]], [[24, 16, 9, 2], null], [[24, 16, 9, 2], [3, 10, 16, 24]]])
<div class="s-gways pp-sheet">
    <div class="pp-ways"><ul>
        @foreach ((array) \Illuminate\Support\Facades\Lang::get('pages.guides.ways') as [$name, $line])
            <li>
                <svg viewBox="0 0 200 92" aria-hidden="true">
                    <rect width="200" height="44" rx="9" class="t1"/><rect y="48" width="200" height="44" rx="9" class="t2"/>
                    @foreach ($ways[$loop->index][0] as $y)<rect x="{{ 8 + 48 * $loop->index }}" y="{{ 6 + $y }}" width="40" height="8" rx="4" class="c1"/>@endforeach
                    @if ($ways[$loop->index][1] === null)<rect x="8" y="66" width="184" height="8" rx="4" class="c2"/>@else @foreach ($ways[$loop->index][1] as $y)<rect x="{{ 8 + 48 * $loop->index }}" y="{{ 52 + $y }}" width="40" height="8" rx="4" class="c2"/>@endforeach @endif
                </svg>
                <b>{{ $name }}</b> <span>{{ $line }}</span>
            </li>
        @endforeach
    </ul></div>
    <p>{{ __('pages.guides.ways_key') }}</p>
</div>
