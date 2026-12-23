{{-- Every account email (AccountMail) in Hillel's design (2026-12-11, shots-review/emails-2026-12-11/hillel-design-2): a card in
     sections. The first: an eyebrow (some emails), the title, the lines, one button and its short facts line under it. Then a
     tinted band only where the email has a list or an aside: rows parted by thin rules (each title linked with an arrow when
     it has a page), a next step, the calendar, a tinted box. Then the sign-off: the note, the last lines, who it's from. The
     link written out for when the button doesn't work is in the footer (emails.layout, $paste). --}}
@extends('emails.layout', ['flush' => true, 'heading' => false])
@php($p = $palette ?? \App\Support\Mail\EmailSkin::palette(\App\Support\Mail\EmailSkin::SERIOUS))
@php($game = $p['skin'] === \App\Support\Mail\EmailSkin::GAME)

@section('body')
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        {{-- The first section --}}
        <tr><td class="sa-px" style="padding:44px 44px 36px;">
            @if (! empty($hud))
                <p style="margin:0 0 8px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11px;line-height:1.4;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:{{ $p['hud'] }};">{{ $hud }}</p>
            @endif
            @if (! empty($eyebrow))
                <p class="sa-accent" style="margin:0 0 14px;font-size:12px;line-height:16px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:{{ $p['link'] }};">{{ $eyebrow }}</p>
            @endif
            <h1 class="sa-text sa-h1" style="margin:0 0 16px;font-family:{{ $p['headingFont'] }};font-size:34px;line-height:40px;font-weight:800;letter-spacing:{{ $game ? '0.02em' : '-0.02em' }};text-transform:{{ $p['headingCase'] }};color:{{ $p['heading'] }};mso-line-height-rule:exactly;">{{ $title }}</h1>
            @if (! empty($hello))
                <p class="sa-text" style="margin:0 0 14px;font-size:17px;line-height:27px;color:{{ $p['text'] }};">{{ $hello }}</p>
            @endif
            @foreach ($lines as $line)
                <p class="sa-text" style="margin:0 0 {{ $loop->last ? '28px' : '14px' }};font-size:17px;line-height:27px;color:{{ $p['text'] }};mso-line-height-rule:exactly;">@include('emails._words', ['line' => $line])</p>
            @endforeach
            @if (! empty($code))
                {{-- The digits as one word, so a phone offers to copy them and a tap picks them all. --}}
                <p class="sa-text" style="margin:0 0 20px;font-family:{{ $game ? 'ui-monospace,Menlo,Consolas,monospace' : $p['headingFont'] }};font-size:44px;line-height:52px;font-weight:800;letter-spacing:6px;color:{{ $p['heading'] }};mso-line-height-rule:exactly;">{{ $code['digits'] }}</p>
                <p class="sa-text" style="margin:0 0 20px;font-size:17px;line-height:27px;color:{{ $p['text'] }};mso-line-height-rule:exactly;">{{ $code['after'] }}</p>
            @endif
            {{-- The one button: a rounded table cell, the card's width on a phone (the layout's .sa-btn); Outlook on Windows
                 draws its own (VML) at the same size, since it ignores the link's padding and the rounding. --}}
            <!--[if mso]>
            <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="{{ $url }}" style="height:52px;v-text-anchor:middle;width:{{ $buttonWidth }}px;" arcsize="20%" stroke="f" fillcolor="{{ $p['button'] }}">
                <w:anchorlock/>
                <center style="color:{{ $p['buttonText'] }};font-family:Arial,sans-serif;font-size:17px;font-weight:bold;">{{ $button }} &rarr;</center>
            </v:roundrect>
            <![endif]-->
            <!--[if !mso]><!-->
            <table role="presentation" class="sa-btn" cellpadding="0" cellspacing="0" border="0">
                <tr>
                    <td bgcolor="{{ $p['button'] }}" style="background:{{ $p['button'] }};border-radius:10px;text-align:center;">
                        <a href="{{ $url }}" style="display:inline-block;padding:16px 32px;font-size:17px;font-weight:700;line-height:20px;color:{{ $p['buttonText'] }};text-decoration:none;border-radius:10px;">{{ $button }}&nbsp;&rarr;</a>
                    </td>
                </tr>
            </table>
            <!--<![endif]-->
            @if (! empty($soon))
                <p class="sa-muted" style="margin:14px 0 0;font-size:14px;line-height:20px;color:{{ $p['muted'] }};">{{ $soon }}</p>
            @endif
        </td></tr>

        @if ($band)
            {{-- The tinted band: a list or an aside --}}
            <tr><td class="sa-inset sa-rule sa-px" bgcolor="{{ $p['inset'] }}" style="background:{{ $p['inset'] }};border-top:1px solid {{ $p['line'] }};padding:32px 44px {{ empty($also) ? '24px' : '32px' }};">
                @if (! empty($stepsLabel) && ! empty($steps))
                    <p class="sa-muted" style="margin:0 0 8px;font-size:12px;line-height:16px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:{{ $p['muted'] }};">{{ $stepsLabel }}</p>
                @endif
                @if (! empty($steps))
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                        @foreach ($steps as $step)
                            <tr><td class="sa-rule" style="padding:16px 0;{{ $loop->last ? '' : 'border-bottom:1px solid '.$p['line'].';' }}">
                                @if (! empty($step['url']))
                                    <a href="{{ $step['url'] }}" style="text-decoration:none;display:block;">
                                        <span class="sa-text" style="display:block;font-size:16px;line-height:22px;font-weight:700;color:{{ $p['heading'] }};">{{ $step['title'] }}&nbsp;<span class="sa-accent" style="color:{{ $p['link'] }};">&rarr;</span></span>
                                        @if (! empty($step['line']))<span class="sa-muted" style="display:block;margin-top:4px;font-size:15px;line-height:22px;color:{{ $p['muted'] }};">{{ $step['line'] }}</span>@endif
                                    </a>
                                @else
                                    <span class="sa-text" style="display:block;font-size:16px;line-height:22px;font-weight:700;color:{{ $p['heading'] }};">{{ $step['title'] }}</span>
                                    @if (! empty($step['line']))<span class="sa-muted" style="display:block;margin-top:4px;font-size:15px;line-height:22px;color:{{ $p['muted'] }};">{{ $step['line'] }}</span>@endif
                                @endif
                            </td></tr>
                        @endforeach
                    </table>
                @endif
                @if (! empty($next))
                    {{-- One more step, after the main one (the verify email's next lesson): a line and a quieter button. --}}
                    <p class="sa-text" style="margin:{{ empty($steps) ? '0' : '16px' }} 0 12px;font-size:16px;line-height:24px;color:{{ $p['text'] }};">{{ $next['line'] }}</p>
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 8px;">
                        <tr>
                            <td style="border:2px solid {{ $p['button'] }};border-radius:10px;">
                                <a href="{{ $next['url'] }}" class="sa-accent" style="display:inline-block;padding:10px 22px;font-size:15px;font-weight:700;line-height:20px;color:{{ $p['link'] }};text-decoration:none;border-radius:10px;">{{ $next['button'] }}&nbsp;&rarr;</a>
                            </td>
                        </tr>
                    </table>
                @endif
                @if (! empty($calendar))
                    {{-- "Add tomorrow to my calendar": Morning or Evening, each a calendar file (docs/coming-back-plan.md, decision 2). --}}
                    <p class="sa-text" style="margin:{{ empty($steps) && empty($next) ? '0' : '14px' }} 0 8px;font-size:15px;line-height:22px;color:{{ $p['text'] }};">{{ $calendar['line'] }} @foreach ($calendar['links'] as $i => $link)@if ($i > 0) · @endif<a href="{{ $link['url'] }}" class="sa-accent" style="color:{{ $p['link'] }};font-weight:700;">{{ $link['label'] }}</a>@endforeach</p>
                @endif
                @if (! empty($also))
                    {{-- A tinted box (the welcome's "Also free"): one sentence, its links put into the translated words, each escaped first. --}}
                    @php($alsoLinks = array_map(fn (array $link): string => '<a href="'.e($link['url']).'" class="sa-accent" style="color:'.e($p['link']).';font-weight:700;">'.e($link['label']).'</a>', $also['links']))
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 0;">
                        <tr><td class="sa-box sa-muted" bgcolor="{{ $p['box'] }}" style="background:{{ $p['box'] }};border-radius:10px;padding:14px 16px;font-size:14px;line-height:21px;color:{{ $p['muted'] }};">{!! sprintf(e($also['text']), ...$alsoLinks) !!}</td></tr>
                    </table>
                @endif
            </td></tr>
        @endif

        @if ($closing)
            {{-- The sign-off --}}
            <tr><td class="sa-rule sa-px" style="border-top:1px solid {{ $p['line'] }};padding:32px 44px 40px;">
                @if (! empty($note))
                    <p class="sa-text" style="margin:0 0 14px;font-size:16px;line-height:24px;color:{{ $p['text'] }};">@if (! empty($note['lead']))<strong style="font-weight:700;color:{{ $p['heading'] }};">{{ $note['lead'] }}</strong> @endif{{ $note['text'] }}</p>
                @endif
                @foreach ((array) ($after ?? []) as $line)
                    <p class="sa-text" style="margin:0 0 14px;font-size:16px;line-height:24px;color:{{ $p['text'] }};">{{ $line }}</p>
                @endforeach
                @if (! empty($sign))
                    {{-- Signed from Stackapella, never a person (Hillel: "dont use my name" in app emails). --}}
                    <p class="sa-text" style="margin:20px 0 0;font-size:16px;line-height:24px;font-weight:700;color:{{ $p['heading'] }};">{{ $sign }}</p>
                @endif
            </td></tr>
        @endif
    </table>
@endsection
