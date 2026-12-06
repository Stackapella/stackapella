{{-- Outreach: plain text, exactly as Hillel wrote it (never HTML, so not escaped), and the line to stop more. --}}
{!! $text !!}
@if (! empty($optOut))

--
{!! $optOut['label'] !!}: {!! $optOut['url'] !!}
@endif
