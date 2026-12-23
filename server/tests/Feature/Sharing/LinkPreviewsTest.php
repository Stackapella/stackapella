<?php

declare(strict_types=1);

namespace Tests\Feature\Sharing;

use App\Actions\Templates\SyncOfficialTemplates;
use App\Jobs\MakeSongCard;
use App\Models\Group;
use App\Models\Project;
use App\Models\ProjectInvite;
use App\Models\Template;
use App\Models\User;
use App\Support\Sharing\SongCards;
use App\Support\Web\AppMeta;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\App;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * What an app link shows when it's pasted into a chat (AppMeta, SongCards): read by Slack,
 * WhatsApp, iMessage, X and Facebook with no cookie, no beta pass and no script. An invite names the
 * song and the part, never who sent it.
 */
final class LinkPreviewsTest extends TestCase
{
    use RefreshDatabase;

    /** The cards themselves are what's tested here (TestCase fakes their job everywhere else). */
    protected bool $makesSongCards = true;

    private const SLACK = 'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)';

    /**
     * @return array{0: string, 1: Project}
     */
    private function invite(?string $song, ?string $part): array
    {
        $owner = User::factory()->create(['name' => 'Rivka Inviter']);
        $project = Project::factory()->for($owner)->create(['title' => 'Mum turns sixty', 'template_slug' => $song]);
        $token = Str::random(32);
        ProjectInvite::factory()->create(['project_id' => $project->id, 'token_hash' => hash('sha256', $token), 'part_key' => $part !== null ? 'alto' : null, 'part_name' => $part]);

        return [$token, $project];
    }

    private function og(string $html, string $property): ?string
    {
        return preg_match('#<meta (?:property|name)="'.preg_quote($property, '#').'" content="([^"]*)">#', $html, $m) === 1 ? html_entity_decode($m[1], ENT_QUOTES) : null;
    }

    public function test_an_invite_shows_the_song_and_part_and_never_who_sent_it(): void
    {
        Queue::fake();
        app(SyncOfficialTemplates::class)->handle();
        config(['app.coming_soon' => true]);
        [$token] = $this->invite('amazing-grace', 'Alto');

        // A chat app's fetcher: no cookie, no pass, no script.
        $html = (string) $this->withHeader('User-Agent', self::SLACK)->get('/join/'.$token)->assertOk()->getContent();
        $this->assertSame(__('site.meta.app.join.title_part', ['part' => 'Alto', 'song' => 'Amazing Grace']), $this->og($html, 'og:title'));
        $this->assertSame(__('site.meta.app.join.description'), $this->og($html, 'description'));
        $this->assertSame('summary_large_image', $this->og($html, 'twitter:card'));
        $this->assertSame('https://stackapella.test/join/'.$token, $this->og($html, 'og:url'));
        $this->assertSame(1, substr_count($html, '<meta name="description"'));
        $this->assertStringNotContainsString('Rivka', $html);
        $this->assertStringNotContainsString('Mum turns sixty', $html);

        // The song's card is made once, and the landing's stands in meanwhile.
        $this->assertSame(SongCards::fallback(), $this->og($html, 'og:image'));
        Queue::assertPushed(MakeSongCard::class, 1);
        $this->get('/join/'.$token);
        Queue::assertPushed(MakeSongCard::class, 1);
    }

    public function test_a_song_card_is_a_png_anyone_can_load_and_only_our_songs_and_public_ones_get_one(): void
    {
        Storage::fake('media');
        app(SyncOfficialTemplates::class)->handle();
        $song = Template::query()->official()->with('currentVersion')->where('slug', 'amazing-grace')->firstOrFail();
        $cards = app(SongCards::class);

        $cards->make($song, 'join');
        $url = $cards->url($song, 'join');
        $this->assertNotSame(SongCards::fallback(), $url);
        $key = Str::after($url, '/cards/');
        $png = (string) Storage::disk('media')->get('cards/'.$key);
        $this->assertSame("\x89PNG", substr($png, 0, 4));
        $size = getimagesizefromstring($png);
        $this->assertNotFalse($size);
        $this->assertSame([1200, 630, 'image/png'], [$size[0], $size[1], $size['mime']]);

        // A different wording is its own card; a private template's title never goes on one.
        $this->assertNotSame($url, (function () use ($cards, $song): string {
            $cards->make($song, 'listen');

            return $cards->url($song, 'listen');
        })());
        Queue::fake();
        $private = Template::factory()->create(['owner_id' => User::factory()->create()->id, 'visibility' => 'private']);
        $this->assertSame(SongCards::fallback(), $cards->url($private, 'join'));
        Queue::assertNothingPushed();
    }

    public function test_their_own_song_and_a_choir_say_what_the_link_is_for(): void
    {
        [$token] = $this->invite(null, 'Tenor');
        $html = (string) $this->get('/join/'.$token)->assertOk()->getContent();
        $this->assertSame(__('site.meta.app.default.title'), $this->og($html, 'og:title'));
        $this->assertSame(__('site.meta.app.join.description'), $this->og($html, 'og:description'));
        $this->assertStringNotContainsString('Mum turns sixty', $html);
        $this->assertStringNotContainsString('Rivka', $html);

        $choir = Str::random(32);
        Group::factory()->create(['name' => 'The Tuesday Singers', 'link_hash' => hash('sha256', $choir)]);
        $choirPage = (string) $this->get('/choir/'.$choir)->getContent();
        $this->assertSame(__('site.meta.app.choir.title'), $this->og($choirPage, 'og:title'));
        $this->assertStringNotContainsString('Tuesday', $choirPage);

        // Any other page, and a link that no longer opens anything, shows the app's own.
        $this->assertSame(__('site.meta.app.default.description'), $this->og((string) $this->get('/sing')->getContent(), 'og:description'));
        $this->assertSame(__('site.meta.app.default.description'), $this->og((string) $this->get('/join/'.Str::random(32))->getContent(), 'og:description'));
    }

    public function test_fly_the_song_and_each_songs_link_show_their_own_card_and_stay_out_of_search(): void
    {
        app(SyncOfficialTemplates::class)->handle();

        // The game's own: its title in the tab and the chat, its card, one canonical, its sky in the browser's bar, noindex.
        $html = (string) $this->withHeader('User-Agent', self::SLACK)->get('/fly-the-song?ref=x')->assertOk()->getContent();
        $this->assertSame(__('site.meta.app.fly.title'), $this->og($html, 'og:title'));
        $this->assertSame(__('site.meta.app.fly.description'), $this->og($html, 'description'));
        $this->assertSame('https://stackapella.test/icons/og/fly/fly-the-song.png', $this->og($html, 'og:image'));
        $this->assertSame('https://stackapella.test/fly-the-song', $this->og($html, 'og:url'));
        $this->assertSame('noindex', $this->og($html, 'robots'));
        $this->assertStringContainsString('<link rel="canonical" href="https://stackapella.test/fly-the-song">', $html);
        $this->assertStringContainsString('<title>'.e(__('site.meta.app.fly.title')).' · Stackapella</title>', $html);
        $this->assertStringContainsString('<meta name="theme-color" content="#fcf8ee" data-light="#fcf8ee" data-dark="#fcf8ee">', $html);
        $this->assertSame(1, substr_count($html, '<title>'));
        $this->assertLessThanOrEqual(60, mb_strlen(__('site.meta.app.fly.title').' · Stackapella'));
        $this->assertLessThanOrEqual(155, mb_strlen(__('site.meta.app.fly.description')));

        // A harmony path's link names the song and the part, with its own card; the canonical stays the game's.
        $alto = (string) $this->get('/fly-the-song?song=amazing-grace&part=alto')->getContent();
        $this->assertSame("Fly Amazing Grace's alto", $this->og($alto, 'og:title'));
        $this->assertSame('https://stackapella.test/icons/og/fly/amazing-grace-alto.png', $this->og($alto, 'og:image'));
        $this->assertSame('https://stackapella.test/fly-the-song?song=amazing-grace&part=alto', $this->og($alto, 'og:url'));
        $this->assertStringContainsString('<link rel="canonical" href="https://stackapella.test/fly-the-song">', $alto);

        // The part that carries the tune is the song's own link; a song with no card drawn yet shows the game's.
        $this->assertSame('Fly Amazing Grace', $this->og((string) $this->get('/fly-the-song?song=amazing-grace&part=soprano')->getContent(), 'og:title'));
        $this->assertSame('https://stackapella.test/icons/og/fly/amazing-grace.png', $this->og((string) $this->get('/fly-the-song?song=amazing-grace')->getContent(), 'og:image'));
        $night = (string) $this->get('/fly-the-song?song=silent-night&part=alto')->getContent();
        $this->assertSame("Fly Silent Night's alto", $this->og($night, 'og:title'));
        $this->assertSame('https://stackapella.test/icons/og/fly/fly-the-song.png', $this->og($night, 'og:image'));

        // A song that isn't in the library, or a made-up address, is the game's own; nothing of it is echoed back.
        $odd = (string) $this->get('/fly-the-song?song=%3Cscript%3E&part=alto')->getContent();
        $this->assertSame(__('site.meta.app.fly.title'), $this->og($odd, 'og:title'));
        $this->assertStringNotContainsString('<script>', $this->og($odd, 'og:url') ?? '');

        // In Spanish the part is named as the site names it, and the title is the song's own.
        App::setLocale('es');
        $spanish = app(AppMeta::class)->for(Request::create('/fly-the-song?song=silent-night&part=alto'));
        App::setLocale('en');
        $this->assertSame('Vuela con la voz de contralto de Silent Night', $spanish['title']);
        $this->assertSame('Vuela con la voz de contralto de Silent Night · Stackapella', $spanish['pageTitle'] ?? null);

        // Any other app page keeps the shell's own title and bar.
        $sing = (string) $this->get('/sing')->getContent();
        $this->assertStringContainsString('<title>Stackapella</title>', $sing);
        $this->assertStringNotContainsString('rel="canonical"', $sing);
    }
}
