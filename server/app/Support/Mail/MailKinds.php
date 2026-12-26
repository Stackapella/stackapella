<?php

declare(strict_types=1);

namespace App\Support\Mail;

use App\Mail\Account\AlreadyHaveAnAccount;
use App\Mail\Account\ChoirInvoiceMail;
use App\Mail\Account\ChoirReadyMail;
use App\Mail\Account\ChoirTrialMail;
use App\Mail\Account\ClassCodesReady;
use App\Mail\Account\ClassLicenseInvoiceMail;
use App\Mail\Account\ConfirmNewEmail;
use App\Mail\Account\EmailChanging;
use App\Mail\Account\ExportReady;
use App\Mail\Account\GrowthViewerInvite;
use App\Mail\Account\NewSignIn;
use App\Mail\Account\NextPartReady;
use App\Mail\Account\NoticeDecided;
use App\Mail\Account\NoticeIssued;
use App\Mail\Account\PaymentFailed;
use App\Mail\Account\PlusWelcomeMail;
use App\Mail\Account\RecoveredBySupport;
use App\Mail\Account\ResetPassword;
use App\Mail\Account\SignInLinkMail;
use App\Mail\Account\SongReady;
use App\Mail\Account\TrialEnding;
use App\Mail\Account\VerifyEmailAddress;
use App\Mail\Account\WelcomeNextLesson;
use App\Mail\Ideas\IdeaVoicesMail;
use App\Mail\Mudeo\MudeoInvite;
use App\Mail\News\NewsMail;
use App\Mail\Outreach\OutreachEmail;
use App\Mail\Support\SupportAnswer;

/**
 * What kind of email each one is, so one check (App\Listeners\MailOptOut) decides every send (Hillel, 2026-12-06: "Make
 * sure we don't email them any more and also check all emails have 'unsubscribe' links in the footers").
 *
 * - asked: what the person asked for just then (a sign-in link, a reset, a receipt, an answer). It always goes; its
 *   footer's link turns off everything they didn't ask for.
 * - one of OFFABLE: sent without being asked. Each is a switch in Settings and the footer's link turns that one off.
 * - news: only to whoever asked for it (NewsEmails): off until they turn it on, unlike every kind in OFFABLE. Any mailable
 *   that extends NewsMail is one, named here or not.
 * - list, outreach: to addresses that may have no account (the mudeo list, a note to an organisation), stopped by the
 *   address's own unsubscribe.
 * - admin: to us (readiness, alerts, the second factor), never stopped.
 *
 * A new mailable must be named here: a test fails until it is.
 */
final class MailKinds
{
    public const ASKED = 'asked';

    public const LIST = 'list';

    public const OUTREACH = 'outreach';

    public const ADMIN = 'admin';

    public const NEWS = 'news';

    /** The one-click link's choice for "everything I didn't ask for". */
    public const ALL = 'all';

    /** What a person can turn off, each a switch in Settings, in the order Settings shows them. */
    public const OFFABLE = ['sign_in', 'lessons', 'choir', 'ideas', 'requests', 'billing', 'notices'];

    /** @var array<class-string, string> */
    public const KINDS = [
        SignInLinkMail::class => self::ASKED,
        ResetPassword::class => self::ASKED,
        VerifyEmailAddress::class => self::ASKED,
        ConfirmNewEmail::class => self::ASKED,
        ExportReady::class => self::ASKED,
        PlusWelcomeMail::class => self::ASKED,
        ChoirInvoiceMail::class => self::ASKED,
        ClassLicenseInvoiceMail::class => self::ASKED,
        ClassCodesReady::class => self::ASKED,
        RecoveredBySupport::class => self::ASKED,
        SupportAnswer::class => self::ASKED,
        // Sign-ins and changes to the account the person didn't make here: a new browser, the address changing, a
        // sign-up with their address.
        NewSignIn::class => 'sign_in',
        EmailChanging::class => 'sign_in',
        AlreadyHaveAnAccount::class => 'sign_in',
        WelcomeNextLesson::class => 'lessons',
        NextPartReady::class => 'lessons',
        ChoirReadyMail::class => 'choir',
        IdeaVoicesMail::class => 'ideas',
        SongReady::class => 'requests',
        TrialEnding::class => 'billing',
        PaymentFailed::class => 'billing',
        ChoirTrialMail::class => 'billing',
        NoticeIssued::class => 'notices',
        NoticeDecided::class => 'notices',
        GrowthViewerInvite::class => 'notices',
        MudeoInvite::class => self::LIST,
        OutreachEmail::class => self::OUTREACH,
    ];

    /** The kind of a mailable class; an unnamed one counts as unasked (stopped by "everything"), never as asked. */
    public static function of(string $class): string
    {
        return is_subclass_of($class, NewsMail::class) ? self::NEWS : (self::KINDS[$class] ?? 'notices');
    }

    public static function known(string $class): bool
    {
        return isset(self::KINDS[$class]) || is_subclass_of($class, NewsMail::class);
    }

    /** Whether a link in the email turns this kind off by itself: every switch in Settings, news too. */
    public static function offable(string $kind): bool
    {
        return $kind === self::NEWS || in_array($kind, self::OFFABLE, true);
    }
}
