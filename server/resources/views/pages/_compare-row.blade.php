{{-- One row of /pricing's comparison (the short one and every detail): its label, then Free's and Plus's cells, "Included"
     with a tick or "Not included" for yes or no (Hillel's drawings, 2026-12-24), Plus's on the card's warm fill. --}}
<tr @if ($row['same']) data-same @endif>
    <th scope="row">{{ $row['label'] }}</th>
    @foreach ($row['cells'] as $i => $cell)
        <td @class(['s-col-plus' => $i === 1, 's-plusmore' => $i === 1 && ! $row['same'] && $cell !== __('pages.pricing.yes')])>
            @if ($cell === __('pages.pricing.yes'))
                <span class="s-yes"><x-site.icon name="check" size="18" />{{ __('pages.pricing.included') }}</span>
            @elseif ($cell === __('pages.pricing.no'))
                {{ __('pages.pricing.not_included') }}
            @else
                {{ $cell }}
            @endif
        </td>
    @endforeach
</tr>
