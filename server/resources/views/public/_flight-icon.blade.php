{{-- The game's plane beside a button's words on a shared flight's page: `$icon` plane (theirs to fly) or pair (two of them, the friend's tips violet). The words say it. --}}
<svg width="{{ $icon === 'pair' ? 34 : 24 }}" height="{{ $icon === 'pair' ? 34 : 24 }}" viewBox="{{ $icon === 'pair' ? '0 0 34 34' : '0 0 24 24' }}" class="fs-plane" aria-hidden="true">
    @foreach ($icon === 'pair' ? ['translate(11 0)' => '#c43a26', 'translate(0 11)' => '#5b3fc0'] : ['translate(0 0)' => '#c43a26'] as $place => $tips)
        <g transform="{{ $place }}">
            <path d="M22 2 1 11l7.2 3.4z" fill="#fffaf0"/><path d="M22 2 9.4 14.8 13 22z" fill="#efe4cf"/><path d="M22 2 8.2 14.4l.6 5 2.4-3.3z" fill="#d5c4a8"/>
            <path d="M1 11l4.2-1.8 2.2 2.3-1.7 1.7zM13 22l-1.7-3.5 1.6-2 2.3.6z" fill="{{ $tips }}"/>
            <path d="M22 2 1 11l7.2 3.4L8.8 19.4l2.4-3L13 22z" fill="none" stroke="#3b2c2a" stroke-width="1.1" stroke-linejoin="round"/>
        </g>
    @endforeach
</svg>
