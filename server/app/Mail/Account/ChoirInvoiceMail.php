<?php

declare(strict_types=1);

namespace App\Mail\Account;

use Illuminate\Mail\Mailables\Address;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Support\Facades\Lang;

/**
 * A choir plan's invoice, to the billing contact the director gave (Hillel's pick A, 2026-11-30; director path fix 8):
 * one email an invoice, pointing to Stripe's own invoice page (pay by card or bank, the PDF). Stripe's own invoice email
 * goes to the director, whose Stripe email is never changed. The words are ai-marketing's, OK'd by Hillel 2026-11-30.
 */
final class ChoirInvoiceMail extends AccountMail
{
    /**
     * The founding season's "what it's for" line: left out of lang/en until its words are approved, and the email simply
     * goes without it meanwhile (Lang::has), so it's named here rather than as a key that must exist.
     */
    private const WHAT_FOUNDING = 'account.mail.choir_invoice.what_founding';

    public function __construct(
        public readonly string $choir,
        public readonly string $requester,
        /** choir_25 or choir_60, named in the email's own language */
        public readonly string $plan,
        public readonly int $singers,
        public readonly string $amount,
        public readonly string $due,
        public readonly string $invoiceUrl,
        /** The organisation billed, when the director gave one. */
        public readonly ?string $organisation = null,
        /** The founding season's end, written out; null for a yearly plan. */
        public readonly ?string $until = null,
    ) {}

    protected function key(): string
    {
        return 'choir_invoice';
    }

    /** Its title names the choir ("An invoice for :choir"), as the shared words don't pass a name. */
    protected function word(string $part, string $skin): string
    {
        return strtr(parent::word($part, $skin), [':choir' => $this->choir]);
    }

    /** Addressed to the billing contact, who has no name here. */
    protected function greeting(): bool
    {
        return false;
    }

    protected function url(): string
    {
        return $this->invoiceUrl;
    }

    public function envelope(): Envelope
    {
        // "Questions? Just reply": a reply reaches support, never a no-reply address.
        return new Envelope(subject: (string) __('account.mail.choir_invoice.subject', ['choir' => $this->choir]), replyTo: [new Address((string) config('site.contact_email'))]);
    }

    protected function lines(): array
    {
        return [
            $this->opening(),
            ...$this->what(),
            (string) __('account.mail.choir_invoice.amount', ['amount' => $this->amount]),
            (string) __('account.mail.choir_invoice.due', ['due' => $this->due]),
        ];
    }

    /**
     * What it's for: a yearly plan's line, or the founding season's once its words are approved (what_founding), else
     * none for the founding season rather than a year it isn't.
     *
     * @return list<string>
     */
    private function what(): array
    {
        if ($this->plan === 'founding') {
            return Lang::has(self::WHAT_FOUNDING) ? [(string) __(self::WHAT_FOUNDING, ['until' => (string) $this->until, 'singers' => $this->singers])] : [];
        }

        return [(string) __('account.mail.choir_invoice.what', ['plan' => (string) __('account.mail.choir_invoice.plans.'.$this->plan), 'singers' => $this->singers])];
    }

    /**
     * Who asked, and for whom: the organisation billed, where it's sent (body_org, ai-marketing's words, OK'd by Hillel
     * 2026-11-30), never when it's the choir's own name ("to St Mark's Singers, for the St Mark's Singers plan").
     */
    private function opening(): string
    {
        $named = $this->requester !== '';
        $org = $this->organisation !== null && self::plain($this->organisation) !== self::plain($this->choir) ? $this->organisation : null;
        $key = 'account.mail.choir_invoice.'.($org === null ? ($named ? 'body' : 'body_choir') : ($named ? 'body_org' : 'body_org_choir'));

        return (string) __($key, ['requester' => $this->requester, 'organisation' => (string) $org, 'choir' => $this->choir]);
    }

    /** A name compared without case or spaces. */
    private static function plain(string $name): string
    {
        return mb_strtolower((string) preg_replace('/\s+/u', '', $name));
    }

    /** Under the button, which it explains (ai-marketing): how to pay, and the PDF, on Stripe's page. */
    protected function soon(): string
    {
        return (string) __('account.mail.choir_invoice.how');
    }

    /** No "Didn't ask for this?": the director asked, and the footer says who. */
    protected function note(): ?array
    {
        return null;
    }

    protected function because(): string
    {
        return $this->requester !== ''
            ? (string) __('account.mail.choir_invoice.because', ['requester' => $this->requester, 'choir' => $this->choir])
            : (string) __('account.mail.choir_invoice.because_choir', ['choir' => $this->choir]);
    }
}
