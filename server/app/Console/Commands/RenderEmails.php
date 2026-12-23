<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Actions\Outreach\Concerts;
use App\Mail\Account\AccountMail;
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
use App\Mail\Outreach\OutreachEmail;
use App\Mail\Support\SupportAnswer;
use App\Models\Notice;
use App\Models\SupportReply;
use App\Models\User;
use App\Notifications\Admin\AdminSignedIn;
use App\Notifications\Admin\OpsAlert;
use App\Notifications\Admin\SecondFactorAdded;
use App\Notifications\Admin\SecondFactorLocked;
use App\Notifications\Admin\SecondFactorReset;
use App\Support\Http\Hosts;
use App\Support\Mail\EmailSkin;
use Illuminate\Console\Command;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Transport\ArrayTransport;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Notification as Notifications;
use Symfony\Component\Mime\Email;

/**
 * Every email the app sends, rendered through the real templates with made-up people, for a
 * look before a change ships: an .html and a .txt per email and an index.md with each one's
 * subject, sender and headers. An account email is rendered in both skins (EmailSkin): serious as
 * <name>.html and game as <name>.game.html. Nothing is sent: everything goes through the array
 * mailer, and the command refuses to run otherwise. `server/tool/email_shots.py <dir>` then photographs each
 * one on a desktop and a phone, light and dark.
 */
final class RenderEmails extends Command
{
    /** The skin the account emails wear in this pass. */
    private string $skin = EmailSkin::SERIOUS;

    protected $signature = 'app:emails:render {dir : Where to write them (made if missing)} {--accent= : An accent the account emails wear (coral, violet, ... or #rrggbb), else each skin\'s own}';

    protected $description = 'Render every email to files, with made-up people, sending nothing';

    public function handle(): int
    {
        config(['mail.default' => 'array', 'queue.default' => 'sync']);
        $dir = rtrim((string) $this->argument('dir'), '/');

        if (! is_dir($dir) && ! mkdir($dir, 0755, true) && ! is_dir($dir)) {
            $this->error("Can't make {$dir}.");

            return self::FAILURE;
        }

        $index = ["# Every email Stackapella sends\n", 'Rendered by `php artisan app:emails:render` through the real templates with made-up people (nothing was sent: the array mailer only). `python3 tool/email_shots.py` adds a desktop (680 px) and a phone (390 px) picture of each, light and dark.'."\n"];
        $n = 0;

        foreach ($this->emails() as [$name, $heading, $who, $make]) {
            $this->skin = EmailSkin::SERIOUS;
            $email = $this->capture($make);
            $this->skin = EmailSkin::GAME;
            $game = $this->capture($make);
            $file = sprintf('%02d-%s', $n++, $name);
            file_put_contents("{$dir}/{$file}.html", (string) $email->getHtmlBody());
            file_put_contents("{$dir}/{$file}.txt", (string) $email->getTextBody());
            // Only an account email has a game skin (always dark: its "light" pictures are how a
            // mail app in light mode shows it); the others render the same either way.
            $skinned = $game->getHtmlBody() !== $email->getHtmlBody();

            if ($skinned) {
                file_put_contents("{$dir}/{$file}.game.html", (string) $game->getHtmlBody());
            }

            $index[] = sprintf('## %02d. %s', $n - 1, $heading)."\n";
            $index[] = '- **Subject:** '.$email->getSubject();
            $index[] = '- **To:** '.$who;
            $index[] = '- **From:** '.implode(', ', array_map(static fn ($a): string => $a->toString(), $email->getFrom()));

            foreach (['Reply-To', 'List-Unsubscribe', 'List-Unsubscribe-Post'] as $header) {
                if (($value = $email->getHeaders()->get($header)) !== null) {
                    $index[] = '- **'.$header.':** `'.$value->getBodyAsString().'`';
                }
            }

            $index[] = "- **Files:** [{$file}.html]({$file}.html), [{$file}.txt]({$file}.txt)".($skinned ? '' : "\n");

            if ($skinned) {
                $index[] = '- **Game skin:** '.$game->getSubject();
                $index[] = "- **Files:** [{$file}.game.html]({$file}.game.html)\n";
            }

            $index[] = "```text\n".trim((string) $email->getTextBody())."\n```\n";
        }

        file_put_contents("{$dir}/index.md", implode("\n", $index));
        $this->info("Rendered {$n} emails to {$dir}.");

        return self::SUCCESS;
    }

    /**
     * Send one through the array mailer, and take it back off.
     *
     * @param  callable(): void  $make
     */
    private function capture(callable $make): Email
    {
        $transport = Mail::mailer('array')->getSymfonyTransport();

        if (! $transport instanceof ArrayTransport) {
            throw new \LogicException('Refusing to render: the mailer isn\'t the array mailer.');
        }

        $transport->flush();
        $make();
        $sent = $transport->messages()->last();
        $email = $sent?->getOriginalMessage();

        return $email instanceof Email ? $email : throw new \LogicException('Nothing was rendered.');
    }

    private function mail(Mailable $mail, string $to = 'ana@example.com'): void
    {
        if ($mail instanceof AccountMail) {
            $accent = $this->option('accent');
            $mail->skinned($this->skin, is_string($accent) && $accent !== '' ? (str_starts_with($accent, '#') ? ['accent' => 'custom', 'customAccent' => $accent] : ['accent' => $accent]) : null);
        }

        Mail::mailer('array')->to($to)->sendNow($mail);
    }

    private function notify(Notification $notification): void
    {
        Notifications::sendNow(new User(['name' => 'Hillel', 'email' => 'admin@example.com']), $notification);
    }

    /**
     * Each email: its file name, the index's heading, who gets it, and how it's made.
     *
     * @return list<array{0: string, 1: string, 2: string, 3: callable(): void}>
     */
    private function emails(): array
    {
        $admin = new User(['name' => 'Hillel', 'email' => 'admin@example.com']);
        $browser = 'Safari on an iPhone';
        $reply = (new SupportReply(['body' => "Thanks for writing. When the app can't hear you, it's usually the browser's permission.\n\nIn the app, open the mic picker on the recording screen and choose your mic."]))->setRelation('admin', $admin);
        $t = static fn (string $key): string => (string) __('ops.digest.table.'.$key);
        $tables = [
            ['title' => $t('yesterday'), 'head' => [$t('measure'), $t('day'), $t('week'), $t('change')], 'numbers' => [1, 2, 3], 'rows' => [
                [$t('measures.signups'), '14', '11', '▲ +3 (+27%)'], [$t('measures.plus'), '2', '0', '▲ +2 ('.$t('new').')'], [$t('measures.checkouts'), '5', '3', '▲ +2 (+67%)'],
                [$t('measures.shared'), '9', '12', '▼ -3 (-25%)'], [$t('measures.arrivals'), '186', '201', '▼ -15 (-7%)'], [$t('measures.first_note'), '61', '58', '▲ +3 (+5%)'],
                [$t('measures.lesson1'), '23', '23', '0'], [$t('measures.day2'), '17', '15', '▲ +2 (+13%)'],
            ], 'tones' => ['good', 'good', 'good', 'bad', 'bad', 'good', 'flat', 'good'], 'toneColumn' => 3],
            ['title' => $t('back.title'), 'head' => [$t('measure'), $t('day'), $t('week'), $t('change')], 'numbers' => [1, 2, 3], 'rows' => [
                [$t('back.devices'), '47', '41', '▲ +6 (+15%)'], [(string) __('ops.digest.table.back.day', ['n' => 1]), '38 of 412 (9%)', '31 of 388 (8%)', '▲ +1 pt'],
                [(string) __('ops.digest.table.back.day', ['n' => 7]), '12 of 351', '14 of 340', '▼ -2 (-14%)'], [(string) __('ops.digest.table.back.day', ['n' => 14]), '6 of 290', '6 of 301', '0'],
            ], 'note' => (string) __('ops.digest.table.back.note', ['floor' => 30]), 'tones' => ['good', 'good', 'bad', 'flat'], 'toneColumn' => 3, 'wrap' => true],
            ['title' => $t('sources'), 'head' => [$t('source'), $t('arrived'), $t('signed_up'), $t('week_source')], 'numbers' => [1, 2, 3], 'rows' => [
                [$t('no_ref'), '97', '6', '110 / 5'], ['reddit-choir', '31', '4', '0 / 0'], [(string) __('ops.digest.tool_source', ['name' => 'tuner']), '24', '1', '19 / 0'],
                ['song-amazing-grace', '12', '2', '9 / 1'], ['o-st-marks-singers', '7', '1', '0 / 0'], [trans_choice('ops.digest.table.small_outreach', 3, ['count' => 3]), '5', '0', ''],
            ], 'note' => $t('week_note')],
        ];
        $digest = [
            __('ops.digest.waiting.support', ['count' => 1]),
            __('ops.digest.waiting.reports', ['count' => 2]),
            __('ops.digest.check', ['status' => 'WARN', 'label' => 'Turnstile', 'message' => 'No Turnstile keys: shield mode can\'t ask for a challenge when sign-ups or reports surge.']),
        ];

        return [
            ['mudeo-new', 'The mudeo email (sent once, by Hillel, in batches)', 'A mudeo singer on the list', fn () => $this->mail(new MudeoInvite('Ana', Hosts::public('/?ref=mudeo'), Hosts::public('/mudeo/unsubscribe/abc?signature=def')))],
            ['mudeo-no-name', 'The same, without a first name', 'A mudeo singer on the list', fn () => $this->mail(new MudeoInvite(null, Hosts::public('/?ref=mudeo'), Hosts::public('/mudeo/unsubscribe/abc?signature=def')))],
            // An outreach note (Hillel's own words, plain text) with the line every email ends with: made-up words here.
            ['outreach', 'An outreach note to an organization, sent by Hillel\'s press of Send', 'An organization on the outreach list', function (): void {
                config(['outreach.from' => config('outreach.from') ?: 'hello@example.com']);
                $this->mail(new OutreachEmail('A free harmony tool for your singers', "Hi,\n\nI made a free tool for practicing harmony parts.\n\nHillel", 'example'), 'choir@example.org');
            }],
            ['verify', 'After signing up with a password (and when asked again)', 'The person signing up', fn () => $this->mail((new VerifyEmailAddress('token', 'Ana'))->withCode())],
            ['verify-no-name', 'The same, when no name was given', 'The person signing up', fn () => $this->mail((new VerifyEmailAddress('token', ''))->withCode())],
            ['verify-app', 'The same from an app, or asked for again in another browser: no code, as there is nowhere to type it', 'The person signing up', fn () => $this->mail(new VerifyEmailAddress('token', 'Ana'))],
            ['sign-in-link', 'Signing in by email', 'Whoever asks to sign in by email', fn () => $this->mail(new SignInLinkMail('token'))],
            ['already-have-account', 'Someone signs up with an address that already has an account', 'The address', fn () => $this->mail(new AlreadyHaveAnAccount('token', 'ana@example.com'))],
            ['reset-password', 'Forgot password', 'Whoever asks', fn () => $this->mail(new ResetPassword('token', 'ana@example.com'))],
            ['email-changing', 'Changing their email: to the old address, with an undo', 'The old address', fn () => $this->mail(new EmailChanging('ana.new@example.com', 'token'))],
            ['confirm-new-email', 'Changing their email: to the new address', 'The new address', fn () => $this->mail(new ConfirmNewEmail('token'), 'ana.new@example.com')],
            ['new-sign-in', 'A sign-in on a new browser', 'The account', fn () => $this->mail(new NewSignIn($browser))],
            ['choir-ready', 'Their AI choir is ready and not heard yet (once a song)', 'The account', fn () => $this->mail(new ChoirReadyMail(1, 'Ana', 'Silent Night', 'silent-night'))],
            ['choir-failed', 'Their AI choir couldn\'t be made, given back (once a song)', 'The account', fn () => $this->mail(new ChoirReadyMail(1, 'Ana', 'Silent Night', 'silent-night', 'clip_unusable', true))],
            ['growth-viewer', 'A growth viewer is granted from a console (app:viewer:grant, with a --note)', 'The address granted', fn () => $this->mail(new GrowthViewerInvite('ana@example.com', 'You also have view access to our Google Search Console, for search data.'))],
            ['new-sign-in-app', 'A sign-in on a new app device', 'The account', fn () => $this->mail(new NewSignIn('the Stackapella app on an iPhone', true))],
            ['recovered-by-support', 'Support moved the account to a new address', 'The old address', fn () => $this->mail(new RecoveredBySupport('ana.new@example.com'))],
            ['export-ready', 'Download my data is ready', 'Whoever asked', fn () => $this->mail(new ExportReady(Hosts::appLink('/account/export'), '3 November'))],
            ['class-codes-ready', 'Admin approves a teacher (once)', 'The teacher', fn () => $this->mail(new ClassCodesReady('Ana Ruiz'))],
            ['plus-welcome', 'Welcome to Plus, on an account\'s first payment (the AI choir line only when they chose AI)', 'The account', fn () => $this->mail(new PlusWelcomeMail('Ana', ['tracks', 'mixes', 'private', 'stems', 'together_seats', 'choir', 'storage'], ['storage' => "50\u{a0}GB", 'minutes' => 60]))],
            ['trial-ending', 'Three days before a Plus trial ends', 'A Plus subscriber on a trial', fn () => $this->mail(new TrialEnding('1 November'))],
            ['choir-trial-started', 'A director\'s choir trial starts (once a director)', 'The director', fn () => $this->mail(new ChoirTrialMail('started', 'Ana', 'Thursday Singers', 'abc123', '12 January 2027'))],
            ['choir-invoice', 'An invoiced choir plan\'s invoice is issued (once an invoice)', 'The billing contact the director gave', fn () => $this->mail(new ChoirInvoiceMail('Thursday Singers', 'Ana Ruiz', 'choir_25', 25, '$149', '12 January 2027', 'https://invoice.stripe.com/i/acct_test/test_inv'))],
            ['class-invoice', 'An invoiced class licence\'s invoice is issued (once an invoice)', 'The billing contact the teacher gave', fn () => $this->mail(new ClassLicenseInvoiceMail('Ms Lee', 60, '$99', '12 January 2027', 'https://invoice.stripe.com/i/acct_test/test_inv', 'Hill School'))],
            ['choir-trial-ending', 'Three days before a director\'s choir trial ends, a group still on it (once)', 'The director', fn () => $this->mail(new ChoirTrialMail('ending', 'Ana', 'Thursday Singers', 'abc123', '12 January 2027', true, ['choir25' => '$149', 'choir60' => '$249']))],
            ['payment-failed', 'A Plus renewal payment failed', 'A Plus subscriber', fn () => $this->mail(new PaymentFailed)],
            ['notice-suspended', 'A suspended account\'s statement of reasons', 'A suspended person', fn () => $this->mail(new NoticeIssued(__('notices.kinds.account_suspended'), __('notices.rules.terms'), Hosts::appLink('/notice?token=abc'), 'Links to a spam site in every song title.'))],
            ['notice-decided', 'The answer to a review they asked for', 'Whoever asked for the review', fn () => $this->mail(new NoticeDecided(Notice::KEPT, 'The links were to a spam site.'))],
            ['idea-voices', 'New voices on their idea (at most daily per idea)', 'The idea\'s writer', fn () => $this->mail(new IdeaVoicesMail('Ana', 'Sunday morning', [['name' => 'Ben', 'part' => 'Alto']], false, Hosts::public('/ideas/abc'), Hosts::public('/unsubscribe/abc')))],
            ['idea-complete', 'Every part of their idea is sung', 'The idea\'s writer', fn () => $this->mail(new IdeaVoicesMail('Ana', 'Sunday morning', [['name' => 'Ben', 'part' => 'Alto'], ['name' => 'Chen', 'part' => 'Tenor']], true, Hosts::public('/ideas/abc'), Hosts::public('/unsubscribe/abc')))],
            ['support-answer', 'A reply to a support message', 'Whoever wrote to support', fn () => $this->mail(new SupportAnswer($reply, 'Ana'))],
            ['support-answer-no-account', 'The same, to someone without an account', 'Whoever wrote to support', fn () => $this->mail(new SupportAnswer($reply, null))],
            ['admin-signed-in', 'An admin signs in', 'The admins', fn () => $this->notify(new AdminSignedIn($admin, 'google', 'Mozilla/5.0 (Macintosh) Safari/605.1.15'))],
            ['second-factor-added', 'An admin adds a second factor', 'The admins', fn () => $this->notify(new SecondFactorAdded($admin, 'passkey', 'Mozilla/5.0 (Macintosh) Safari/605.1.15'))],
            ['second-factor-locked', 'Too many wrong second-factor codes', 'The admins', fn () => $this->notify(new SecondFactorLocked($admin))],
            ['second-factor-reset', 'A second factor was reset', 'The admins', fn () => $this->notify(new SecondFactorReset($admin))],
            ['ops-alert', 'Hourly, when something is over its line', 'The admins', fn () => $this->notify(new OpsAlert(__('ops.alerts.subject', ['count' => 1]), __('ops.alerts.title'), ['The queue has 340 jobs waiting (its line is 200).']))],
            ['ops-digest', 'Every morning', 'The admins', fn () => $this->notify(new OpsAlert(__('ops.digest.subject', ['date' => '27 Oct']), __('ops.digest.title'), $digest, $tables))],
            ['plus-sale', 'A Plus sale (an account\'s first payment, or a fresh subscription)', 'The admins', fn () => $this->notify(new OpsAlert(__('ops.sale.subject', ['name' => 'Ana Ruiz', 'plan' => __('ops.sale.plans.year')]), __('ops.sale.title'), [__('ops.sale.kept')], self::saleTables()))],
            ['ops-digest-quiet', 'Every morning, a quiet day', 'The admins', fn () => $this->notify(new OpsAlert(__('ops.digest.subject', ['date' => '27 Oct']), __('ops.digest.title'), [__('ops.digest.all_clear')], [[...$tables[0], 'rows' => array_map(static fn (array $row): array => [$row[0], '0', '0', '0'], $tables[0]['rows']), 'tones' => array_fill(0, count($tables[0]['rows']), 'flat')], [...$tables[2], 'rows' => [[$t('no_arrivals'), '', '', '']]]]))],
            ['ops-readiness', 'When a launch readiness check changes', 'The admins', fn () => $this->notify(new OpsAlert(__('ops.readiness.subject_both', ['better' => 1, 'worse' => 1]), __('ops.readiness.title'), [], changes: [
                ['label' => 'Backups', 'from' => 'pass', 'to' => 'fail', 'better' => false, 'message' => 'The last backup is 30 hours old.', 'fix' => 'Check the backup job in the scheduler.'],
                ['label' => 'Choir plan prices', 'from' => 'warn', 'to' => 'pass', 'better' => true, 'message' => 'Choir 25, Choir 60 and the founding season match config.', 'fix' => ''],
            ]))],
            ['next-part-tune', 'Whoever tapped "Email me when my next part is ready", about a day after their first part (three at most, ever)', 'Whoever tapped for it', fn () => $this->mail(new NextPartReady(0, 1, 'Ana', 1, 'tune'))],
            ['next-part-low', 'The same, after their second part', 'Whoever tapped for it', fn () => $this->mail(new NextPartReady(0, 2, 'Ana', 2, 'low'))],
            ['next-part-high', 'The same, after their third, with one part left', 'Whoever tapped for it', fn () => $this->mail(new NextPartReady(0, 3, 'Ana', 3, 'high', null, true))],
            ['next-part-song', 'The same for a library song', 'Whoever tapped for it', fn () => $this->mail(new NextPartReady(0, 1, 'Ana', 1, 'Alto', 'Silent Night'))],
            ['song-ready', 'A song they asked for is ready, when Hillel ticks it (once a request)', 'Whoever asked for the song', fn () => $this->mail(new SongReady(0, 'Ana Ruiz', 'The Twelve Days of Christmas', 'twelve-days-of-christmas'))],
            ['welcome-next-lesson', 'A Google or Apple sign-up, five minutes on, once, before the first song\'s launch: lesson 1', 'The new account', fn () => $this->mail(new WelcomeNextLesson(0, 'Ana', 'first'))],
            ['welcome-song', 'The same from the first song\'s launch (part_emails on), its first part not sung', 'The new account', fn () => $this->mail(new WelcomeNextLesson(0, 'Ana', 'song'))],
            ['welcome-tune', 'The same from the launch, signed up at "Keep your part" (lesson 1 sung)', 'The new account', fn () => $this->mail(new WelcomeNextLesson(0, 'Ana', 'tune'))],
            ['plus-welcome-mix', 'Welcome to Plus, bought at a mix\'s download, no AI', 'The account', fn () => $this->mail(new PlusWelcomeMail('', ['tracks', 'mixes', 'private', 'stems', 'together_seats', 'storage'], ['storage' => "50\u{a0}GB", 'minutes' => 60], 'mixes'))],
            // The concert email (the repertoire angle), from its real words: a made-up choir singing library pieces this spring.
            ['outreach-repertoire', 'A concert email: an organization singing a piece of ours, 6 to 3 weeks before its concert (automatic once Hillel approves the words)', 'An organization on the outreach list', function (): void {
                config(['outreach.from' => config('outreach.from') ?: 'hello@example.com']);
                [$subject, $body] = Concerts::words('Example Chorale', ['Ave verum corpus'], [Hosts::public('/songs/ave-verum-corpus')], 'spring');
                $this->mail(new OutreachEmail($subject, $body, 'example'), 'music@chorale.example.org');
            }],
            ['outreach-repertoire-two', 'The same, singing two pieces of ours', 'An organization on the outreach list', function (): void {
                config(['outreach.from' => config('outreach.from') ?: 'hello@example.com']);
                [$subject, $body] = Concerts::words('Example Chorale', ['Ave verum corpus', 'The Call'], [Hosts::public('/songs/ave-verum-corpus'), Hosts::public('/songs/the-call')], 'spring');
                $this->mail(new OutreachEmail($subject, $body, 'example'), 'music@chorale.example.org');
            }],
        ];
    }

    /**
     * The sale email's sample tables, fake.
     *
     * @return list<array{title: string, head: list<string>, rows: list<list<string>>, numbers: list<int>}>
     */
    private static function saleTables(): array
    {
        $tables = [];

        foreach ([
            'who' => [['name', 'Ana Ruiz'], ['email', 'ana@example.com'], ['country', 'IE'], ['locale', 'en'], ['age', '12 days (since Nov 18, 2026)'], ['method', 'Google']],
            'sale' => [['plan', 'Plus yearly'], ['paid', '$39.99'], ['trial', 'Yes'], ['stripe', 'https://dashboard.stripe.com/customers/cus_example']],
            'from' => [['moment', 'track'], ['ref', 'reddit-choir'], ['heard', 'My choir director']],
            'use' => [['songs', '4'], ['takes', '37'], ['lessons', '11'], ['courses', '2'], ['choirs', '1 made, 0 joined'], ['groups', '0 led, 1 as a singer'], ['tracks', 'silent-night'], ['mixes', '1'], ['practice', '42 min last week, 310 in all'], ['last', 'Nov 29, 2026 (take)']],
        ] as $title => $rows) {
            $cells = [];

            foreach ($rows as [$key, $value]) {
                $cells[] = [(string) __('ops.sale.rows.'.$key), $value];
            }

            $tables[] = ['title' => (string) __('ops.sale.'.$title), 'head' => [(string) __('ops.sale.field'), (string) __('ops.sale.value')], 'rows' => $cells, 'numbers' => []];
        }

        return $tables;
    }
}
