{{-- Report (reports.create): signed out too. The honeypot stays empty. --}}
<dialog class="m-auto w-[min(28rem,calc(100%-2rem))] rounded-3xl border border-line bg-panel p-6 text-cream backdrop:bg-black/60" data-report aria-labelledby="report-title">
    <form method="dialog" class="space-y-4" data-report-form data-harmony="{{ $report['harmonyId'] }}" data-api="{{ $links['api'] ?? '' }}">
        <h2 id="report-title" class="text-xl font-bold">{{ __('sharing.page.report_title') }}</h2>
        <fieldset class="space-y-2">
            <legend class="mb-1 text-sm text-muted">{{ __('sharing.page.report_why') }}</legend>
            @foreach (['copyright', 'offensive', 'spam', 'personal', 'other'] as $reason)
                <label class="check-row text-sm"><input type="radio" name="reason" value="{{ $reason }}" class="radio" @checked($loop->first) required> <span>{{ __('sharing.page.reasons.'.$reason) }}</span></label>
            @endforeach
        </fieldset>
        <label class="block text-sm text-muted">{{ __('sharing.page.report_note') }}
            <textarea name="note" maxlength="500" rows="3" class="input mt-1"></textarea>
        </label>
        <input type="text" name="website" class="hidden" tabindex="-1" autocomplete="off" aria-hidden="true">
        <div class="hidden min-h-16" data-turnstile></div>
        <p class="hidden text-sm" role="status" data-report-status data-sent="{{ __('sharing.page.report_sent') }}" data-failed="{{ __('sharing.page.report_failed') }}"></p>
        <div class="flex justify-end gap-3">
            <button type="button" class="btn-ghost btn-sm" data-report-close>{{ __('sharing.page.cancel') }}</button>
            <button type="submit" class="btn-primary btn-sm" data-report-send>{{ __('sharing.page.report_send') }}</button>
        </div>
    </form>
</dialog>
