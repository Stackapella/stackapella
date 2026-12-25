{{-- Three ways a harmony moves with the tune, a small picture under the list that names them in "What is harmony" (Hillel's drawings,
     2026-12-24): for each, the tune's lane over the harmony's, level blocks at the height of their notes; the voice that holds is a bass under it, as the guide's own example is. Words: pages.guides.ways. --}}
@php($ways = [[[24, 16, 9, 2], [27, 20, 13, 6]], [[24, 16, 9, 2], null], [[24, 16, 9, 2], [3, 10, 16, 24]]])
<div class="s-gways pp-sheet">
    <div class="pp-ways"><ul>
        @foreach ((array) \Illuminate\Support\Facades\Lang::get('pages.guides.ways') as [$name, $line])
            <li>
                <svg viewBox="0 0 240 92" aria-hidden="true">
                    <rect width="240" height="46" class="t1"/><rect y="46" width="240" height="46" @class(['t2' => $ways[$loop->index][1] !== null, 't4' => $ways[$loop->index][1] === null])/>
                    @foreach ($ways[$loop->index][0] as $y)<rect x="{{ 10 + 56 * $loop->index }}" y="{{ 4 + $y }}" width="50" height="13" rx="4" class="c1"/>@endforeach
                    @if ($ways[$loop->index][1] === null)<rect x="10" y="63" width="218" height="13" rx="4" class="c4"/>@else @foreach ($ways[$loop->index][1] as $y)<rect x="{{ 10 + 56 * $loop->index }}" y="{{ 49 + $y }}" width="50" height="13" rx="4" class="c2"/>@endforeach @endif
                </svg>
                <b>{{ $name }}</b> <span>{{ $line }}</span>
            </li>
        @endforeach
    </ul></div>
    <p>{{ __('pages.guides.ways_key') }}</p>
</div>
