{{-- The end of every set page (SetPagesController): Run this as a choir group, the way into the app's choir groups.
     Who it's for, up front (docs/director-path-v2.md, fix 14): the director makes a free account, the singers their own,
     18 and over; a teacher is pointed to the class licence, in the page's language. --}}
<section class="s-wrap s-sec s-set-group" aria-labelledby="set-group-h">
    <div class="s-set-group-card">
        <h2 id="set-group-h" class="s-title">{{ __('site.sets.group_title') }}</h2>
        <p>{{ __('site.sets.group_line') }}</p>
        <p class="s-set-group-who">{{ __('site.sets.group_who') }} {{ __('site.sets.group_class') }} <a href="{{ \App\Support\Languages\SiteLanguages::path(app()->getLocale(), '/for/music-teachers') }}" class="s-lk" data-set-class>{{ __('site.sets.group_class_link') }}</a></p>
        <a href="{{ $group }}" class="btn-primary btn-lg" data-set-group>{{ __('site.sets.group_button') }} <x-site.icon name="arrow" size="18" /></a>
    </div>
</section>
