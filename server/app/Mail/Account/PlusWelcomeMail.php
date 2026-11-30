<?php

declare(strict_types=1);

namespace App\Mail\Account;

use App\Support\Http\Hosts;
use Illuminate\Mail\Mailables\Address;
use Illuminate\Mail\Mailables\Envelope;

/**
 * Welcome to Plus (Hillel, 2026-11-30: "make sure we also send a nice email to the user to welcome them to Plus, give an
 * overview of Plus features and make it clear we're here to help"): once an account, on its first paid Plus. The list is
 * what this account has now (PlusWelcome::items), the words ai-marketing's, OK'd by Hillel. Replies reach support.
 */
final class PlusWelcomeMail extends AccountMail
{
    /**
     * @param  list<string>  $items  the features to list, keys of account.mail.plus_welcome.item
     * @param  array<string, string|int>  $with  their placeholders (storage, minutes)
     */
    public function __construct(public readonly string $person, public readonly array $items, public readonly array $with = []) {}

    protected function key(): string
    {
        return 'plus_welcome';
    }

    /** "Welcome to Plus, Ana" (title_noname without a name), as its own words say rather than a "Hi". */
    protected function word(string $part, string $skin): string
    {
        if ($part === 'title') {
            return $this->person !== '' ? (string) __('account.mail.plus_welcome.title', ['name' => $this->person]) : (string) __('account.mail.plus_welcome.title_noname');
        }

        return parent::word($part, $skin);
    }

    protected function greeting(): bool
    {
        return false;
    }

    protected function url(): string
    {
        return Hosts::appLink('/?ref=plus-welcome');
    }

    public function envelope(): Envelope
    {
        return new Envelope(subject: (string) __('account.mail.plus_welcome.subject'), replyTo: [new Address((string) config('site.contact_email'))]);
    }

    protected function lines(): array
    {
        return [
            (string) __('account.mail.plus_welcome.body'),
            ...array_map(fn (string $item): string => '• '.__('account.mail.plus_welcome.item.'.$item, $this->with), $this->items),
        ];
    }

    /** @return array{lead: string|null, text: string} */
    protected function note(): array
    {
        return ['lead' => (string) __('account.mail.plus_welcome.note_lead'), 'text' => (string) __('account.mail.plus_welcome.note')];
    }

    /** Hillel's offer of help, last. */
    protected function after(): string
    {
        return (string) __('account.mail.plus_welcome.help');
    }

    /** No "Questions? Just reply." in the footer: the help line says it (Hillel, 2026-11-30). */
    protected function recipient(): ?string
    {
        return null;
    }
}
