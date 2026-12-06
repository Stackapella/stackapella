{{-- Every email's footer link (MailUnsubscribe): what it would stop, one button for its kind and one for everything
     they didn't ask for, or that it's done. A plain form: the signed route needs no session or token. --}}
@php($label = $kind === \App\Support\Mail\MailKinds::ALL ? null : __('emails.off.kinds.'.$kind))
@extends('public.layout', ['title' => __($label === null ? 'emails.off.title_all' : 'emails.off.title').' | '.__('meta.brand')])

@section('content')
    @if ($done)
        <x-site.notice :headline="__('emails.off.done_title')" :body="! $account ? __('emails.off.done_address') : ($label === null ? __('emails.off.done_all') : __('emails.off.done', ['kind' => $label]))" />
    @else
        <x-site.notice :headline="__($label === null ? 'emails.off.title_all' : 'emails.off.title')" :body="! $account ? __('emails.off.ask_address') : ($label === null ? __('emails.off.ask_all') : __('emails.off.ask', ['kind' => $label]))">
            <form method="post" action="{{ $action }}" class="flex flex-wrap gap-3">
                @if ($label !== null && $account)
                    <button type="submit" class="btn-primary btn-lg">{{ __('emails.off.button') }}</button>
                    <button type="submit" name="all" value="1" class="btn-secondary btn-lg">{{ __('emails.off.button_all') }}</button>
                @else
                    <button type="submit" name="all" value="1" class="btn-primary btn-lg">{{ __('emails.off.button_all') }}</button>
                @endif
            </form>
        </x-site.notice>
    @endif
@endsection
