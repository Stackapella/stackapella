{{-- A painting's credit where its photo's licence asks for one wherever it's shown (CC BY), in a line of words: `before`
     what parts it from them, the licence's name linked once (SongPictures: creditBefore). Nothing for any other. --}}
@if ($picture['credit'] !== null){{ $before ?? '' }}<span class="pp-credit">{{ $picture['creditBefore'] }}@if ($picture['licenceUrl'] !== null) <a href="{{ $picture['licenceUrl'] }}" rel="license">{{ $picture['licenceName'] }}</a>@else{{ $picture['licenceName'] }}@endif</span>@endif
