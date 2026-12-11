{{-- The guide's contents: each group and its pages, the one showing marked, with its own sections under it
     (`onThisPage`, Hillel's 2026-12 design, in place of a separate "On this page" column). --}}
<nav class="s-guide-nav" aria-label="{{ __('pages.help.contents') }}">
    @foreach ($groups as $group)
        <p class="s-guide-group">{{ $group['title'] }}</p>
        <ul>
            @foreach ($group['pages'] as $page)
                <li>
                    <a href="/help/{{ $page['slug'] }}" @if (($current ?? null) === $page['slug']) aria-current="page" @endif>{{ $page['title'] }}</a>
                    @if (($current ?? null) === $page['slug'] && ! empty($onThisPage))
                        <ul class="sr-toc" aria-label="{{ __('pages.help.on_this_page') }}">
                            @foreach ($onThisPage as $section)
                                <li><a href="#{{ $section['id'] }}">{{ $section['heading'] }}</a></li>
                            @endforeach
                        </ul>
                    @endif
                </li>
            @endforeach
        </ul>
    @endforeach
</nav>
