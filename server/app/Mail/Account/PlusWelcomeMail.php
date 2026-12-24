<?php

declare(strict_types=1);

namespace App\Mail\Account;

use App\Support\Http\Hosts;
use Illuminate\Mail\Mailables\Address;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Support\Facades\Lang;

/**
 * Welcome to Plus (Hillel, 2026-11-30: "make sure we also send a nice email to the user to welcome them to Plus, give an
 * overview of Plus features and make it clear we're here to help"): once an account, on its first paid Plus. Since the
 * reviews of 2026-12-10: thanks, then one first thing to do (PlusWelcome::lead, from what led to the purchase) and the
 * button, then the rest of what this account has now (PlusWelcome::items) in three short groups. Replies reach support.
 */
final class PlusWelcomeMail extends AccountMail
{
    /** The groups the rest is shown in, each item in its group's order. */
    private const GROUPS = [
        'take' => ['tracks', 'mixes', 'stems', 'flights'],
        'sing' => ['together', 'together_seats', 'flight_friends'],
        'make' => ['parts', 'private', 'choir', 'storage'],
    ];

    /**
     * @param  list<string>  $items  what this account has, keys of account.mail.plus_welcome.item
     * @param  array<string, string|int>  $with  their placeholders (storage, minutes)
     * @param  string|null  $lead  the first thing to do, one of $items (PlusWelcome::lead); null: the first that has a lead
     */
    public function __construct(public readonly string $person, public readonly array $items, public readonly array $with = [], public readonly ?string $lead = null) {}

    protected function key(): string
    {
        return 'plus_welcome';
    }

    /** The lead's words: the one asked for when it's this account's, else the first of its items that has a lead. */
    private function first(): string
    {
        $leads = array_values(array_filter(array_map(fn (string $item): string => self::leadOf($item), $this->items), fn (string $item): bool => Lang::has('account.mail.plus_welcome.lead.'.$item)));
        $asked = $this->lead !== null ? self::leadOf($this->lead) : null; // kept only if it's one of this account's ($leads)

        return $asked !== null && in_array($asked, $leads, true) ? $asked : ($leads[0] ?? 'mixes');
    }

    /** An item's lead: inviting friends has one, whichever of its two words the account gets. */
    public static function leadOf(string $item): string
    {
        return $item === 'together_seats' ? 'together' : $item;
    }

    private function says(string $part): string
    {
        return (string) __('account.mail.plus_welcome.lead.'.$this->first().'.'.$part, $this->with);
    }

    /** "Welcome to Plus, Ana" (title_noname without a name), as its own words say rather than a "Hi"; the lead's button. */
    protected function word(string $part, string $skin): string
    {
        return match ($part) {
            'title' => $this->person !== '' ? (string) __('account.mail.plus_welcome.title', ['name' => $this->person]) : (string) __('account.mail.plus_welcome.title_noname'),
            'button' => $this->says('button'),
            default => parent::word($part, $skin),
        };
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
        return new Envelope(subject: $this->says('subject'), replyTo: [new Address((string) config('site.contact_email'))]);
    }

    protected function lines(): array
    {
        return [(string) __('account.mail.plus_welcome.thanks').' '.$this->says('line'), $this->says('try')];
    }

    /**
     * The rest, grouped: each group a line of its items' sentences, the lead left out, an empty group not shown.
     *
     * @return list<array{title: string, line?: string|null}>
     */
    protected function steps(): array
    {
        $groups = [];

        foreach (self::GROUPS as $group => $members) {
            $words = [];

            foreach ($members as $item) {
                if (in_array($item, $this->items, true) && self::leadOf($item) !== $this->first()) {
                    $words[] = (string) __('account.mail.plus_welcome.item.'.$item, $this->with);
                }
            }

            if ($words !== []) {
                // Each item its own short sentence: joined with "and", a group read as one muddled list.
                $line = implode(' ', array_map(fn (string $word): string => mb_strtoupper(mb_substr($word, 0, 1)).mb_substr($word, 1).'.', $words));
                $groups[] = ['title' => (string) __('account.mail.plus_welcome.group.'.$group), 'line' => $line];
            }
        }

        return $groups;
    }

    protected function stepsLabel(): string
    {
        return (string) __('account.mail.plus_welcome.also');
    }

    /** @return array{lead: string|null, text: string} */
    protected function note(): array
    {
        return ['lead' => (string) __('account.mail.plus_welcome.note_lead'), 'text' => (string) __('account.mail.plus_welcome.note')];
    }

    /** The offer of help, last. */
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
