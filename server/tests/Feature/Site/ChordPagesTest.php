<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Models\Template;
use App\Support\Flags;
use App\Support\Pages\ChordPages;
use App\Support\Pages\SongParts;
use App\Support\Templates\TemplateRules;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\Support\BetaFixtures;
use Tests\TestCase;

/**
 * Play along's chord pages (docs/play-along-plan.md, section 6; App\Support\Pages\ChordPages): /songs/<song>/chords is
 * not found while chord_pages is off; with it on, a song's Easy chords sit over its words with the key and capo and a
 * title that names the shapes, every one indexed and in the sitemap (Hillel, 2026-12-29), one no musician has played
 * through saying so; and the song and part pages link to it, in English only.
 */
final class ChordPagesTest extends TestCase
{
    use BetaFixtures;
    use RefreshDatabase;

    private const PAGE = '/songs/amazing-grace/chords';

    protected function setUp(): void
    {
        parent::setUp();
        config(['app.is_nexus' => true, 'app.coming_soon' => false, 'ops.indexing' => true]);
        $this->catalogue();
    }

    private function on(string $flag = 'chord_pages'): void
    {
        app(Flags::class)->set($flag, 'on', null, 'test');
    }

    /** Amazing Grace's chords as a musician has played them through. */
    private function checked(): void
    {
        $template = Template::query()->where('slug', 'amazing-grace')->firstOrFail();
        $data = (array) json_decode((string) DB::table('template_versions')->where('id', $template->current_version_id)->value('data'), true);
        $data['playChords'] = [['beat' => 0, 'root' => 7, 'quality' => 'maj', 'bass' => null], ['beat' => 7, 'root' => 0, 'quality' => 'maj', 'bass' => null], ['beat' => 10, 'root' => 7, 'quality' => 'maj', 'bass' => null], ['beat' => 16, 'root' => 2, 'quality' => 'dom7', 'bass' => null]];
        $data['playChecked'] = true;
        DB::table('template_versions')->where('id', $template->current_version_id)->update(['data' => json_encode($data)]);
    }

    public function test_the_pages_are_not_found_while_the_switch_is_off(): void
    {
        $this->get(self::PAGE)->assertNotFound()->assertHeader('X-Robots-Tag', 'noindex');
        $this->assertStringNotContainsString('/songs/amazing-grace/chords', (string) $this->get('/sitemap.xml')->getContent());
        $this->assertStringNotContainsString('data-chords-link', (string) $this->get('/songs/amazing-grace')->getContent());
        $this->assertStringNotContainsString('data-chords-link', (string) $this->get('/songs/amazing-grace/alto')->getContent());
    }

    public function test_a_page_shows_the_easy_chords_over_the_words_with_the_key_and_capo(): void
    {
        $this->on();
        $html = (string) $this->get(self::PAGE)->assertOk()->getContent();

        $this->assertStringContainsString('<title>Amazing Grace Chords for Guitar and Ukulele (Easy: G, C, D)', $html);
        $this->assertStringContainsString('<h1 id="page-h" class="">Amazing Grace <em>chords</em></h1>', $html);
        $this->assertStringContainsString('Key of G · No capo', $html);
        // Made by the app's rules, not yet played through by a musician: in search as any song's page is, and the page says so.
        $this->assertStringNotContainsString('noindex', $html);
        $this->assertStringContainsString('not yet played through by a musician', $html);
        $this->assertStringContainsString('/songs/amazing-grace/chords</loc>', (string) $this->get('/sitemap.xml')->getContent());
        // In the site's look: its own paper sheet, the night it ends in, and the way to say a chord is wrong above it.
        $this->assertStringContainsString('css/paper-songs.css', $html);
        $this->assertSame(1, substr_count($html, 'sx-band-wrap'));
        $this->assertStringContainsString('data-correction', $html);
        // The words, a chord over the syllable it starts on, a word in one piece while no chord changes inside it; the shapes
        // drawn by the page's script.
        $this->assertMatchesRegularExpression('#<b data-root="7" data-quality="maj">G</b> </span><span class="ch-t">Amazing</span>#', $html);
        $this->assertStringContainsString('<span class="ch-t">grace,</span>', $html);
        $this->assertStringContainsString('data-chord-box="0"', $html);
        $this->assertStringContainsString('/js/public/song-chords.js', $html);
        $this->assertStringContainsString('"@type":"MusicComposition"', $html);
        // Play along in the app only while the app's play_along is on too.
        $this->assertStringNotContainsString('data-chords-app', $html);
        $this->assertStringNotContainsString('/for/guitarists-and-ukulele-players', $html);
        $this->on('play_along');
        $html = (string) $this->get(self::PAGE)->assertOk()->getContent();
        $this->assertStringContainsString('song=amazing-grace&amp;play=guitar&amp;ref=chords-page', $html);
        // Both ways in follow the instrument picked: the button by the picker, and the page's last one.
        $this->assertSame(2, substr_count($html, 'data-app-ukulele="'));
        // And, with play_along on, the players' page (ai-marketing's /for/guitarists-and-ukulele-players) near the foot.
        $this->assertStringContainsString('href="/for/guitarists-and-ukulele-players" class="pp-lk"', $html);
    }

    public function test_a_line_starts_with_the_chord_still_sounding_but_not_over_a_pickup(): void
    {
        // Three lines: "Hold on" (G from its first beat), "still here" (G still sounding: shown again on "still"), and
        // "a pick-up" whose "a" is a beat before C (a pickup: no G over the "a", C over "pick-").
        $note = static fn (float $beat, string $lyric, bool $br = false): array => ['beat' => $beat, 'length' => 1, 'pitch' => 60, 'lyric' => $lyric, 'br' => $br];
        $data = ['parts' => [['key' => 'soprano', 'melody' => true, 'guide' => ['notes' => [
            $note(0, 'Hold', true), $note(1, 'on'),
            $note(4, 'still', true), $note(5, 'here'),
            $note(7, 'a', true), $note(8, 'pick-'), $note(9, 'up'),
        ]]]]];
        $easy = [['beat' => 0.0, 'root' => 7, 'quality' => 'maj', 'bass' => null], ['beat' => 8.0, 'root' => 0, 'quality' => 'maj', 'bass' => null]];
        $lines = ChordPages::lines($data, $easy, static fn (array $c): string => $c['root'] === 7 ? 'G' : 'C');
        $read = array_map(static fn (array $line): string => implode(' ', array_map(static fn (array $word): string => implode('', array_map(static fn (array $syl): string => (($syl['chords'] ?? []) !== [] ? '['.implode(' ', array_column($syl['chords'], 'name')).']' : '').$syl['text'], $word)), $line)), $lines);

        $this->assertSame(['[G]Hold on', '[G]still here', 'a [C]pickup'], $read);

        // A word's own hyphen stays: sung "Star--", "span-", "gled".
        $words = ChordPages::lines(['parts' => [['key' => 'soprano', 'melody' => true, 'guide' => ['notes' => [$note(0, 'Star--', true), $note(1, 'span-'), $note(2, 'gled')]]]]], [], static fn (array $c): string => 'G');
        $this->assertSame('Star-spangled', implode('', array_column($words[0][0], 'text')));
        $this->assertCount(1, $words[0][0], 'one piece, no chord changing inside it');
        $split = ChordPages::lines(['parts' => [['key' => 'soprano', 'melody' => true, 'guide' => ['notes' => [$note(0, 'Star--', true), $note(1, 'span-'), $note(2, 'gled')]]]]], [$easy[0], [...$easy[1], 'beat' => 1.0]], static fn (array $c): string => $c['root'] === 7 ? 'G' : 'C');
        $this->assertSame(['Star-', 'spangled'], array_column($split[0][0], 'text'));
    }

    public function test_a_checked_song_names_its_own_chords_and_no_longer_says_they_are_to_be_played_through(): void
    {
        $this->on();
        $this->checked();
        $html = (string) $this->get(self::PAGE)->assertOk()->getContent();

        $this->assertStringNotContainsString('noindex', $html);
        $this->assertStringNotContainsString('not yet played through', $html);
        $this->assertStringContainsString('(Easy: G, C, D7)', $html);
        $this->assertStringContainsString('<b data-root="2" data-quality="dom7">D7</b>', $html);
        $this->assertStringContainsString('/songs/amazing-grace/chords</loc>', (string) $this->get('/sitemap.xml')->getContent());
    }

    public function test_the_song_and_part_pages_link_to_it_in_english_only(): void
    {
        $this->on();
        foreach (['/songs/amazing-grace', '/songs/amazing-grace/alto'] as $path) {
            $this->assertStringContainsString('href="/songs/amazing-grace/chords" class="pp-lk" data-chords-link', (string) $this->get($path)->assertOk()->getContent(), $path);
        }
        $this->on('lang_es');
        foreach (['/es/songs/amazing-grace', '/es/songs/amazing-grace/alto'] as $path) {
            $response = $this->get($path);
            if ($response->getStatusCode() === 200) {
                $this->assertStringNotContainsString('data-chords-link', (string) $response->getContent(), $path);
            }
        }
        $this->get('/es'.self::PAGE)->assertNotFound();
    }

    public function test_the_sitemap_lists_only_chord_pages_a_search_engine_finds(): void
    {
        $this->on();
        $this->on('lang_es');
        $this->on('geo_rights');
        $listed = fn (): string => (string) $this->get('/sitemap.xml')->assertOk()->getContent();

        // English only: the Spanish site has the song and its parts, and no chord page.
        $this->assertStringContainsString('/songs/amazing-grace/chords</loc>', $listed());
        $this->assertStringContainsString('/es/songs/amazing-grace/alto</loc>', $listed());
        $this->assertDoesNotMatchRegularExpression('#/es/[^<]*/chords</loc>#', $listed());

        // Its tune first printed in the United States in 1940, and renewed: not found there until 2036, so not listed.
        $template = Template::query()->where('slug', 'amazing-grace')->firstOrFail();
        $data = [...(array) $template->currentVersion?->data, 'makers' => [], 'firstPublished' => ['year' => 1940, 'country' => 'US', 'notice' => true, 'renewed' => true]];
        DB::table('template_versions')->where('id', $template->current_version_id)->update(['data' => json_encode($data)]);
        cache()->flush();
        $this->assertStringNotContainsString('/songs/amazing-grace/chords</loc>', $listed());
        $this->assertStringContainsString('/songs/amazing-grace</loc>', $listed());
    }

    public function test_no_library_part_can_have_the_chord_pages_address(): void
    {
        // A library song's parts are the official keys (TemplateRules), so none is ever keyed chords; a part that were
        // would get no page of its own, the address staying the chords'.
        $this->assertNotContains(ChordPages::SLUG, [...TemplateRules::OFFICIAL_KEYS, ...TemplateRules::BARBERSHOP_KEYS]);
        $template = Template::query()->with('currentVersion')->where('slug', 'amazing-grace')->firstOrFail();
        $data = (array) $template->currentVersion?->data;
        $data['parts'][3]['key'] = ChordPages::SLUG;
        $template->currentVersion?->setAttribute('data', $data);
        $this->assertNotContains(ChordPages::SLUG, array_column(SongParts::parts($template), 'key'));
        $this->assertCount(3, SongParts::parts($template));
    }

    public function test_a_song_without_part_pages_or_chords_has_none(): void
    {
        $this->on();
        $this->get('/songs/no-such-song/chords')->assertNotFound();
        $template = Template::query()->where('slug', 'amazing-grace')->firstOrFail();
        $data = (array) json_decode((string) DB::table('template_versions')->where('id', $template->current_version_id)->value('data'), true);
        $data['chords'] = [];
        unset($data['playChords'], $data['playChecked']);
        DB::table('template_versions')->where('id', $template->current_version_id)->update(['data' => json_encode($data)]);
        $this->get(self::PAGE)->assertRedirect('/songs/amazing-grace');
    }

    public function test_a_song_with_too_many_chords_to_strum_has_no_page_no_link_and_its_address_goes_to_the_song(): void
    {
        $this->on();
        $template = Template::query()->where('slug', 'amazing-grace')->firstOrFail();
        $data = (array) json_decode((string) DB::table('template_versions')->where('id', $template->current_version_id)->value('data'), true);
        $chords = static fn (int $count): array => array_map(static fn (int $i): array => ['beat' => $i * 3, 'root' => $i % 12, 'quality' => $i < 12 ? 'maj' : 'min', 'bass' => null], range(0, $count - 1));

        $data['playChords'] = $chords(ChordPages::MOST_CHORDS);
        DB::table('template_versions')->where('id', $template->current_version_id)->update(['data' => json_encode($data)]);
        $this->get(self::PAGE)->assertOk();

        $data['playChords'] = $chords(ChordPages::MOST_CHORDS + 1);
        DB::table('template_versions')->where('id', $template->current_version_id)->update(['data' => json_encode($data)]);
        $this->get(self::PAGE.'?ref=a-friend')->assertStatus(301)->assertRedirect('/songs/amazing-grace?ref=a-friend');
        $this->assertStringNotContainsString('/songs/amazing-grace/chords', (string) $this->get('/sitemap.xml')->getContent());
        $this->on('play_along');
        foreach (['/songs/amazing-grace', '/songs/amazing-grace/alto'] as $path) {
            $html = (string) $this->get($path)->assertOk()->getContent();
            $this->assertStringNotContainsString('data-chords-link', $html, $path);
            $this->assertStringNotContainsString('data-play-on', $html, $path);
        }
    }

    public function test_a_songs_page_leads_to_play_along_on_ukulele_or_guitar_in_both_languages_checked_or_not(): void
    {
        $this->assertStringNotContainsString('data-play-on', (string) $this->get('/songs/amazing-grace')->assertOk()->getContent());
        $this->on('play_along');
        $this->on('lang_es');
        foreach (['/songs/amazing-grace' => ['Play it on <a ', '>ukulele</a> or <a ', '>guitar</a>, the chords over the words.'], '/es/songs/amazing-grace' => ['Tócala con el <a ', '>ukelele</a> o la <a ', '>guitarra</a>, con los acordes sobre la letra.']] as $path => $words) {
            $html = (string) $this->get($path)->assertOk()->getContent();
            foreach ([...$words, 'song=amazing-grace&amp;play=ukulele&amp;ref=song-play', 'song=amazing-grace&amp;play=guitar&amp;ref=song-play'] as $said) {
                $this->assertStringContainsString($said, $html, $path);
            }
        }
        $this->assertContains(ChordPages::SONG_SOURCE, (array) config('counts.sources'));
    }
}
