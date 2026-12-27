<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Models\Template;
use App\Support\Pages\SongMeanings;
use App\Support\Pages\SongPage;
use App\Support\Sharing\Karaoke;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\BetaFixtures;
use Tests\TestCase;

/**
 * In a song's words "--" ends a part of a word that has a hyphen there itself (one-horse). People read it as one hyphen: never
 * as the two it's written with, nor as none. (The app's own pieces: web/tool/word_hyphens_check.py.)
 */
final class WordsOwnHyphenTest extends TestCase
{
    use BetaFixtures;
    use RefreshDatabase;

    public function test_a_words_own_hyphen_reads_as_one(): void
    {
        config(['app.is_nexus' => true, 'app.coming_soon' => false]);
        $this->catalogue();

        $songs = 0;
        foreach (Template::query()->official()->with('currentVersion')->orderBy('slug')->get() as $song) {
            $data = (array) $song->currentVersion?->data;
            $melody = array_values(array_filter((array) ($data['parts'] ?? []), static fn (mixed $part): bool => is_array($part) && ($part['melody'] ?? false) === true))[0] ?? null;
            $words = self::hyphened((array) ($melody['guide']['notes'] ?? []));
            if ($words === []) {
                continue;
            }
            $songs++;
            $said = [
                'page' => (string) json_encode(SongPage::verses($song), JSON_UNESCAPED_UNICODE),
                'meaning' => (string) json_encode(SongMeanings::sungLines($data), JSON_UNESCAPED_UNICODE),
                'video' => implode("\n", array_map(Karaoke::text(...), Karaoke::lines($data, (string) $melody['key'], 100, 0))),
            ];
            foreach ($said as $where => $text) {
                $this->assertStringNotContainsString('--', $text, "{$song->slug}: {$where}");
                foreach ($words as $word) {
                    $this->assertStringContainsString($word, $text, "{$song->slug}: {$where}");
                }
            }

            $response = $this->get('/songs/'.$song->slug);
            if ($response->status() !== 200) {
                continue; // not open, or another song's version, shown on that song's page
            }
            $html = (string) preg_replace('/<(script|style)\b.*?<\/\1>|<!--.*?-->/s', '', (string) $response->getContent());
            // Only the song's own words: a picture's title may have two hyphens of its own ("Sachse--Fort McHenry").
            $starts = implode('|', array_map(static fn (string $word): string => preg_quote(explode('-', $word)[0], '/'), $words));
            $this->assertDoesNotMatchRegularExpression("/(?<!\\pL)(?:{$starts})--/u", strip_tags($html), "{$song->slug}: its page");
            $this->app->forgetScopedInstances();
        }

        $this->assertGreaterThan(0, $songs, 'the songs with such a word are found');
    }

    /**
     * The words of a tune with a hyphen of their own, as they should read, without what's around them.
     *
     * @param  array<array-key, mixed>  $notes
     * @return list<string>
     */
    private static function hyphened(array $notes): array
    {
        $words = [];
        $open = '';
        foreach ($notes as $note) {
            $lyric = is_array($note) && is_string($note['lyric'] ?? null) ? $note['lyric'] : '';
            if ($lyric === '') {
                continue;
            }
            $open .= (string) preg_replace('/-$/', '', $lyric);
            if (! str_ends_with($lyric, '-')) {
                $words[] = trim($open, " ,.;:!?'\"“”‘’()");
                $open = '';
            }
        }

        return array_values(array_unique(array_filter($words, static fn (string $word): bool => str_contains($word, '-'))));
    }
}
