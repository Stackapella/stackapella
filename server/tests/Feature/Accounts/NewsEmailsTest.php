<?php

declare(strict_types=1);

namespace Tests\Feature\Accounts;

use App\Jobs\BuildExport;
use App\Mail\News\NewsMail;
use App\Models\EmailSuppression;
use App\Models\User;
use App\Support\Flags;
use App\Support\Mail\MailKinds;
use App\Support\Mail\MailPreferences;
use App\Support\Mail\MailUnsubscribe;
use App\Support\Mail\NewsEmails;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Mail\Events\MessageSending;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Schema;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Component\Mime\Email;
use Tests\TestCase;

/**
 * News by email goes only to whoever asked for it (Hillel, 2026-12-24; App\Support\Mail\NewsEmails): off until they turn it on,
 * their yes kept with its moment and wording, and asked again as each email goes.
 */
final class NewsEmailsTest extends TestCase
{
    use RefreshDatabase;

    private const WORDING = '2026-12-24';

    protected function setUp(): void
    {
        parent::setUp();
        app(Flags::class)->set(NewsEmails::FLAG, 'on', null, 'test');
    }

    /** @param array<string, mixed> $with */
    private function singer(array $with = []): User
    {
        return User::factory()->create(['adult_confirmed_at' => now(), 'email' => 'ana@example.com', ...$with])->refresh();
    }

    /**
     * Whether an email of news goes: the event the mailer fires for each one, which anything may stop.
     *
     * @param  list<string>  $to
     */
    private function goes(array $to = ['ana@example.com'], ?string $cc = null, ?string $bcc = null): bool
    {
        $mail = new class extends NewsMail
        {
            protected function key(): string
            {
                return 'news';
            }

            protected function url(): string
            {
                return 'https://example.com';
            }
        };
        $email = (new Email)->to(...$to)->subject('News')->text('News');
        $cc === null ?: $email->cc($cc);
        $bcc === null ?: $email->bcc($bcc);

        return Event::until(new MessageSending($email, ['__laravel_mailable' => $mail::class])) !== false;
    }

    /** @return array<string, array{array<string, mixed>}> */
    public static function settings(): array
    {
        return [
            'untouched' => [[]],
            'every other email turned on' => [['emails' => ['signIn' => true, 'lessons' => true, 'choir' => true, 'ideas' => true, 'requests' => true, 'billing' => true, 'notices' => true]]],
            'every other email turned off' => [['emails' => ['signIn' => false, 'lessons' => false, 'choir' => false, 'ideas' => false, 'requests' => false, 'billing' => false, 'notices' => false]]],
            'only the older switches on' => [['choirEmail' => true, 'ideaEmails' => true]],
            'news turned off, never on' => [['newsEmails' => ['on' => false]]],
        ];
    }

    /** @param array<string, mixed> $change */
    #[DataProvider('settings')]
    public function test_someone_who_never_said_yes_gets_none_whatever_their_other_switches_say(array $change): void
    {
        $user = $this->singer();

        if ($change !== []) {
            $this->actingAs($user)->patchJson('/api/account', $change)->assertOk()->assertJsonPath('data.newsEmails', ['on' => false, 'asked' => isset($change['newsEmails'])]);
        }

        $this->assertFalse($this->goes());

        // Nor by everything turned on at once, in the one place that sets them.
        MailPreferences::set($user->refresh(), [MailKinds::ALL => true, MailKinds::NEWS => true]);
        $this->assertFalse(NewsEmails::agreed($user->refresh()));
        $this->assertFalse($this->goes());
    }

    public function test_an_address_with_no_account_never_gets_any(): void
    {
        $this->assertFalse($this->goes(['kim@example.org']));
    }

    public function test_a_yes_is_kept_with_its_moment_and_wording_and_a_no_clears_both(): void
    {
        $user = $this->singer();
        $this->actingAs($user);
        $this->getJson('/api/account')->assertOk()->assertJsonPath('data.newsEmails', ['on' => false, 'asked' => false]);

        config(['counts.enabled' => true]);
        $this->travelTo($yes = now()->startOfSecond());
        $answer = $this->patchJson('/api/account', ['newsEmails' => ['on' => true, 'wording' => self::WORDING, 'place' => 'card']])->assertOk()->assertJsonPath('data.newsEmails', ['on' => true, 'asked' => true]);
        $this->assertMatchesContract($answer, 'account.update', 200);
        $this->assertTrue($this->goes());
        $this->assertTrue($yes->equalTo($user->refresh()->news_emails_at));
        $this->assertSame(self::WORDING, $user->news_emails_wording);

        // Said again, the first moment stays, and it's counted once; the count says nothing of who.
        $this->travel(3)->days();
        $this->patchJson('/api/account', ['newsEmails' => ['on' => true, 'wording' => self::WORDING, 'place' => 'card']])->assertOk();
        $this->assertTrue($yes->equalTo($user->refresh()->news_emails_at));
        $this->assertSame('card', $user->news_emails_place);

        $this->patchJson('/api/account', ['newsEmails' => ['on' => false]])->assertOk()->assertJsonPath('data.newsEmails', ['on' => false, 'asked' => true]);
        $this->assertNull($user->refresh()->news_emails_at);
        $this->assertNull($user->news_emails_wording);
        $this->assertNull($user->news_emails_place);
        $this->assertTrue(NewsEmails::asked($user));
        $this->assertFalse($this->goes());
        // Again, and nothing new is counted: one yes and one no, by where, and never who.
        $this->patchJson('/api/account', ['newsEmails' => ['on' => false]])->assertOk();
        $this->assertSame(['news_no:settings' => 1, 'news_yes:card' => 1], DB::table('usage_counts')->where('kind', 'like', 'news\_%')->orderBy('kind')->pluck('count', 'kind')->map(static fn (mixed $n): int => (int) $n)->all());
    }

    public function test_a_yes_names_words_we_know(): void
    {
        $user = $this->singer();
        $this->actingAs($user);

        foreach ([['on' => true], ['on' => true, 'wording' => 'other', 'place' => 'card'], ['wording' => self::WORDING, 'place' => 'card'], ['on' => true, 'wording' => self::WORDING], ['on' => true, 'wording' => self::WORDING, 'place' => 'elsewhere'], ['on' => true, 'wording' => self::WORDING, 'place' => 'card', 'at' => '2020-01-01']] as $bad) {
            $this->patchJson('/api/account', ['newsEmails' => $bad])->assertUnprocessable();
        }

        $this->assertFalse(NewsEmails::agreed($user->refresh()));
    }

    public function test_it_is_offered_only_to_adults_and_only_while_its_switch_is_on(): void
    {
        $yes = ['newsEmails' => ['on' => true, 'wording' => self::WORDING, 'place' => 'card']];
        $unknown = $this->singer(['adult_confirmed_at' => null]);
        $this->actingAs($unknown)->getJson('/api/account')->assertOk()->assertJsonPath('data.newsEmails', null);
        $this->patchJson('/api/account', $yes)->assertForbidden()->assertJsonPath('code', 'adult_required');
        $this->assertFalse(NewsEmails::agreed($unknown->refresh()));

        $user = $this->singer(['email' => 'lee@example.com']);
        $this->actingAs($user)->patchJson('/api/account', $yes)->assertOk();
        $this->assertTrue($this->goes(['lee@example.com']));

        // Off again: nobody new is asked, nothing goes, and whoever said yes can still take it back.
        app(Flags::class)->set(NewsEmails::FLAG, 'off', null, 'test');
        $this->assertFalse($this->goes(['lee@example.com']));
        $this->getJson('/api/account')->assertOk()->assertJsonPath('data.newsEmails', ['on' => true, 'asked' => true]);
        $this->patchJson('/api/account', ['newsEmails' => ['on' => false]])->assertOk()->assertJsonPath('data.newsEmails', null);
        $this->patchJson('/api/account', $yes)->assertUnprocessable();
    }

    public function test_a_yes_covers_one_confirmed_address_and_nobody_beside_it(): void
    {
        $user = $this->singer();
        NewsEmails::agree($user, self::WORDING, NewsEmails::CARD);
        NewsEmails::agree($this->singer(['email' => 'lee@example.com']), self::WORDING, NewsEmails::SETTINGS);
        $this->assertTrue($this->goes());

        $this->assertFalse($this->goes(['ana@example.com', 'lee@example.com']));
        $this->assertFalse($this->goes(cc: 'lee@example.com'));
        $this->assertFalse($this->goes(bcc: 'kim@example.org'));

        $user->forceFill(['email_verified_at' => null])->save();
        $this->assertFalse($this->goes());

        EmailSuppression::record('lee@example.com', 'permanent_bounce');
        $this->assertFalse($this->goes(['lee@example.com']));
    }

    public function test_the_link_in_the_email_turns_it_off_and_so_does_turning_off_everything(): void
    {
        $user = $this->singer();
        NewsEmails::agree($user, self::WORDING, NewsEmails::CARD);
        $url = MailUnsubscribe::url('ana@example.com', MailKinds::NEWS);

        $this->assertGuest();
        $this->get($url)->assertOk()->assertSee(__('emails.off.kinds.news'))->assertSee(__('emails.off.button'));
        $this->assertTrue(NewsEmails::agreed($user->refresh()));
        $this->call('POST', $url, ['List-Unsubscribe' => 'One-Click'])->assertOk();
        $this->assertFalse(NewsEmails::agreed($user->refresh()));
        // Only news: the others stay as they were.
        $this->assertSame([], MailPreferences::off($user));

        NewsEmails::agree($user, self::WORDING, NewsEmails::CARD);
        $this->assertFalse(MailPreferences::allOff($user));
        $this->post(MailUnsubscribe::url('ana@example.com', 'lessons'), ['all' => '1'])->assertOk();
        $this->assertFalse(NewsEmails::agreed($user->refresh()));
        $this->assertTrue(MailPreferences::allOff($user));
    }

    public function test_download_my_data_says_when_and_to_what(): void
    {
        $user = $this->singer(['locale' => 'es']);
        $this->assertNull(NewsEmails::kept($user));

        NewsEmails::agree($user, self::WORDING, NewsEmails::CARD);
        $kept = NewsEmails::kept($user->refresh());
        $this->assertSame(self::WORDING, $kept['wording'] ?? null);
        $words = NewsEmails::WORDINGS[self::WORDING]['es'];
        $this->assertSame([$words['question'], $words['yes'], $words['hint']], $kept['said'] ?? null);
        $this->assertSame('card', $kept['where'] ?? null);
        $this->assertNotNull($kept['since'] ?? null);

        // A no keeps only that they answered.
        NewsEmails::stop($user);
        $kept = NewsEmails::kept($user->refresh());
        $this->assertSame([false, null, null, null, []], [$kept['on'] ?? null, $kept['since'] ?? null, $kept['where'] ?? null, $kept['wording'] ?? null, $kept['said'] ?? null]);
        $this->assertSame(['on', 'asked', 'since', 'where', 'wording', 'said'], array_keys((array) $kept));
        $this->assertStringContainsString("'newsEmails' => NewsEmails::kept(\$user)", (string) File::get((string) (new \ReflectionClass(BuildExport::class))->getFileName()));
    }

    public function test_a_yes_to_news_is_no_yes_to_anything_else(): void
    {
        $user = $this->singer();
        MailPreferences::set($user, [MailKinds::ALL => false]);
        NewsEmails::agree($user, self::WORDING, NewsEmails::CARD);

        $this->assertTrue(MailPreferences::allows('ana@example.com', MailKinds::NEWS));
        foreach ([MailKinds::OUTREACH, MailKinds::LIST, ...MailKinds::OFFABLE] as $kind) {
            $this->assertFalse(MailPreferences::allows('ana@example.com', $kind), $kind);
        }
    }

    public function test_a_no_with_a_place_is_an_answer_and_it_is_counted_there(): void
    {
        config(['counts.enabled' => true]);
        $user = $this->singer();
        $this->actingAs($user)->patchJson('/api/account', ['newsEmails' => ['on' => false, 'place' => 'card']])->assertOk()->assertJsonPath('data.newsEmails', ['on' => false, 'asked' => true]);
        $this->assertSame(1, (int) DB::table('usage_counts')->where('kind', 'news_no:card')->sum('count'));
        $this->assertFalse($this->goes());
    }

    /** The privacy policy: "we ask once", "we send none unless you say yes", and after a no only that they answered is kept. */
    public function test_closing_the_question_is_no_answer_and_it_is_not_asked_again(): void
    {
        config(['counts.enabled' => true]);
        $user = $this->singer();
        $this->actingAs($user);
        $this->patchJson('/api/account', ['newsEmails' => ['on' => false, 'closed' => true]])->assertOk()->assertJsonPath('data.newsEmails', ['on' => false, 'asked' => true]);
        $this->assertFalse($this->goes());
        $this->assertSame(0, (int) DB::table('usage_counts')->where('kind', 'like', 'news\_%')->sum('count'));

        // Closed in another tab after a yes, the yes stands; and a yes can't be given by closing.
        NewsEmails::agree($user->refresh(), self::WORDING, NewsEmails::SETTINGS);
        $this->patchJson('/api/account', ['newsEmails' => ['on' => false, 'closed' => true]])->assertOk()->assertJsonPath('data.newsEmails.on', true);
        $this->patchJson('/api/account', ['newsEmails' => ['on' => true, 'closed' => true, 'wording' => self::WORDING, 'place' => 'card']])->assertUnprocessable();
    }

    /** The privacy policy's words, exactly as Hillel approved them (2026-12-24), on the page while the question is asked, and as long as anyone's yes is kept. */
    public function test_the_privacy_policy_says_so_together_with_the_question(): void
    {
        $page = fn (): string => html_entity_decode((string) preg_replace(['/<[^>]+>/', '/\s+/'], ['', ' '], (string) $this->get('/legal/privacy')->assertOk()->getContent()), ENT_QUOTES);
        $with = [
            'We only email you about your account or something you did, and our news only if you say yes to it.',
            'Emails we send About your account or something you did: confirming your address, a one-time sign-in link, resetting your password,',
            "News, only if you say yes. If you're 18 or over, we ask once whether you want an email when there's something new. We send none unless you say yes. We keep when and where you said yes, and the words you saw. Say no any time in Settings or with the link in each email, and we delete those and keep only that you answered, so we don't ask again.",
        ];
        $without = [
            'We only email you about your account or something you did. No newsletters, no bulk email.',
            'Emails we send Only about your account or something you did: confirming your address, a one-time sign-in link, resetting your password,',
        ];

        $says = function (string $when, array $said, array $unsaid) use ($page): void {
            $text = $page();
            foreach ($said as $words) {
                $this->assertStringContainsString($words, $text, $when);
            }
            foreach ($unsaid as $words) {
                $this->assertStringNotContainsString($words, $text, $when);
            }
            $this->assertStringNotContainsString('news_emails', $text);
            $this->assertStringNotContainsString('otherwise -->', $text);
        };

        $flags = app(Flags::class);
        $says('asked', $with, $without);
        $flags->set(NewsEmails::FLAG, 'off', null, 'test');
        $says('not asked, and nobody has said yes', $without, $with);

        // Looked up already, a view of the page asks the accounts nothing.
        $asked = [];
        DB::listen(function (QueryExecuted $query) use (&$asked): void {
            if (str_contains($query->sql, 'news_emails_at')) {
                $asked[] = $query->sql;
            }
        });
        $says('again', $without, $with);
        $this->assertSame([], $asked);

        // Someone says yes while it's on, and it's turned off within the ten minutes: the words stay while that yes does.
        $flags->set(NewsEmails::FLAG, 'on', null, 'test');
        $user = $this->singer();
        $this->actingAs($user)->patchJson('/api/account', ['newsEmails' => ['on' => true, 'wording' => self::WORDING, 'place' => 'card']])->assertOk();
        $flags->set(NewsEmails::FLAG, 'off', null, 'test');
        $says('turned off, a yes kept', $with, $without);
        $this->travel(11)->minutes();
        $says('later, a yes kept', $with, $without);

        // The last yes taken back: nothing is kept, and the words go once it's looked up again.
        NewsEmails::stop($user->refresh());
        $this->travel(11)->minutes();
        $says('no yes left', $without, $with);
    }

    /** Added to a table with people in it, by the deploy, while the code before it still runs: nobody is opted in, and run again it changes nothing. */
    public function test_its_columns_join_the_people_there_and_opt_nobody_in(): void
    {
        $columns = ['news_emails_at', 'news_emails_wording', 'news_emails_place', 'news_emails_asked'];
        $migration = require database_path('migrations/2026_12_24_200000_add_news_emails_to_users.php');
        $made = [];

        try {
            $migration->down();
            $this->assertFalse(Schema::hasColumn('users', 'news_emails_at'));
            // Changing a table ends the test's transaction, so whoever is made here is deleted below.
            foreach (['before-1@example.com', 'before-2@example.com'] as $email) {
                $made[] = $this->singer(['email' => $email])->id;
            }
            $before = DB::table('users')->whereIn('id', $made)->orderBy('id')->get()->map(static fn (object $row): array => (array) $row)->all();

            $migration->up();
            $after = DB::table('users')->whereIn('id', $made)->orderBy('id')->get()->map(static fn (object $row): array => (array) $row)->all();
            foreach ($after as $i => $row) {
                $this->assertSame([null, null, null, 0], [$row['news_emails_at'], $row['news_emails_wording'], $row['news_emails_place'], (int) $row['news_emails_asked']]);
                $this->assertEquals($before[$i], array_diff_key($row, array_flip($columns)), 'the rest of the row is as it was');
            }

            // The code before this one, still running, makes an account and saves one, knowing nothing of the columns.
            $old = ['email' => 'old-code@example.com', 'google_id' => null, 'apple_id' => null, 'handle' => null, 'store_account_token' => null, ...array_diff_key($before[0], array_flip(['id', 'email', 'google_id', 'apple_id', 'handle', 'store_account_token']))];
            $made[] = DB::table('users')->insertGetId($old);
            $user = User::query()->findOrFail(end($made));
            $this->assertFalse(NewsEmails::agreed($user));
            $this->assertSame(['on' => false, 'asked' => false], NewsEmails::view($user));

            // Run again over a yes, it stands.
            NewsEmails::agree($user, self::WORDING, NewsEmails::CARD);
            $migration->up();
            $this->assertTrue(NewsEmails::agreed($user->refresh()));
            $this->assertSame(1, User::query()->whereNotNull('news_emails_at')->count());
        } finally {
            $migration->up();
            DB::table('users')->whereIn('id', $made)->delete();
            DB::table('flags')->where('name', NewsEmails::FLAG)->delete();
            DB::table('audit_logs')->where('action', 'flag.'.NewsEmails::FLAG)->delete();
        }
    }

    public function test_admin_sees_how_many_said_yes_and_never_who(): void
    {
        NewsEmails::agree($this->singer(), self::WORDING, NewsEmails::CARD);
        NewsEmails::agree($this->singer(['email' => 'lee@example.com', 'email_verified_at' => null]), self::WORDING, NewsEmails::SETTINGS);
        $this->singer(['email' => 'kim@example.com']);
        $this->assertSame(1, NewsEmails::people());
    }

    public function test_the_words_kept_are_the_words_the_app_shows(): void
    {
        $wording = array_key_last(NewsEmails::WORDINGS);
        $this->assertStringContainsString("export const WORDING = '{$wording}';", (string) File::get(base_path('../web/js/news-emails.js')));

        foreach (NewsEmails::WORDINGS[$wording] as $locale => $said) {
            /** @var array{newsEmails: array<string, string>} $words */
            $words = json_decode((string) File::get(base_path("../web/locales/{$locale}.json")), true, flags: JSON_THROW_ON_ERROR);
            $this->assertSame($said, array_intersect_key($words['newsEmails'], $said), "{$locale}: new words need a new version in NewsEmails::WORDINGS");
        }
    }
}
