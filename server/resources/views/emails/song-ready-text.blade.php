{{-- "Your song is ready" (App\Mail\Account\SongReady): a plain note, never HTML, so the words are printed as they are. --}}
{!! $body !!}

---
{!! ! empty($sentTo) ? __('emails.sent_to', ['email' => $sentTo, 'because' => $because]) : __('emails.sent_you', ['because' => $because]) !!}
@if (! empty($optOut))
{!! $optOut['label'] !!}: {!! $optOut['url'] !!}
@endif
@if (! empty($postal))
{!! $postal !!}
@endif
