{{-- The end of a page nobody drew one for by name (the pass of 2026-12-25): the line for a correction, then the short night with the last
     thought about what the page is for and its own way in. `end` names the line (lang/en/site.php `ends`, its two rows parted by " / "),
     `button` is [label, url], `under` the small one under it. The page's footer then says `correct` false. --}}
@php($rows = explode(' / ', (string) __('site.ends.'.$end), 2))
@php($correction = ($correct ?? true) ? \App\Support\Site\Correction::here() : null)
@if ($correction !== null)
    <div class="s-wrap s-fix-wrap"><x-site.correction :type="$correction['type']" :title="$correction['title']" /></div>
@endif
@include('site.x._dark-band', ['title' => implode(' ', $rows), 'gold' => $rows[1] ?? '', 'line' => $under ?? __('site.ends_line'), 'button' => $button, 'id' => 'end-h'])
