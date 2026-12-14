{{-- One integration's card ($slug, $item: its words), on the hub and under the other integration's page. --}}
<li>
    <a href="/integrations/{{ $slug }}" class="int-hubcard">
        <span class="int-hub-for">{{ $item['for'] }}</span>
        <b translate="no">{{ $item['name'] }}</b>
        <span class="int-hub-say">{{ $item['summary'] }}</span>
        {{-- Each tag with its words, between hairlines; then the arrow row with its round ink arrow (Hillel's 2026-12 design). --}}
        <span class="int-hub-status">
            <span class="int-hub-st"><span class="int-tag int-tag-today">{{ __('site.integrations.today') }}</span>{{ __('site.integrations.today_line') }}</span>
            <span class="int-hub-st"><span class="int-tag int-tag-coming">{{ __('site.integrations.coming') }}</span>{{ __('site.integrations.coming_line') }}</span>
        </span>
        <span class="int-hub-go">{{ __('site.integrations.index.open') }} <span class="int-hub-arrow" aria-hidden="true"><x-site.icon name="arrow" size="18" /></span></span>
    </a>
</li>
