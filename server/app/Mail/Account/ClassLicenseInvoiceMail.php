<?php

declare(strict_types=1);

namespace App\Mail\Account;

use Illuminate\Mail\Mailables\Address;
use Illuminate\Mail\Mailables\Envelope;

/**
 * A class licence's invoice, to the billing contact the teacher gave (docs/class-license-plan.md, as a choir plan's,
 * ChoirInvoiceMail): one email an invoice, pointing to Stripe's own invoice page. Stripe's own invoice email goes to
 * the teacher.
 */
final class ClassLicenseInvoiceMail extends AccountMail
{
    public function __construct(
        public readonly string $requester,
        public readonly int $students,
        public readonly string $amount,
        public readonly string $due,
        public readonly string $invoiceUrl,
        /** The school billed, when the teacher gave one. */
        public readonly ?string $organisation = null,
    ) {}

    protected function key(): string
    {
        return 'class_invoice';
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
        // A reply reaches support, never a no-reply address.
        return new Envelope(subject: (string) __('account.mail.class_invoice.subject'), replyTo: [new Address((string) config('site.contact_email'))]);
    }

    protected function lines(): array
    {
        $named = $this->requester !== '';
        $org = $this->organisation !== null && trim($this->organisation) !== '' ? $this->organisation : null;
        $key = 'account.mail.class_invoice.'.($org === null ? ($named ? 'body' : 'body_teacher') : ($named ? 'body_org' : 'body_org_teacher'));

        return [
            (string) __($key, ['requester' => $this->requester, 'organisation' => (string) $org]),
            (string) __('account.mail.class_invoice.what', ['students' => $this->students]),
            (string) __('account.mail.class_invoice.amount', ['amount' => $this->amount]),
            (string) __('account.mail.class_invoice.due', ['due' => $this->due]),
        ];
    }

    /** Under the button: how to pay, and the PDF, on Stripe's page. */
    protected function soon(): string
    {
        return (string) __('account.mail.class_invoice.how');
    }

    /** No "Didn't ask for this?": the teacher asked, and the footer says who. */
    protected function note(): ?array
    {
        return null;
    }

    protected function because(): string
    {
        return $this->requester !== ''
            ? (string) __('account.mail.class_invoice.because', ['requester' => $this->requester])
            : (string) __('account.mail.class_invoice.because_teacher');
    }
}
