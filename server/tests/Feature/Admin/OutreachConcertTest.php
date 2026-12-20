<?php

declare(strict_types=1);

namespace Tests\Feature\Admin;

use App\Actions\Outreach\Concerts;
use App\Enums\TemplateAccess;
use App\Models\OutreachMessage;
use App\Models\OutreachTarget;
use App\Models\Template;
use App\Models\TemplateVersion;
use App\Models\User;
use App\Support\Flags;
use App\Support\Http\Hosts;
use App\Support\Pages\SongParts;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Once;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * Repertoire matching (docs/targeted-marketing-plan.md, item 2): an organization carries its upcoming concert and the
 * library songs it sings; the matcher offers a song only when the program says it twice over (its title and its
 * composer, or another of its names), with a reason a person can check; the repertoire draft names them with their
 * part pages; it goes out automatically only once Hillel has said yes to its words, inside the 5 a day and 6 to 3
 * weeks before the concert. Every organization, concert and address here is made up.
 */
final class OutreachConcertTest extends TestCase
{
    use RefreshDatabase;

    private const RVW = [['name' => 'Ralph Vaughan Williams', 'role' => 'music', 'died' => 1958], ['name' => 'George Herbert', 'role' => 'words', 'died' => 1633]];

    protected function setUp(): void
    {
        parent::setUp();
        config(['admin.report_timezone' => 'Europe/London']);
        $this->travelTo(Carbon::parse('2027-02-16 10:00:00', 'Europe/London')); // a Tuesday
        config(['outreach.from' => 'hillel@hello.example.com', 'outreach.token' => 'token', 'outreach.account_id' => 'account', 'outreach.daily_cap' => 5]);
        Mail::fake();
        $this->actingAsAdmin();
    }

    /**
     * @param  array<string, mixed>  $extra
     */
    private function song(string $slug, string $title, bool $verified = true, array $extra = []): Template
    {
        $template = Template::factory()->create(['slug' => $slug, 'title' => $title, 'access' => TemplateAccess::Free]);
        $data = [...(array) TemplateVersion::factory()->make()->data, 'title' => $title, 'licence' => ['words' => 'Public domain', 'tune' => 'Public domain'], ...($verified ? ['verified' => ['date' => '2026-12-09', 'source' => 'Novello vocal score (1902)']] : []), ...$extra];
        $version = TemplateVersion::factory()->create(['template_id' => $template->id, 'reviewed' => true, 'data' => $data, 'sha256' => hash('sha256', (string) json_encode($data))]);
        $template->forceFill(['current_version_id' => $version->id])->save();

        return $template->refresh();
    }

    /**
     * @param  array<string, mixed>  $concert
     */
    private function add(array $concert): TestResponse
    {
        return $this->postJson('/api/admin/outreach', ['name' => 'St Cecilia Chorale', 'group' => 'church', 'country' => 'gb', 'contact' => 'music@stcecilia.example.com',
            'source' => 'https://stcecilia.example.com/contact', 'angle' => 'repertoire', 'concert' => $concert]);
    }

    public function test_the_draft_names_the_concert_and_links_each_part_page_and_waits_for_hillels_yes(): void
    {
        $song = $this->song('the-call', 'The Call', extra: ['makers' => self::RVW]);
        $this->assertTrue(SongParts::hasPages($song));
        $parts = SongParts::parts($song);

        // A song named by hand must be one that can be offered.
        $this->add(['title' => 'Easter Evensong', 'date' => '2027-03-28', 'url' => 'https://stcecilia.example.com/music', 'pieces' => [['title' => 'Something', 'song' => 'not-ours', 'source' => 'https://stcecilia.example.com/music']]])
            ->assertUnprocessable()->assertJsonValidationErrors('concert.pieces.0.song');
        // The program's title and composer find the song, with why; one that's none of ours stays unmatched, and says so.
        $made = $this->add(['title' => 'Easter Evensong', 'date' => '2027-03-28', 'url' => 'https://stcecilia.example.com/music', 'pieces' => [
            ['title' => 'The Call', 'composer' => 'R. Vaughan Williams', 'source' => 'https://stcecilia.example.com/music#programme'],
            ['title' => 'Five Mystical Songs', 'composer' => 'Vaughan Williams', 'source' => 'https://stcecilia.example.com/music#programme'],
        ]])->assertCreated();
        $this->assertMatchesContract($made, 'admin.outreach.create', 201);
        $made->assertJsonPath('data.concert.title', 'Easter Evensong')->assertJsonPath('data.concert.pieces.0.song', 'the-call')->assertJsonPath('data.concert.pieces.0.songTitle', 'The Call')
            ->assertJsonPath('data.concert.pieces.0.composer', 'R. Vaughan Williams')
            ->assertJsonPath('data.concert.pieces.0.reason', ['code' => 'title_and_composer', 'songs' => ['the-call'], 'name' => 'The Call', 'maker' => 'Ralph Vaughan Williams'])
            ->assertJsonPath('data.concert.pieces.1.song', null)->assertJsonPath('data.concert.pieces.1.url', null)->assertJsonPath('data.concert.pieces.1.reason.code', 'no_song')
            ->assertJsonPath('data.concert.pieces.0.parts.0.url', Hosts::public('/songs/the-call/'.$parts[0]['key']))
            // Six to three weeks before.
            ->assertJsonPath('data.sendNotBefore', '2027-02-14')->assertJsonPath('data.sendBy', '2027-03-07');
        $target = OutreachTarget::query()->sole();

        $draft = $this->postJson('/api/admin/outreach/'.$target->sqid().'/drafts')->assertCreated();
        $this->assertMatchesContract($draft, 'admin.outreach.drafts.create', 201);
        $message = OutreachMessage::query()->sole();
        $this->assertSame('Free part tracks for The Call', $message->subject);
        $this->assertSame("Hi,\n\nI'm Hillel, a singer who builds a free app for learning harmony parts. I saw St Cecilia Chorale is singing The Call this spring, so here are free part-by-part tracks for your singers: ".Hosts::public('/songs/the-call')."\n\nWould you take a look? No worries if it's not for you.\n\nCheers,\nHillel", $message->body);
        $this->assertLessThanOrEqual(50, str_word_count((string) preg_replace('#https?://\S+#', '', $message->body)));
        $this->assertStringNotContainsString("\u{2014}", $message->body);

        // Never automatically until Hillel says yes to its words; then within the cap like any other.
        app(Flags::class)->set('outreach_autosend', 'on', null, 'Hillel: auto send 5 a day');
        $this->artisan('app:outreach:autosend')->assertSuccessful();
        Mail::assertNothingSent();
        app(Flags::class)->set(Concerts::FLAG, 'on', null, 'Hillel: yes to the repertoire email');
        $this->artisan('app:outreach:autosend')->assertSuccessful();
        $this->assertNotNull($message->refresh()->sent_at);
        // Never a second: the next turn has nothing for them.
        $this->travel(1)->days();
        $this->artisan('app:outreach:autosend')->assertSuccessful();
        $this->assertSame(1, OutreachMessage::query()->whereNotNull('sent_at')->count());
    }

    public function test_without_a_concert_there_is_no_repertoire_draft_and_a_concert_can_be_cleared(): void
    {
        $this->song('the-call', 'The Call', extra: ['makers' => self::RVW]);
        $this->postJson('/api/admin/outreach', ['name' => 'Bare Choir', 'group' => 'church', 'angle' => 'repertoire'])->assertCreated();
        $target = OutreachTarget::query()->sole();
        $this->postJson('/api/admin/outreach/'.$target->sqid().'/drafts')->assertConflict()->assertJsonPath('code', 'outreach_concert_needed');

        // Nothing matched (a title alone isn't enough): still no draft.
        $this->patchJson('/api/admin/outreach/'.$target->sqid(), ['concert' => ['title' => 'Spring Concert', 'url' => 'https://bare.example.com/events', 'pieces' => [['title' => 'The Call', 'source' => 'https://bare.example.com/events']]]])
            ->assertOk()->assertJsonPath('data.concert.pieces.0.reason.code', 'no_composer')->assertJsonPath('data.concert.pieces.0.reason.songs', ['the-call']);
        $this->postJson('/api/admin/outreach/'.$target->sqid().'/drafts')->assertConflict()->assertJsonPath('code', 'outreach_concert_needed');
        // Undated: no window set, and the draft says "soon".
        $this->patchJson('/api/admin/outreach/'.$target->sqid(), ['concert' => ['title' => 'Spring Concert', 'url' => 'https://bare.example.com/events', 'pieces' => [['title' => 'the call', 'composer' => 'Vaughan Williams', 'source' => 'https://bare.example.com/events']]]])
            ->assertOk()->assertJsonPath('data.concert.date', null)->assertJsonPath('data.sendBy', null);
        $this->postJson('/api/admin/outreach/'.$target->sqid().'/drafts')->assertCreated();
        $this->assertStringContainsString('Bare Choir is singing the call soon,', OutreachMessage::query()->sole()->body);

        $this->patchJson('/api/admin/outreach/'.$target->sqid(), ['concert' => null])->assertOk()->assertJsonPath('data.concert', null);
    }

    public function test_the_matcher_needs_the_title_and_the_composer_or_another_of_its_names(): void
    {
        $this->song('the-call', 'The Call', extra: ['makers' => self::RVW]);
        $this->song('ave-verum-corpus', 'Ave Verum Corpus', extra: ['makers' => [['name' => 'Wolfgang Amadeus Mozart', 'role' => 'music', 'died' => 1791]]]);
        $this->song('lacrimosa', 'Lacrimosa', verified: false, extra: ['makers' => [['name' => 'Wolfgang Amadeus Mozart', 'role' => 'music', 'died' => 1791]]]);
        $this->song('o-come', 'O Come, All Ye Faithful', extra: ['makers' => [['name' => 'John Francis Wade', 'role' => 'music', 'died' => 1786]]]);
        $this->song('holly-and-ivy', 'The Holly and the Ivy', extra: ['makers' => [['name' => 'Cecil Sharp', 'role' => 'edition', 'died' => 1924]]]);
        $this->song('deep-river', 'Deep River', extra: ['makers' => [['name' => 'Harry T. Burleigh', 'role' => 'arrangement', 'died' => 1949]]]);
        $this->song('the-lord-bless-you', 'The Lord Bless You and Keep You', extra: ['makers' => [['name' => 'Peter C. Lutkin', 'role' => 'music', 'died' => 1931]]]);
        $this->song('o-sacred-head', 'O Sacred Head, Now Wounded', extra: ['aliases' => ['O Haupt voll Blut und Wunden'], 'makers' => [['name' => 'Hans Leo Hassler', 'role' => 'music', 'died' => 1612], ['name' => 'Johann Sebastian Bach', 'role' => 'arrangement', 'died' => 1750]]]);
        $this->song('jesu-joy', 'Jesu, Joy of Man\'s Desiring', extra: ['makers' => [['name' => 'Johann Sebastian Bach', 'role' => 'music', 'died' => 1750]]]);
        $this->song('jesu-joy-uk', 'Jesu, Joy of Man\'s Desiring', extra: ['makers' => [['name' => 'Johann Sebastian Bach', 'role' => 'music', 'died' => 1750]]]);
        $this->song('hallelujah-chorus', 'Hallelujah Chorus', extra: ['aliases' => ['Hallelujah'], 'makers' => [['name' => 'George Frideric Handel', 'role' => 'music', 'died' => 1759]]]);

        $song = static fn (string $title, ?string $composer = null): ?string => Concerts::match($title, $composer)['song'];
        $code = static fn (string $title, ?string $composer = null): string => Concerts::match($title, $composer)['reason']['code'];

        // The title and its composer, however the program spells them.
        $this->assertSame(['song' => 'the-call', 'reason' => ['code' => 'title_and_composer', 'songs' => ['the-call'], 'name' => 'The Call', 'maker' => 'Ralph Vaughan Williams']], Concerts::match('THE CALL', 'Vaughan Williams'));
        $this->assertSame('the-call', $song('Call', 'R. Vaughan Williams'));
        $this->assertSame('the-call', $song('The Call (Vaughan Williams)'));
        $this->assertSame('ave-verum-corpus', $song('Ave verum corpus', 'W. A. Mozart'));
        $this->assertSame('ave-verum-corpus', $song('Ave Verum Corpus', 'Mozart'));
        $this->assertSame('o-come', $song('O come all ye faithful', 'Wade'));
        $this->assertSame('o-come', $song('O come all ye faithful', 'Wade, John Francis'));
        $this->assertSame('o-sacred-head', $song('O Haupt voll Blut und Wunden', 'Bach, J. S.'));
        $this->assertSame('o-sacred-head', $song('O Sacred Head, Now Wounded', 'Hassler, arr. J. S. Bach'));
        $this->assertSame('o-come', $song('O come all ye faithful', 'J. F. Wade'));
        // Traditional on both sides.
        $this->assertSame('traditional', $code('The Holly and the Ivy', 'Trad.'));
        $this->assertSame('holly-and-ivy', $song('Holly and the Ivy', 'English traditional'));
        // A traditional song in a printed arrangement we sing: its arranger is its composer.
        $this->assertSame(['song' => 'deep-river', 'reason' => ['code' => 'title_and_composer', 'songs' => ['deep-river'], 'name' => 'Deep River', 'maker' => 'Harry T. Burleigh']], Concerts::match('Deep River', 'Spiritual, arr. H. T. Burleigh'));
        $this->assertSame('deep-river', $song('Deep River', 'Harry T. Burleigh'));
        $this->assertSame('the-lord-bless-you', $song('The Lord Bless You and Keep You', 'P. C. Lutkin'));
        $this->assertSame('the-lord-bless-you', $song('The Lord Bless You and Keep You', 'Peter C. Lutkin'));
        // Another of its names, with its composer too: its arranger, here.
        $this->assertSame(['song' => 'o-sacred-head', 'reason' => ['code' => 'other_name', 'songs' => ['o-sacred-head'], 'name' => 'O Haupt voll Blut und Wunden', 'maker' => 'Johann Sebastian Bach']], Concerts::match('O Haupt voll Blut und Wunden (St Matthew Passion, No. 54)', 'J. S. Bach'));
        $this->assertSame('o-sacred-head', $song('O Haupt voll Blut und Wunden (Bach)'));
        $this->assertSame('hallelujah-chorus', $song('Hallelujah', 'G. F. Handel'));
        $this->assertSame('Matched Hallelujah Chorus: another name it\'s known by (Hallelujah), and George Frideric Handel wrote it.', Concerts::explain(Concerts::match('Hallelujah', 'Handel')['reason']));
        $this->assertSame('o-sacred-head', $song('O Sacred Head, Now Wounded', 'Hassler'));

        // Near misses: none of these match.
        $this->assertSame('no_composer', $code('The Call')); // a title alone
        $this->assertSame('no_composer', $code('Ave verum corpus (Byrd)')); // a bracket that isn't its composer
        $this->assertSame('other_composer', $code('Ave verum corpus', 'William Byrd')); // the same title, another composer
        $this->assertSame('other_composer', $code('Ave verum corpus', 'Traditional')); // ours has a composer
        $this->assertSame('other_composer', $code('The Call', 'John Williams')); // a surname that's half of his
        $this->assertSame('other_composer', $code('The Call', 'Ralph')); // a first name alone
        $this->assertSame('other_composer', $code('O Haupt voll Blut und Wunden', 'C. P. E. Bach')); // another Bach
        $this->assertSame('other_composer', $code('O Haupt voll Blut und Wunden', 'Bach, C. P. E.')); // the same, surname first
        $this->assertSame('other_composer', $code('The Call', 'Williams, John')); // John Williams, surname first
        $this->assertSame('other_composer', $code('O Sacred Head, Now Wounded', 'Hassler, arr. Mendelssohn')); // another arrangement than ours
        $this->assertSame('other_composer', $code('O come all ye faithful', 'Wade, arr. Willcocks')); // the same
        $this->assertSame('no_composer', $code('O Haupt voll Blut und Wunden (St Matthew Passion, No. 54)')); // another name alone
        $this->assertSame('no_composer', $code('Hallelujah')); // another name other pieces have too
        $this->assertSame('other_composer', $code('Hallelujah', 'Leonard Cohen')); // and one of them
        $this->assertSame('other_composer', $code('The Holly and the Ivy', 'Walford Davies')); // an arranger's own setting
        $this->assertSame('other_composer', $code('The Holly and the Ivy', 'Trad. arr. Walford Davies')); // another arrangement than ours
        $this->assertSame('other_composer', $code('Deep River', 'Trad. arr. Moses Hogan')); // the same
        $this->assertSame('other_composer', $code('The Lord Bless You and Keep You', 'Peter')); // a first name alone
        $this->assertSame('other_composer', $code('The Lord Bless You and Keep You', 'P. J. Lutkin')); // other initials
        $this->assertSame('no_composer', $code('O come all ye faithful (arr. Willcocks)')); // only the arranger
        $this->assertSame('no_song', $code('The Call of Wisdom', 'Vaughan Williams')); // a word more
        $this->assertSame('no_song', $code('O Come', 'Wade')); // words fewer
        $this->assertSame('no_song', $code('Ave Maria', 'Mozart')); // the composer alone
        $this->assertSame('not_checked', $code('Lacrimosa', 'Mozart')); // its score isn't checked yet: never offered
        $this->assertSame(['song' => null, 'reason' => ['code' => 'two_songs', 'songs' => ['jesu-joy', 'jesu-joy-uk'], 'name' => null, 'maker' => null]], Concerts::match('Jesu, Joy of Man\'s Desiring', 'J. S. Bach'));
        foreach (['The Call', 'Ave verum corpus (Byrd)', 'The Call of Wisdom', 'Lacrimosa', 'O Come'] as $title) {
            $this->assertNull($song($title, $title === 'Lacrimosa' ? 'Mozart' : null), $title);
        }

        // Each reason reads as a sentence a person can check.
        $this->assertSame('Matched The Call: the same title as ours (The Call), and Ralph Vaughan Williams wrote it.', Concerts::explain(Concerts::match('The Call', 'Vaughan Williams')['reason']));
        $this->assertSame('The same title as our Ave Verum Corpus, but the composer given isn\'t its composer.', Concerts::explain(Concerts::match('Ave verum corpus', 'Byrd')['reason']));

        // A program's title with a line break still matches (the break is punctuation to the matcher), and the subject
        // it makes stays on one line (the security review, 2026-12-11).
        $target = OutreachTarget::factory()->create(['name' => 'Choir', 'angle' => 'repertoire', 'country' => 'GB', 'concert_title' => 'Spring', 'concert_on' => '2027-04-10', 'concert_url' => 'https://x.example.com', 'concert_pieces' => [['title' => "The\r\nCall", 'source' => 'https://x.example.com', 'song' => 'the-call']]]);
        [$subject] = Concerts::opening($target) ?? ['', ''];
        $this->assertSame('Free part tracks for The Call', $subject);

        // Its season where the choir is.
        $this->assertSame(['spring', 'autumn', 'winter', 'soon'], [Concerts::season('2027-04-10', 'GB'), Concerts::season('2027-04-10', 'AU'), Concerts::season('2026-12-20', 'US'), Concerts::season(null, 'US')]);
    }

    public function test_it_sends_automatically_only_six_to_three_weeks_before_a_dated_concert(): void
    {
        $this->song('the-call', 'The Call', extra: ['makers' => self::RVW]);
        app(Flags::class)->set('outreach_autosend', 'on', null, 'Hillel: auto send 5 a day');
        app(Flags::class)->set(Concerts::FLAG, 'on', null, 'Hillel: yes to the repertoire email');
        $pieces = [['title' => 'The Call', 'composer' => 'Vaughan Williams', 'source' => 'https://choir.example.com/season']];
        $draft = function (string $name, ?string $on, array $dates = []) use ($pieces): OutreachMessage {
            $target = OutreachTarget::factory()->create(['name' => $name, 'angle' => 'repertoire', 'country' => 'GB', 'status' => 'drafted', 'contact_email' => strtolower(str_replace(' ', '', $name)).'@choir.example.com',
                'source_url' => 'https://choir.example.com/contact', 'concert_title' => 'Spring Concert', 'concert_on' => $on, 'concert_url' => 'https://choir.example.com/season', 'concert_pieces' => array_map(Concerts::piece(...), $pieces), ...$dates]);

            return OutreachMessage::factory()->create(['outreach_target_id' => $target->id, 'kind' => OutreachMessage::FIRST, 'status' => 'draft', 'subject' => 'Free part tracks for The Call', 'body' => 'Hi']);
        };

        // Too far off (its dates widened by hand), too close, and undated: none goes by itself.
        $far = $draft('Far Choir', '2027-04-30', ['send_not_before' => '2027-01-01', 'send_by' => '2027-04-01']);
        $close = $draft('Close Choir', '2027-03-01', ['send_not_before' => '2027-01-01', 'send_by' => '2027-03-01']);
        $undated = $draft('Undated Choir', null);
        $this->artisan('app:outreach:autosend')->assertSuccessful();
        Mail::assertNothingSent();

        // Inside the window: it goes.
        $due = $draft('Due Choir', '2027-03-20', ['send_not_before' => '2027-02-06', 'send_by' => '2027-02-27']);
        $this->artisan('app:outreach:autosend')->assertSuccessful();
        $this->assertNotNull($due->refresh()->sent_at);
        $this->assertNull($far->refresh()->sent_at);
        $this->assertNull($close->refresh()->sent_at);
        $this->assertNull($undated->refresh()->sent_at);
    }

    public function test_an_imported_concert_gets_the_approved_draft_and_the_command_checks_a_file_first(): void
    {
        $this->song('the-call', 'The Call', extra: ['makers' => self::RVW]);
        $admin = User::query()->where('is_admin', true)->sole();
        $row = static fn (array $pieces, array $extra = []): array => ['name' => 'Example Chorale', 'group' => 'church', 'country' => 'GB', 'angle' => 'repertoire',
            'contact' => 'music@chorale.example.com', 'source' => 'https://chorale.example.com/contact',
            'concert' => ['title' => 'Spring Concert', 'date' => '2027-03-28', 'url' => 'https://chorale.example.com/season', 'pieces' => $pieces], ...$extra];
        $call = [['title' => 'The Call', 'composer' => 'Vaughan Williams', 'source' => 'https://chorale.example.com/season']];
        $file = storage_path('framework/testing/concerts-'.getmypid().'.json');
        @mkdir(dirname($file), 0755, true);
        file_put_contents($file, (string) json_encode(['rows' => [$row($call), $row([['title' => 'The Call', 'source' => 'https://chorale.example.com/season']], ['name' => 'Title Only Singers', 'contact' => 'hello@titleonly.example.com'])]]));

        try {
            // Checked, nothing changed: each piece with its match and why.
            $this->artisan('app:outreach:concerts', ['file' => $file])
                ->expectsOutputToContain('Matched The Call: the same title as ours (The Call), and Ralph Vaughan Williams wrote it.')
                ->expectsOutputToContain('The same title as our The Call, but the program gives none of its composers')
                ->expectsOutputToContain('Sent automatically from 2027-02-14 to 2027-03-07')
                ->expectsOutputToContain('1 of 2 pieces matched')
                ->expectsOutputToContain('Nothing was changed')
                ->assertSuccessful()->run();
            $this->assertSame(0, OutreachTarget::query()->count());

            // Saved: the matched one has the approved words as its draft; the unmatched one has none.
            $this->artisan('app:outreach:concerts', ['file' => $file, '--save' => true, '--admin' => $admin->email])->expectsOutputToContain('Added 2, updated 0.')->assertSuccessful()->run();
        } finally {
            @unlink($file);
        }

        $chorale = OutreachTarget::query()->where('name', 'Example Chorale')->sole();
        $this->assertSame('drafted', $chorale->status);
        $this->assertSame('Free part tracks for The Call', $chorale->messages()->sole()->subject);
        $this->assertSame(0, OutreachTarget::query()->where('name', 'Title Only Singers')->sole()->messages()->count());
        Mail::assertNothingSent();

        // The same concert imported again keeps the draft as Hillel left it; a newer concert replaces it; a row's own
        // draft is kept as written.
        $chorale->messages()->sole()->forceFill(['body' => 'Edited by hand'])->save();
        $this->postJson('/api/admin/outreach/import', ['rows' => [$row($call)]])->assertOk()->assertJsonPath('data.updated', 1);
        $this->assertSame('Edited by hand', $chorale->messages()->sole()->body);
        $this->postJson('/api/admin/outreach/import', ['rows' => [$row([['title' => 'O Call', 'source' => 'https://chorale.example.com/season', 'song' => 'the-call']])]])->assertOk()->assertJsonPath('data.updated', 1);
        $this->assertStringContainsString('is singing O Call this spring', $chorale->messages()->sole()->body);
        $this->postJson('/api/admin/outreach/import', ['rows' => [$row($call, ['draft' => ['subject' => 'Hello', 'body' => 'My own words']])]])->assertOk();
        $this->assertSame('My own words', $chorale->messages()->sole()->body);

        // A contact research hasn't seen on the page yet: no draft, it stays to research.
        $this->postJson('/api/admin/outreach/import', ['rows' => [$row($call, ['name' => 'Unseen Contact Choir', 'contact' => 'hello@unseen.example.com', 'verified' => false])]])->assertOk()->assertJsonPath('data.added', 1);
        $unseen = OutreachTarget::query()->where('name', 'Unseen Contact Choir')->sole();
        $this->assertSame('to_research', $unseen->status);
        $this->assertSame(0, $unseen->messages()->count());
    }

    public function test_a_moved_concert_moves_its_window_and_a_draft_waits_once_its_song_loses_its_check(): void
    {
        $song = $this->song('the-call', 'The Call', extra: ['makers' => self::RVW]);
        $concert = static fn (string $date): array => ['title' => 'Easter Evensong', 'date' => $date, 'url' => 'https://stcecilia.example.com/music', 'pieces' => [['title' => 'The Call', 'composer' => 'Vaughan Williams', 'source' => 'https://stcecilia.example.com/music']]];
        $this->add($concert('2027-03-28'))->assertCreated()->assertJsonPath('data.sendNotBefore', '2027-02-14')->assertJsonPath('data.sendBy', '2027-03-07');
        $target = OutreachTarget::query()->sole();

        // Moved a week: its window follows.
        $this->patchJson('/api/admin/outreach/'.$target->sqid(), ['concert' => $concert('2027-04-04')])->assertOk()->assertJsonPath('data.sendNotBefore', '2027-02-21')->assertJsonPath('data.sendBy', '2027-03-14');
        // A day set by hand stays where it was put.
        $this->patchJson('/api/admin/outreach/'.$target->sqid(), ['sendBy' => '2027-03-01'])->assertOk();
        $this->patchJson('/api/admin/outreach/'.$target->sqid(), ['concert' => $concert('2027-03-28')])->assertOk()->assertJsonPath('data.sendNotBefore', '2027-02-14')->assertJsonPath('data.sendBy', '2027-03-01');

        $this->postJson('/api/admin/outreach/'.$target->sqid().'/drafts')->assertCreated();
        app(Flags::class)->set('outreach_autosend', 'on', null, 'Hillel: auto send 5 a day');
        app(Flags::class)->set(Concerts::FLAG, 'on', null, 'Hillel: yes to the repertoire email');

        // The song's new version isn't checked yet, after the draft was made: the draft waits for a person.
        $data = (array) $song->currentVersion?->data;
        unset($data['verified']);
        $version = TemplateVersion::factory()->create(['template_id' => $song->id, 'version' => 2, 'reviewed' => true, 'data' => $data, 'sha256' => hash('sha256', (string) json_encode($data))]);
        $song->forceFill(['current_version_id' => $version->id])->save();
        Once::flush();
        $this->artisan('app:outreach:autosend')->assertSuccessful();
        Mail::assertNothingSent();
        $this->assertNull(OutreachMessage::query()->sole()->sent_at);
    }

    public function test_the_concert_migration_only_adds_columns_and_runs_twice(): void
    {
        $target = OutreachTarget::factory()->create(['name' => 'Older Choir']);

        $migration = require base_path('database/migrations/2026_12_10_100000_add_concert_to_outreach_targets.php');
        $migration->up();
        $migration->up();

        $fresh = $target->fresh();
        $this->assertNotNull($fresh);
        $this->assertSame('Older Choir', $fresh->name);
        $this->assertNull($fresh->concert_title);
        $this->assertNull($fresh->concert_on);
        $this->assertNull($fresh->concert_pieces);
    }
}
