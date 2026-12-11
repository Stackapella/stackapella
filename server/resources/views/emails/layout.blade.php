{{-- The one layout for our email (account emails, admin alerts, the mudeo note): readable without
     images and with no tracking, in the brand: Warm's colours, light, and dark for mail apps that
     follow the device; the mark (four bars, one per part, on a black square) drawn as table cells;
     tables and inline styles so every mail app draws it the same. `heading` false leaves out the
     title, for a personal note. The footer says who it was sent to and why ($sentTo, $because),
     then the postal address. `$palette` (App\Support\Mail\EmailSkin) is the skin: serious (Warm,
     light and dark) unless the account email is to someone in game mode (the arcade cabinet,
     always dark, `$hud` over the heading). --}}
@php($p = $palette ?? \App\Support\Mail\EmailSkin::palette(\App\Support\Mail\EmailSkin::SERIOUS))
<!doctype html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="color-scheme" content="light dark">
    <meta name="supported-color-schemes" content="light dark">
    <title>{{ $title }}</title>
    {{-- Outlook on Windows: draw at 96 dpi, so the button's VML (emails.action) keeps its size. --}}
    <!--[if mso]><xml><o:OfficeDocumentSettings><o:AllowPNG/><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]-->
    <style>
        @if ($p['skin'] === \App\Support\Mail\EmailSkin::SERIOUS)
        {{-- Dark, for mail apps that follow the device (Hillel's design of 2026-12-11): a dark card and band, teal accents. A
             Blade comment, so it never reaches the email. --}}
        @media (prefers-color-scheme: dark) {
            .sa-page { background: #1d1a17 !important; }
            .sa-card { background: #26221e !important; border-color: #3a342e !important; }
            .sa-inset { background: #211e1a !important; border-color: #3a342e !important; }
            .sa-box { background: #2c2722 !important; }
            .sa-rule { border-color: #3a342e !important; }
            .sa-text, .sa-text a, .sa-text strong { color: #f3eee8 !important; }
            .sa-muted, .sa-muted a { color: #b9afa4 !important; }
            .sa-good { color: #6fdc9b !important; }
            .sa-bad { color: #ff8f85 !important; }
            .sa-warn { color: #f2b45a !important; }
            .sa-flat { color: #b9afa4 !important; }
            .sa-accent, .sa-accent a, .sa-text a.sa-accent, .sa-muted a.sa-accent { color: {{ $p['linkDark'] ?? '#5cc4b8' }} !important; }
        }
        /* Outlook.com and Outlook's apps in dark mode mark the email (data-ogsc for text, data-ogsb for backgrounds) and
           ignore the media query: the same dark, so they don't invert it into their own. */
        [data-ogsb] .sa-page { background: #1d1a17 !important; }
        [data-ogsb] .sa-card { background: #26221e !important; border-color: #3a342e !important; }
        [data-ogsb] .sa-inset { background: #211e1a !important; }
        [data-ogsb] .sa-box { background: #2c2722 !important; }
        [data-ogsc] .sa-text, [data-ogsc] .sa-text a, [data-ogsc] .sa-text strong { color: #f3eee8 !important; }
        [data-ogsc] .sa-muted, [data-ogsc] .sa-muted a { color: #b9afa4 !important; }
        [data-ogsc] .sa-accent, [data-ogsc] .sa-accent a { color: {{ $p['linkDark'] ?? '#5cc4b8' }} !important; }
        @endif
        @media (max-width: 620px) {
            .sa-card { padding: 24px 20px 20px !important; }
            /* A card drawn in sections (every account email): no card padding, each section's own, narrower on a phone. */
            .sa-card.sa-flush { padding: 0 !important; }
            .sa-px { padding-left: 24px !important; padding-right: 24px !important; }
            .sa-h1 { font-size: 30px !important; line-height: 36px !important; }
            /* The button the card's width on a phone, a thumb's easy target; a mail app without the query keeps its own width. */
            .sa-btn { width: 100% !important; }
            .sa-btn a { display: block !important; text-align: center !important; }
        }
    </style>
</head>
<body class="sa-page" bgcolor="{{ $p['page'] }}" style="margin:0;padding:0;background:{{ $p['page'] }};">
    @if (! empty($preheader))
        {{-- The inbox's preview line, hidden in the email; the spacers stop a mail app filling the rest of the preview from the body. --}}
        <div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">{{ $preheader }}{!! str_repeat('&#847;&zwnj;&nbsp;', 60) !!}</div>
    @endif
    <table role="presentation" class="sa-page" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{{ $p['page'] }}" style="background:{{ $p['page'] }};">
        <tr>
            <td align="center" style="padding:32px 12px 40px;">
                <!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;">
                    <tr>
                        <td style="padding:0 8px 20px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;">
                            <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                                <tr>
                                    <td width="28" height="28" style="width:28px;height:28px;background:#000000;border-radius:5px;padding:0;vertical-align:top;">
                                        {{-- The mark as the app's header draws it (web/js/logo-mark.js), at 28 px: each bar its own
                                             table, so each keeps its own width (rows of one table share the widest), and each
                                             cell aligned left, as the outer cell's centring would otherwise reach the bars (the
                                             bars always share a left edge). --}}
                                        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="28" style="width:28px;">
                                            <tr><td style="height:8px;font-size:0;line-height:8px;mso-line-height-rule:exactly;">&nbsp;</td></tr>
                                            <tr><td align="left" style="padding:0 0 0 4px;font-size:0;line-height:0;text-align:left;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="20" style="width:20px;"><tr><td width="20" height="2" style="width:20px;height:2px;background:#ff9139;border-radius:1px;font-size:0;line-height:2px;mso-line-height-rule:exactly;">&nbsp;</td></tr></table></td></tr>
                                            <tr><td style="height:1px;font-size:0;line-height:1px;mso-line-height-rule:exactly;">&nbsp;</td></tr>
                                            <tr><td align="left" style="padding:0 0 0 4px;font-size:0;line-height:0;text-align:left;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="15" style="width:15px;"><tr><td width="15" height="2" style="width:15px;height:2px;background:#ffea6b;border-radius:1px;font-size:0;line-height:2px;mso-line-height-rule:exactly;">&nbsp;</td></tr></table></td></tr>
                                            <tr><td style="height:1px;font-size:0;line-height:1px;mso-line-height-rule:exactly;">&nbsp;</td></tr>
                                            <tr><td align="left" style="padding:0 0 0 4px;font-size:0;line-height:0;text-align:left;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="17" style="width:17px;"><tr><td width="17" height="2" style="width:17px;height:2px;background:#45eca4;border-radius:1px;font-size:0;line-height:2px;mso-line-height-rule:exactly;">&nbsp;</td></tr></table></td></tr>
                                            <tr><td style="height:1px;font-size:0;line-height:1px;mso-line-height-rule:exactly;">&nbsp;</td></tr>
                                            <tr><td align="left" style="padding:0 0 0 4px;font-size:0;line-height:0;text-align:left;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="12" style="width:12px;"><tr><td width="12" height="2" style="width:12px;height:2px;background:#968dfd;border-radius:1px;font-size:0;line-height:2px;mso-line-height-rule:exactly;">&nbsp;</td></tr></table></td></tr>
                                            <tr><td style="height:9px;font-size:0;line-height:9px;mso-line-height-rule:exactly;">&nbsp;</td></tr>
                                        </table>
                                    </td>
                                    <td class="sa-text" style="padding-left:10px;font-size:18px;font-weight:800;letter-spacing:-0.01em;color:{{ $p['heading'] }};vertical-align:middle;">{{ __('emails.brand') }}</td>
                                </tr>
                            </table>
                        </td>
                    </tr>
                    <tr>
                        <td class="sa-card sa-text{{ ! empty($flush) ? ' sa-flush' : '' }}" bgcolor="{{ $p['card'] }}" style="background:{{ $p['card'] }};border:1px solid {{ $p['line'] }};border-radius:16px;padding:{{ ! empty($flush) ? '0' : '30px 30px 24px' }};overflow:hidden;font-family:{{ $p['body'] }};font-size:15px;line-height:1.65;color:{{ $p['text'] }};">
                            @if (! empty($hud))
                                <p style="margin:0 0 8px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11px;line-height:1.4;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:{{ $p['hud'] }};">{{ $hud }}</p>
                            @endif
                            @if ($heading ?? true)
                                <h1 class="sa-text" style="margin:0 0 14px;font-family:{{ $p['headingFont'] }};font-size:22px;line-height:1.3;font-weight:800;letter-spacing:{{ $p['skin'] === \App\Support\Mail\EmailSkin::GAME ? '0.02em' : '-0.01em' }};text-transform:{{ $p['headingCase'] }};color:{{ $p['heading'] }};">{{ $title }}</h1>
                            @endif
                            @yield('body')
                        </td>
                    </tr>
                    <tr>
                        {{-- The footer (Hillel's design, 2026-12-11): the link written out for when the button doesn't work, short;
                             then who it went to and why, and the postal address with the way out on one line. --}}
                        <td class="sa-muted" style="padding:24px 8px 0;font-family:{{ $p['body'] }};font-size:12px;line-height:18px;color:{{ $p['muted'] }};">
                            @if (! empty($paste))
                                <p class="sa-muted" style="margin:0 0 10px;">{{ __('emails.paste') }}<br><a href="{{ $paste }}" class="sa-muted" style="color:{{ $p['muted'] }};text-decoration:underline;word-break:break-all;">{{ \App\Support\Mail\ShortLink::of($paste) }}</a></p>
                            @endif
                            <p class="sa-muted" style="margin:0;">
                            @hasSection('footer')
                                @yield('footer')
                            @else
                                {{ ! empty($sentTo) ? __('emails.sent_to', ['email' => $sentTo, 'because' => $because ?? __('emails.because.default')]) : __('emails.sent_you', ['because' => $because ?? __('emails.because.default')]) }}
                            @endif
                            @if (! empty($postal) || ! empty($optOut))
                                <br>@if (! empty($postal)){{ $postal }}@endif @if (! empty($postal) && ! empty($optOut))&nbsp;&middot;&nbsp;@endif @if (! empty($optOut))<a href="{{ $optOut['url'] }}" class="sa-muted" style="color:{{ $p['muted'] }};text-decoration:underline;">{{ $optOut['label'] }}</a>@endif
                            @endif
                            </p>
                        </td>
                    </tr>
                </table>
                <!--[if mso]></td></tr></table><![endif]-->
            </td>
        </tr>
    </table>
</body>
</html>
