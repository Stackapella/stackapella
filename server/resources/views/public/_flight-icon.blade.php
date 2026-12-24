{{-- What stands in a painted ring on a shared flight's page (css/flight.css, .fs-ring): `$icon` play, again, plane (theirs to fly) or pair (two of them). The words beside it say it. --}}
<span class="fs-ring" aria-hidden="true">
    @if ($icon === 'play')
        <svg viewBox="0 0 24 24"><path d="M7.6 4.9v14.2c0 .8.9 1.3 1.6.9l11-7.1c.6-.4.6-1.3 0-1.7l-11-7.1c-.7-.5-1.6 0-1.6.8z" fill="#3b2c2a"/></svg>
    @elseif ($icon === 'again')
        <svg viewBox="0 0 24 24" fill="none" stroke="#3b2c2a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v4.5h4.5"/></svg>
    @else
        {{-- The game's plane, its tips red; a friend's are violet. --}}
        <svg viewBox="{{ $icon === 'pair' ? '0 0 34 34' : '0 0 24 24' }}">
            @foreach ($icon === 'pair' ? ['translate(11 0)' => '#c43a26', 'translate(0 11)' => '#5b3fc0'] : ['translate(0 0)' => '#c43a26'] as $place => $tips)
                <g transform="{{ $place }}">
                    <path d="M22 2 1 11l7.2 3.4z" fill="#fffaf0"/><path d="M22 2 9.4 14.8 13 22z" fill="#efe4cf"/><path d="M22 2 8.2 14.4l.6 5 2.4-3.3z" fill="#d5c4a8"/>
                    <path d="M1 11l4.2-1.8 2.2 2.3-1.7 1.7zM13 22l-1.7-3.5 1.6-2 2.3.6z" fill="{{ $tips }}"/>
                    <path d="M22 2 1 11l7.2 3.4L8.8 19.4l2.4-3L13 22z" fill="none" stroke="#3b2c2a" stroke-width="1.1" stroke-linejoin="round"/>
                </g>
            @endforeach
        </svg>
    @endif
</span>
