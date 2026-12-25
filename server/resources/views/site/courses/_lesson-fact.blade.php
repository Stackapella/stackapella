{{-- A lesson's "Did you know?" with its source (site/lesson): a white sheet of its own, or the foot of What you sing (`sheet` false). --}}
<aside @class(['s-lesson-fact', 's-card pp-sheet pp-sheet-white' => $sheet]) aria-label="{{ __('site.lessons.fact') }}" data-lesson-fact>
    <b>{{ __('site.lessons.fact') }}</b>
    <span>{{ $fact['text'] }}</span>
    @if ($fact['source'])
        <span>{{ __('site.lessons.source') }}
            @if ($fact['url'])<a href="{{ $fact['url'] }}" class="s-lk" rel="nofollow noopener" target="_blank">{{ $fact['source'] }}</a>@else{{ $fact['source'] }}@endif
        </span>
    @endif
</aside>
