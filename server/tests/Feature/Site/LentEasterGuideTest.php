<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Support\BetaFixtures;
use Tests\TestCase;

/**
 * The Lent and Easter guide (/guides/lent-and-easter-songs-for-choir): every part of each piece it names is linked, it's
 * listed with the guides, and its questions carry FAQPage data, in English and Spanish.
 */
final class LentEasterGuideTest extends TestCase
{
    use BetaFixtures;
    use RefreshDatabase;

    private const SONGS = ['were-you-there', 'ave-verum-corpus', 'panis-angelicus', 'go-down-moses', 'sicut-cervus', 'hallelujah-chorus', 'worthy-is-the-lamb', 'behold-the-lamb-of-god', 'surely-he-hath-borne-our-griefs', 'all-we-like-sheep', 'since-by-man-came-death', 'crown-him-with-many-crowns', 'abide-with-me', 'if-ye-love-me', 'balm-in-gilead', 'when-i-survey-the-wondrous-cross', 'all-glory-laud-and-honour', 'christ-the-lord-is-risen-today', 'the-strife-is-oer', 'thine-be-the-glory', 'o-sacred-head-now-wounded', 'god-so-loved-the-world-stainer'];

    public function test_the_guide_links_every_part_of_each_piece_it_names(): void
    {
        $this->catalogue();
        $html = (string) $this->get('/guides/lent-and-easter-songs-for-choir')->assertOk()->getContent();

        foreach (self::SONGS as $song) {
            foreach (['soprano', 'alto', 'tenor', 'bass'] as $part) {
                $this->assertStringContainsString('href="/songs/'.$song.'/'.$part.'"', $html, $song.' '.$part);
            }
        }
        $this->assertStringContainsString('When is Easter 2027?', $html);
        $this->assertStringContainsString('"@type":"FAQPage"', $html);
        $this->assertStringContainsString('href="/guides/lent-and-easter-songs-for-choir"', (string) $this->get('/guides')->getContent());
    }

    public function test_the_spanish_guide_has_its_own_words_and_the_same_parts(): void
    {
        $this->catalogue();
        $html = (string) $this->get('/es/guides/lent-and-easter-songs-for-choir')->assertOk()->getContent();

        $this->assertStringContainsString('¿Cuándo es la Pascua en 2027?', $html);
        foreach (self::SONGS as $song) {
            $this->assertStringContainsString('/songs/'.$song.'/bass"', $html, $song);
        }
    }
}
