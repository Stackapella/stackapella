<?php

declare(strict_types=1);

namespace App\Support\Mail;

use App\Models\User;
use App\Support\Accounts\Age;
use App\Support\Flags;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * News by email, only for whoever asks for it (Hillel, 2026-12-24). Unlike every other kind it's off until they say yes, so an
 * account that never answered counts as no. They're asked once, "Want to hear when there's something new?" with a yes and a no
 * alike, by a card on Home, and Settings has the switch. A yes keeps its moment, the version of
 * the words it was given to and where; a no, or the link in any such email, clears all three, and only that they answered stays,
 * so nothing asks again; closing the question is no answer, and nothing asks again either. Offered only to accounts we know are 18 or over, while the news_emails switch is on.
 */
final class NewsEmails
{
    public const FLAG = 'news_emails';

    /** Whether any account's yes is kept, for the privacy policy: looked up at most every ten minutes, and again after a new yes. */
    private const ANY = 'news_emails:any';

    /** Where they can answer. */
    public const CARD = 'card';

    public const SETTINGS = 'settings';

    public const PLACES = [self::CARD, self::SETTINGS];

    /**
     * What they said yes to, by its version: the question and its answer, or Settings' switch, and the line under both. A
     * wording once shown is never edited or removed here, as accounts name it; new words are a new version
     * (web/js/news-emails.js WORDING, and the app's newsEmails.*, which NewsEmailsTest compares with the last one).
     *
     * @var array<string, array<string, array{question: string, yes: string, no: string, title: string, hint: string}>>
     */
    public const WORDINGS = [
        '2026-12-24' => [
            'en' => ['question' => "Want to hear when there's something new?", 'yes' => 'Yes, email me', 'no' => 'No thanks', 'title' => "Email me when there's something new", 'hint' => 'News from Stackapella. Turn it off any time.'],
            'es' => ['question' => '¿Quieres saber cuándo hay algo nuevo?', 'yes' => 'Sí, por correo', 'no' => 'No, gracias', 'title' => 'Avísame por correo cuando haya algo nuevo', 'hint' => 'Novedades de Stackapella. Desactívalo cuando quieras.'],
        ],
    ];

    /** They said yes, and haven't taken it back. */
    public static function agreed(User $user): bool
    {
        return ($user->getAttributes()['news_emails_at'] ?? null) !== null;
    }

    /** They've answered, yes or no, or closed the question, so they aren't asked again. */
    public static function asked(User $user): bool
    {
        return (bool) ($user->getAttributes()['news_emails_asked'] ?? false);
    }

    /** May this account be asked: the switch is on for it, and it's known to be 18 or over. */
    public static function offered(User $user): bool
    {
        return self::adult($user) && app(Flags::class)->onFor(self::FLAG, $user);
    }

    /** May news go to this account now: its yes, its address confirmed, and still one that may be asked. */
    public static function mayGo(User $user): bool
    {
        return self::agreed($user) && $user->email_verified_at !== null && self::offered($user);
    }

    /**
     * account.show's `newsEmails`: null where it isn't offered; one who said yes can always see it and turn it off.
     *
     * @return array{on: bool, asked: bool}|null
     */
    public static function view(User $user): ?array
    {
        return self::agreed($user) || self::offered($user) ? ['on' => self::agreed($user), 'asked' => self::asked($user)] : null;
    }

    /**
     * What's kept of their answer, for Download my data: that they were asked, and of a yes when, where and to which words.
     *
     * @return array{on: bool, asked: bool, since: string|null, where: string|null, wording: string|null, said: list<string>}|null
     */
    public static function kept(User $user): ?array
    {
        if (! self::asked($user)) {
            return null;
        }

        $version = $user->news_emails_wording;
        $words = self::WORDINGS[(string) $version] ?? [];
        $words = $words[(string) $user->locale] ?? $words['en'] ?? null;

        return [
            'on' => self::agreed($user),
            'asked' => true,
            'since' => $user->news_emails_at?->utc()->toIso8601ZuluString(),
            'where' => $user->news_emails_place,
            'wording' => $version,
            'said' => $words === null ? [] : ($user->news_emails_place === self::SETTINGS ? [$words['title'], $words['hint']] : [$words['question'], $words['yes'], $words['hint']]),
        ];
    }

    /** Their yes, now, to this wording, given here. Said again it keeps the first. True when it's new. */
    public static function agree(User $user, string $wording, string $place): bool
    {
        if (self::agreed($user)) {
            return false;
        }

        $saved = $user->forceFill(['news_emails_at' => now(), 'news_emails_wording' => $wording, 'news_emails_place' => $place, 'news_emails_asked' => true])->save();
        DB::afterCommit(static fn (): bool => Cache::forget(self::ANY));

        return $saved;
    }

    /** No, or no more: a yes goes with everything kept of it. True when that's news to us. */
    public static function stop(User $user): bool
    {
        if (self::asked($user) && ! self::agreed($user)) {
            return false;
        }

        return $user->forceFill(['news_emails_at' => null, 'news_emails_wording' => null, 'news_emails_place' => null, 'news_emails_asked' => true])->save();
    }

    /** The question closed without an answer: it was asked, so it isn't again. Never a yes, and never the end of one. */
    public static function close(User $user): void
    {
        if (! self::asked($user)) {
            $user->forceFill(['news_emails_asked' => true])->save();
        }
    }

    /**
     * Whether the privacy policy tells of news by email: while it's offered to everyone, and for as long as any account's yes is
     * kept, whether or not it's still offered.
     */
    public static function inPolicy(): bool
    {
        return app(Flags::class)->on(self::FLAG)
            || Cache::remember(self::ANY, 600, static fn (): int => User::query()->whereNotNull('news_emails_at')->exists() ? 1 : 0) === 1;
    }

    /** How many people news could go to if there were any: a yes that stands, a confirmed address, not suspended. */
    public static function people(): int
    {
        return User::query()->whereNotNull('news_emails_at')->whereNotNull('email_verified_at')->whereNotNull('adult_confirmed_at')->whereNull('suspended_at')->count();
    }

    /** Known to be 18 or over: they've said so, and no birthday we hold says otherwise. */
    public static function adult(User $user): bool
    {
        return ($user->getAttributes()['adult_confirmed_at'] ?? null) !== null && ! Age::knownUnder($user, Age::ADULT);
    }
}
