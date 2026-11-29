{{-- The end of every set page (SetPagesController): Run this as a choir group, the way into the app's choir groups. --}}
<section class="s-wrap s-sec s-set-group" aria-labelledby="set-group-h">
    <div class="s-set-group-card">
        <h2 id="set-group-h" class="s-title">{{ __('site.sets.group_title') }}</h2>
        <p>{{ __('site.sets.group_line') }}</p>
        <a href="{{ $group }}" class="btn-primary btn-lg" data-set-group>{{ __('site.sets.group_button') }} <x-site.icon name="arrow" size="18" /></a>
    </div>
</section>
