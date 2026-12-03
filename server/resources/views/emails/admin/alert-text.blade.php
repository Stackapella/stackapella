{{-- Plain text: never HTML, so the words are printed as they are, not escaped. --}}
{!! $title !!}

@foreach ($tables ?? [] as $table)
@foreach (\App\Support\Stats\DigestTables::text($table) as $line)
{!! $line !!}
@endforeach

@endforeach
@foreach ($changes ?? [] as $change)
{!! \App\Notifications\Admin\OpsAlert::changeText($change) !!}

@endforeach
@foreach ($lines as $line)
{!! $line !!}

@endforeach
@if (($action ?? null) !== null)
{!! $action['label'] !!}: {!! $action['url'] !!}

@endif
---
{!! __('emails.sent_you', ['because' => __('emails.because.admin')]) !!}
