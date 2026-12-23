{{-- Plain text: never HTML, so the words are printed as they are, not escaped. --}}
@if (! empty($eyebrow))
{!! $eyebrow !!}

@endif
{!! $title !!}

@if (! empty($hello))
{!! $hello !!}

@endif
@foreach ($lines as $line)
{!! \App\Support\Mail\Bold::plain($line) !!}

@endforeach
@if (! empty($code))
{!! $code['digits'] !!}

{!! $code['after'] !!}

@endif
{!! $button !!}: {!! $url !!}
@if (! empty($soon))
{!! $soon !!}
@endif
@if (! empty($steps))

@if (! empty($stepsLabel))
{!! $stepsLabel !!}

@endif
@foreach ($steps as $step)
- {!! $step['title'] !!}@if (! empty($step['line'])): {!! $step['line'] !!}@endif

@if (! empty($step['url']))
  {!! $step['url'] !!}
@endif

@endforeach
@endif
@if (! empty($also))
{!! sprintf($also['text'], ...array_map(fn (array $link): string => $link['label'], $also['links'])) !!}
@foreach ($also['links'] as $link)
- {!! \Illuminate\Support\Str::ucfirst($link['label']) !!}: {!! $link['url'] !!}
@endforeach

@endif

@if (! empty($next))
{!! $next['line'] !!}
{!! $next['button'] !!}: {!! $next['url'] !!}

@endif
@if (! empty($calendar))
{!! $calendar['line'] !!}
@foreach ($calendar['links'] as $link)
{!! $link['label'] !!}: {!! $link['url'] !!}
@endforeach

@endif
@if (! empty($note))
{!! trim(($note['lead'] ?? '').' '.$note['text']) !!}

@endif
@foreach ((array) ($after ?? []) as $line)
{!! $line !!}

@endforeach
@if (! empty($sign))
{!! $sign !!}

@endif
---
{!! ! empty($sentTo) ? __('emails.sent_to', ['email' => $sentTo, 'because' => $because ?? __('emails.because.default')]) : __('emails.sent_you', ['because' => $because ?? __('emails.because.default')]) !!}
@if (! empty($optOut))
{!! $optOut['label'] !!}: {!! $optOut['url'] !!}
@endif
@if (! empty($postal))
{!! $postal !!}
@endif
