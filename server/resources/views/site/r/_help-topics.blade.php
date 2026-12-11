{{-- The topic grid (design-rules.md, "Site style": "Topic grids carry a square" and "The 'Fixes' panel is the tinted
     one"): a white card per group, its title after a small square in the group's colour, its pages as rows with "›".
     `groups` is a list of ['key' => .., 'title' => .., 'tint' => 1..4|null, 'pages' => [['title' => .., 'url' => ..]]];
     the group whose key is `fixes` (at most one) is the tinted panel, spanning two columns with its rows in two. --}}
<div class="sr-topics">
    @foreach ($groups as $group)
        @continue($group['pages'] === [])
        <div @class(['sr-topic', 'sr-topic-fixes' => $group['key'] === ($fixes ?? 'fixes')])>
            <h3><span @class(['sr-square', 's-v'.$group['tint'] => ! empty($group['tint'])]) aria-hidden="true"></span>{{ $group['title'] }}</h3>
            <ul>
                @foreach ($group['pages'] as $page)
                    <li><a href="{{ $page['url'] }}">{{ $page['title'] }}<span class="sr-chev" aria-hidden="true">&rsaquo;</span></a></li>
                @endforeach
            </ul>
        </div>
    @endforeach
</div>
