{{-- The hub's Play group (docs/fly-the-song-launch-page-plan.md, "Address"): the singing game's one card, with its own
     picture, last and only while the game is open to everyone. Not a tool, so it's in no count and no chip; the search finds it. --}}
            <link rel="stylesheet" href="{{ \App\Support\Http\StaticVersions::url((string) config('app.web_path'), '/css/fly-card.css') }}">
            <section class="s-th-grp s-v1" id="play" aria-labelledby="grp-play" data-tools-group="play">
                <div class="s-th-grp-head">
                    <p class="s-grp-num" aria-hidden="true">{{ str_pad((string) $number, 2, '0', STR_PAD_LEFT) }}</p>
                    <h2 id="grp-play">{{ __('games.fly.card.group') }}</h2>
                    <p>{{ __('games.fly.card.group_line') }}</p>
                </div>
                <ul class="s-th-list">
                    <li class="fp-card" data-tools-card data-search="{{ mb_strtolower(__('games.fly.headline').' '.__('games.fly.card.line').' '.__('games.fly.eyebrow')) }}">
                        <a href="{{ $game }}" class="s-th-card">
                            <img src="{{ \App\Support\Pages\FlyPage::file('card.webp') }}" width="640" height="320" alt="" loading="lazy" decoding="async">
                            <span class="fp-card-words">
                                <span class="s-th-card-top"><b>{{ __('games.fly.headline') }}</b><span class="s-th-mic" title="{{ __('games.fly.card.mic') }}"><span aria-hidden="true">{{ __('site.tools.index.mic') }}</span><span class="sr-only">{{ __('games.fly.card.mic') }}</span></span></span>
                                <span class="s-th-line">{{ __('games.fly.card.line') }}</span>
                                <span class="s-th-go" aria-hidden="true">{{ __('games.fly.card.open') }} <x-site.icon name="arrow" size="16" /></span>
                            </span>
                        </a>
                    </li>
                </ul>
            </section>
