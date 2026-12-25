{{-- A lesson's small picture of one of its rules, beside it: a wave as wide as the last, a wave growing smaller, a small wave inside
     its ribbon. Only for lessons whose rules are waves; `rule` is the picture's name. Decorative: the rule says it in words. --}}
<svg class="s-rule-pic" viewBox="0 0 106 36" width="106" height="36" aria-hidden="true">@if ($rule === 'inside')<rect class="s-lesson-ribbon" x="0" y="8" width="106" height="20" rx="4" />@endif<path class="s-lesson-line" d="{{ \App\Support\Site\SmallPictures::rule($rule) }}" /></svg>
