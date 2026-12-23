<?php

declare(strict_types=1);

namespace App\Mail\Account;

use App\Support\Mail\EmailSkin;
use App\Support\Mail\MailKinds;
use App\Support\Mail\MailUnsubscribe;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Lang;

/**
 * Every account email: one title, a greeting, a few lines, one button, the link written out, a note
 * and a footer saying who it went to and why, all translated (resources/views/emails/action). Sent only
 * about something the person did (docs/conventions.md, "No bulk or recurring email"), and never
 * with text someone else wrote. Queued encrypted: its links sign in, reset or confirm, and the
 * queue (and failed_jobs) sits in the database and its backups.
 */
abstract class AccountMail extends Mailable implements ShouldBeEncrypted, ShouldQueue
{
    use Queueable;
    use SerializesModels;

    /** The skin to wear (EmailSkin); null: the recipient's own, looked up when it's rendered. */
    public ?string $skin = null;

    /**
     * An accent to wear instead of the recipient's (the renderer's), as appearance's fields.
     *
     * @var array{accent?: string|null, customAccent?: string|null}|null
     */
    public ?array $accent = null;

    abstract protected function key(): string;

    /**
     * Wear this skin whoever it's to (the email renderer, which shows both).
     */
    /**
     * @param  array{accent?: string|null, customAccent?: string|null}|null  $accent
     */
    public function skinned(string $skin, ?array $accent = null): static
    {
        $this->skin = $skin;
        $this->accent = $accent;

        return $this;
    }

    /**
     * One of the email's words, its game version in the game skin when it has one
     * (account.mail.<key>.game.<part>, the app's `.game` convention).
     */
    protected function word(string $part, string $skin): string
    {
        $key = 'account.mail.'.$this->key();

        return (string) ($skin === EmailSkin::GAME && Lang::has($key.'.game.'.$part) ? __($key.'.game.'.$part) : __($key.'.'.$part));
    }

    abstract protected function url(): string;

    /**
     * @return list<string>
     */
    protected function lines(): array
    {
        return [__('account.mail.'.$this->key().'.body')];
    }

    /**
     * The small line under the button (how long the link works), from the words when they have one.
     */
    protected function soon(): ?string
    {
        return Lang::has('account.mail.'.$this->key().'.soon') ? (string) __('account.mail.'.$this->key().'.soon') : null;
    }

    /**
     * The note under the divider, a bold lead and its words: the email's own, else "Didn't ask for
     * this? You can ignore this email."
     *
     * @return array{lead: string|null, text: string}|null
     */
    protected function note(): ?array
    {
        $key = 'account.mail.'.$this->key();

        return Lang::has($key.'.note')
            ? ['lead' => Lang::has($key.'.note_lead') ? (string) __($key.'.note_lead') : null, 'text' => (string) __($key.'.note')]
            : ['lead' => (string) __('account.mail.ignore_lead'), 'text' => (string) __('account.mail.ignore')];
    }

    /**
     * Why it was sent, for the footer ("Sent to … because …").
     */
    protected function because(): string
    {
        return (string) (Lang::has('account.mail.'.$this->key().'.because') ? __('account.mail.'.$this->key().'.because') : __('emails.because.default'));
    }

    /**
     * Who it's to, for the footer.
     */
    protected function recipient(): ?string
    {
        $to = $this->to[0]['address'] ?? null;

        return is_string($to) ? $to : null;
    }

    protected function name(): ?string
    {
        return null;
    }

    /**
     * Digits to type, large over the button, and the line between them and it (the sign-up's code), or none.
     *
     * @return array{digits: string, after: string}|null
     */
    protected function code(): ?array
    {
        return null;
    }

    /**
     * A few things in rows under the button, each a bold title and a short line (the Plus welcome's "Also yours now"), or none.
     *
     * @return list<array{title: string, line?: string|null, url?: string|null}>
     */
    protected function steps(): array
    {
        return [];
    }

    /** A small line over the title (`.eyebrow`, Hillel's design: "Your first step"), else none. */
    protected function eyebrow(): ?string
    {
        return Lang::has('account.mail.'.$this->key().'.eyebrow') ? (string) __('account.mail.'.$this->key().'.eyebrow') : null;
    }

    /**
     * One sentence in a tinted box under the list (the welcome's "Also free"): its words with %1$s... where its links go.
     *
     * @return array{text: string, links: list<array{label: string, url: string}>}|null
     */
    protected function also(): ?array
    {
        return null;
    }

    /** A small label over the steps, or none. */
    protected function stepsLabel(): ?string
    {
        return null;
    }

    /** The sign-off, last in the card: the email's own words (`.sign`), else none. Always Stackapella, never a person. */
    protected function sign(): ?string
    {
        return Lang::has('account.mail.'.$this->key().'.sign') ? (string) __('account.mail.'.$this->key().'.sign') : null;
    }

    /** The inbox's preview line (`.preheader`), else none: the mail app shows the email's first words. */
    protected function preheader(): ?string
    {
        return Lang::has('account.mail.'.$this->key().'.preheader') ? (string) __('account.mail.'.$this->key().'.preheader') : null;
    }

    /**
     * A line (or lines) after the note, last before the sign-off (the Plus welcome's offer of help), or none.
     *
     * @return string|list<string>|null
     */
    protected function after(): string|array|null
    {
        return null;
    }

    /**
     * Whether it opens with "Hi :name," on a line of its own.
     */
    protected function greeting(): bool
    {
        return true;
    }

    /**
     * At most one step after the main one, as a line and a quieter button (the verify email's next lesson), or none.
     *
     * @return array{line: string, button: string, url: string}|null
     */
    protected function next(): ?array
    {
        return null;
    }

    /**
     * "Add tomorrow to my calendar" under the next step, with its Morning and Evening links (docs/coming-back-plan.md,
     * decision 2), or none.
     *
     * @return array{line: string, links: list<array{label: string, url: string}>}|null
     */
    protected function calendar(): ?array
    {
        return null;
    }

    public function envelope(): Envelope
    {
        return new Envelope(subject: __('account.mail.'.$this->key().'.subject'));
    }

    public function content(): Content
    {
        $name = $this->name();
        $palette = EmailSkin::paletteFor($this->recipient(), $this->skin, $this->accent);
        $skin = $palette['skin'];

        return new Content(view: 'emails.action', text: 'emails.action-text', with: [
            'palette' => $palette,
            // The game skin's small label over the heading, as the cabinet's HUD.
            'hud' => $skin === EmailSkin::GAME ? __('emails.game.hud') : null,
            'title' => $this->word('title', $skin),
            'hello' => ! $this->greeting() ? null : ($name !== null && $name !== '' ? __('account.mail.hello', ['name' => $name]) : __('account.mail.hello_plain')),
            'lines' => $this->lines(),
            'code' => $this->code(),
            'button' => $this->word('button', $skin),
            'url' => $this->url(),
            'soon' => $this->soon(),
            'next' => $this->next(),
            'calendar' => $this->calendar(),
            'note' => $this->note(),
            'after' => $this->after(),
            // The view's layout (emails.action): the VML button's width for Outlook, and which sections it draws.
            'buttonWidth' => max(190, (int) ceil(mb_strlen($this->word('button', $skin)) * 9.2) + 88),
            'band' => $this->steps() !== [] || $this->next() !== null || $this->calendar() !== null || $this->also() !== null,
            'closing' => $this->note() !== null || ! in_array($this->after(), [null, '', []], true) || $this->sign() !== null,
            'eyebrow' => $this->eyebrow(),
            'also' => $this->also(),
            // The link written out goes in the footer (Hillel's design, 2026-12-11), and the card is drawn in sections.
            'paste' => $this->url(),
            'flush' => true,
            'heading' => false,
            'steps' => $this->steps(),
            'stepsLabel' => $this->stepsLabel(),
            'sign' => $this->sign(),
            'preheader' => $this->preheader(),
            'sentTo' => $this->recipient(),
            'because' => $this->because(),
            'optOut' => $this->optOut(),
            'postal' => (string) config('mail.mudeo.postal_address'),
        ]);
    }

    /**
     * The footer's way out (Hillel, 2026-12-06: "check all emails have 'unsubscribe' links in the footers"): an email
     * sent unasked turns off its own kind; one they asked for, everything they didn't ask for. Its List-Unsubscribe
     * headers are added as it's sent (App\Listeners\MailOptOut).
     *
     * @return array{url: string, label: string}|null
     */
    protected function optOut(): ?array
    {
        // The address itself, not recipient(), which an email may hide to drop "Questions? Just reply." (Plus's welcome).
        $to = $this->to[0]['address'] ?? null;

        if (! is_string($to)) {
            return null;
        }

        $kind = MailKinds::of(static::class);

        return ['url' => MailUnsubscribe::url($to, $kind), 'label' => (string) __(MailKinds::offable($kind) ? 'emails.unsubscribe' : 'emails.unsubscribe_all')];
    }
}
