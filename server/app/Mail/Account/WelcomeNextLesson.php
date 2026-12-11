<?php

declare(strict_types=1);

namespace App\Mail\Account;

use App\Actions\Billing\PlusWelcome;
use App\Models\User;
use App\Support\Flags;
use App\Support\Http\Hosts;
use App\Support\Mail\CalendarLinks;
use App\Support\Mail\EmailSkin;
use App\Support\Mail\NextLesson;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Support\Facades\Lang;

/**
 * The welcome for a Google or Apple sign-up (docs/coming-back-plan.md, decision 1, Hillel's yes of 2026-12-01; the copy and
 * engagement reviews of 2026-12-10): once, a few minutes after the account is made (so the device's lessons have synced).
 * Before the first song's launch (part_emails off) it names the course's next lesson, with "Add tomorrow to my calendar";
 * from the launch it names the song (Amazing Grace, or the tune once lesson 1's part is kept) and opens Home, which leads
 * with the same next step. Only these sign-ups get it, so there's no "Didn't sign up?": "We only send this once" instead.
 */
final class WelcomeNextLesson extends AccountMail
{
    /** @param  string|null  $as  the email renderer's: this version (first, lesson, song or tune) whatever the account and switch */
    public function __construct(public readonly int $userId, public readonly string $personName, public readonly ?string $as = null) {}

    protected function key(): string
    {
        return 'welcome';
    }

    /** The account and its next lesson, looked up once when the email is drawn (never before it's queued). */
    private bool $looked = false;

    private ?User $account = null;

    /** @var array{n: int, id: string, title: string}|null */
    private ?array $nextLesson = null;

    /** @return array{n: int, id: string, title: string}|null */
    private function lesson(): ?array
    {
        $this->look();

        return $this->nextLesson;
    }

    private function user(): ?User
    {
        $this->look();

        return $this->account;
    }

    private function look(): void
    {
        if (! $this->looked) {
            $this->looked = true;
            $this->account = User::query()->with('learning')->find($this->userId);
            $this->nextLesson = NextLesson::for($this->account);
        }
    }

    /** Which words: first (lesson 1 next), lesson (a later one, or none known), song (the first song) or tune (its part 1 kept). */
    private function variant(): string
    {
        if ($this->as !== null) {
            return $this->as;
        }

        if (app(Flags::class)->on('part_emails')) {
            $lessons = (array) ($this->user()?->learning?->progress['lessons'] ?? []);

            // Day 1 of the first song is inside lesson 1 (docs/first-song-plan.md): its stars are the kept part.
            return (int) ($lessons['1-comfortable']['stars'] ?? 0) > 0 ? 'tune' : 'song';
        }

        return ($this->lesson()['n'] ?? null) === 1 ? 'first' : 'lesson';
    }

    private function songOn(): bool
    {
        return in_array($this->variant(), ['song', 'tune'], true);
    }

    /** @return array<string, string|int> */
    private function placeholders(): array
    {
        $lesson = $this->lesson();

        return $lesson === null ? [] : ['n' => $lesson['n'], 'title' => $lesson['title']];
    }

    private function says(string $part): string
    {
        $key = 'account.mail.welcome.'.$this->variant().'.'.$part;
        $plain = $key.'_plain';

        return (string) ($this->lesson() === null && Lang::has($plain) ? __($plain) : __($key, $this->placeholders()));
    }

    protected function url(): string
    {
        if ($this->songOn()) {
            return Hosts::appLink('/?ref=welcome');
        }

        $lesson = $this->lesson();

        return Hosts::appLink(($lesson !== null ? '/learn/'.$lesson['id'] : '/learn').'?ref=welcome');
    }

    /** "Welcome, Ana" (or a level's name in the game skin); the button the step's own words, or Press start. */
    protected function word(string $part, string $skin): string
    {
        $game = $skin === EmailSkin::GAME;

        return match ($part) {
            'title' => $game ? $this->says('game_title') : ($this->personName !== '' ? (string) __('account.mail.welcome.title', ['name' => $this->personName]) : (string) __('account.mail.welcome.title_noname')),
            'button' => $game ? (string) __('account.mail.welcome.game.button') : $this->says('button'),
            default => parent::word($part, $skin),
        };
    }

    protected function greeting(): bool
    {
        return false;
    }

    public function envelope(): Envelope
    {
        return new Envelope(subject: $this->says('subject'));
    }

    protected function preheader(): string
    {
        return $this->says('preheader');
    }

    protected function lines(): array
    {
        $key = 'account.mail.welcome.'.$this->variant().'.body';
        $lines = $this->lesson() === null && Lang::has($key.'_plain') ? __($key.'_plain') : __($key, $this->placeholders());

        return array_values(array_map('strval', (array) $lines));
    }

    /**
     * What else is in Stackapella, under the button (Hillel, 2026-12-11): live, free features, each linked to its own page with
     * ?ref=welcome; the AI choir only for someone OK with AI (PlusWelcome::okWithAi, the Plus welcome's check).
     *
     * @return list<array{title: string, line: string, url: string}>
     */
    protected function steps(): array
    {
        $user = $this->user();
        $links = [
            'songs' => Hosts::public('/songs?ref=welcome'),
            // The site's vocal range test, not the app's singing test: free with no account, and it names the voice type
            // (the app's test scores pitch, and opens only after the first week).
            'range' => Hosts::public('/tools/vocal-range-test?ref=welcome'),
            'create' => Hosts::appLink('/create?ref=welcome'),
            'choir' => $user !== null && PlusWelcome::okWithAi($user) ? Hosts::appLink('/?ref=welcome') : null,
        ];
        $features = [];

        foreach ($links as $feature => $url) {
            if ($url !== null) {
                $features[] = ['title' => (string) __('account.mail.welcome.features.'.$feature.'.title'), 'line' => (string) __('account.mail.welcome.features.'.$feature.'.line'), 'url' => $url];
            }
        }

        return $features;
    }

    protected function stepsLabel(): string
    {
        return (string) __('account.mail.welcome.features.label');
    }

    /**
     * "Also free: courses ..., a daily workout ..., and singing tools ...": the words with %1$s to %3$s where the links go.
     *
     * @return array{text: string, links: list<array{label: string, url: string}>}
     */
    protected function also(): array
    {
        $key = 'account.mail.welcome.features.';

        return [
            'text' => (string) __($key.'also', ['courses' => '%1$s', 'workout' => '%2$s', 'tools' => '%3$s']),
            'links' => [
                ['label' => (string) __($key.'courses'), 'url' => Hosts::appLink('/learn?ref=welcome')],
                ['label' => (string) __($key.'workout'), 'url' => Hosts::appLink('/workout?ref=welcome')],
                ['label' => (string) __($key.'tools'), 'url' => Hosts::public('/tools?ref=welcome')],
            ],
        ];
    }

    /** No "Didn't sign up?": only Google and Apple sign-ups get it. */
    protected function note(): ?array
    {
        return null;
    }

    /** The eyebrow over the title: this version's ("Your first step"). */
    protected function eyebrow(): string
    {
        return $this->says('eyebrow');
    }

    /** The button's two short facts on one line under it ("About 2 minutes · No experience needed"). */
    protected function soon(): string
    {
        return implode(' · ', array_map('strval', (array) __('account.mail.welcome.'.$this->variant().'.meta')));
    }

    /** @return list<string> */
    protected function after(): array
    {
        return [(string) __('account.mail.welcome.after_reply'), (string) __('account.mail.welcome.after_once')];
    }

    /**
     * Tomorrow in their calendar, before the song's launch only: from it, the song's own lines say tomorrow.
     *
     * @return array{line: string, links: list<array{label: string, url: string}>}|null
     */
    protected function calendar(): ?array
    {
        $lesson = $this->lesson();

        return $lesson === null || $this->songOn() ? null : CalendarLinks::for($lesson['id'], $this->user());
    }
}
