{{-- An alert to the admin (ops, second factor, sign-in): the title, its tables (the digest's), and its lines. --}}
@extends('emails.layout', ['because' => __('emails.because.admin')])

@section('body')
    @foreach ($tables ?? [] as $table)
        <p class="sa-text" style="margin:0 0 8px;color:#211a15;font-weight:700;">{{ $table['title'] }}</p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;margin:0 0 20px;font-size:13px;line-height:1.35;">
            <tr>
                @foreach ($table['head'] as $i => $cell)
                    <th class="sa-muted sa-rule" align="{{ in_array($i, $table['numbers'], true) ? 'right' : 'left' }}" style="padding:6px 0 6px {{ $i === 0 ? '0' : '8px' }};border-bottom:1px solid #e6ddd3;color:#7a6e63;font-weight:600;font-size:11px;text-align:{{ in_array($i, $table['numbers'], true) ? 'right' : 'left' }};">{{ $cell }}</th>
                @endforeach
            </tr>
            @foreach ($table['rows'] as $r => $row)
                <tr>
                    @foreach ($row as $i => $cell)
                        @php($tone = $i === ($table['toneColumn'] ?? -1) ? ($table['tones'][$r] ?? null) : null)
                        <td class="{{ $tone !== null ? 'sa-'.$tone : 'sa-text' }} sa-rule" align="{{ in_array($i, $table['numbers'], true) ? 'right' : 'left' }}" style="padding:6px 0 6px {{ $i === 0 ? '0' : '8px' }};border-bottom:1px solid #efe8e0;color:{{ ['good' => '#17703f', 'bad' => '#b42318', 'flat' => '#6f6459'][$tone] ?? '#211a15' }};{{ $tone !== null && $tone !== 'flat' ? 'font-weight:600;' : '' }}text-align:{{ in_array($i, $table['numbers'], true) ? 'right' : 'left' }};{{ in_array($i, $table['numbers'], true) ? (($table['wrap'] ?? false) ? '' : 'white-space:nowrap;').'font-variant-numeric:tabular-nums;' : 'overflow-wrap:anywhere;'.($table['numbers'] === [] && $i === 0 ? 'width:40%;' : '') }}">{{ $cell }}</td>
                    @endforeach
                </tr>
            @endforeach
        </table>
        @if (($table['note'] ?? '') !== '')
            <p class="sa-muted" style="margin:-12px 0 20px;color:#7a6e63;font-size:12px;">{{ $table['note'] }}</p>
        @endif
    @endforeach
    {{-- Readiness changes: better in green, worse in red, each with an arrow and a word, never colour alone; each state's
         word in its own colour (pass green, warn amber, fail red). --}}
    @php($stateColor = ['pass' => ['sa-good', '#17703f'], 'warn' => ['sa-warn', '#8a5300'], 'fail' => ['sa-bad', '#b42318']])
    @foreach ($changes ?? [] as $change)
        @php([$dirClass, $dirColor] = $change['better'] ? ['sa-good', '#17703f'] : ['sa-bad', '#b42318'])
        <p class="sa-text" style="margin:0 0 4px;color:#211a15;">
            <span class="{{ $dirClass }}" style="display:inline-block;padding:1px 8px;margin:0 6px 0 0;border:1px solid currentColor;border-radius:10px;color:{{ $dirColor }};font-weight:700;font-size:12px;">{{ $change['better'] ? '▲' : '▼' }} {{ __('ops.readiness.'.($change['better'] ? 'better' : 'worse')) }}</span>
            <strong>{{ $change['label'] }}</strong>:
            @if ($change['from'] === null)
                <span class="sa-muted" style="color:#7a6e63;">{{ __('ops.readiness.new') }}</span>
            @else
                <span class="{{ $stateColor[$change['from']][0] ?? 'sa-text' }}" style="color:{{ $stateColor[$change['from']][1] ?? '#211a15' }};font-weight:600;">{{ $change['from'] }}</span>
            @endif
            &rarr;
            <span class="{{ $stateColor[$change['to']][0] ?? 'sa-text' }}" style="color:{{ $stateColor[$change['to']][1] ?? '#211a15' }};font-weight:600;">{{ $change['to'] }}</span>
        </p>
        <p class="sa-muted" style="margin:0 0 14px;color:#6f6459;">{{ $change['message'] }}@if ($change['fix'] !== '') {{ __('ops.readiness.fix', ['fix' => $change['fix']]) }}@endif</p>
    @endforeach
    @foreach ($lines as $line)
        <p class="sa-text" style="margin:0 0 12px;color:#211a15;">{{ $line }}</p>
    @endforeach
    @if (($action ?? null) !== null)
        <p style="margin:16px 0 4px;"><a href="{{ $action['url'] }}" style="display:inline-block;padding:10px 18px;border-radius:8px;background:#211a15;color:#ffffff;text-decoration:none;font-weight:600;">{{ $action['label'] }}</a></p>
    @endif
@endsection
