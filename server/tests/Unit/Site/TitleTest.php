<?php

declare(strict_types=1);

namespace Tests\Unit\Site;

use App\Support\Site\Title;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/** A painted page's title with its last thought in red (App\Support\Site\Title): the same words, one phrase marked. */
final class TitleTest extends TestCase
{
    /** @return array<string, array{string, ?string, string}> */
    public static function titles(): array
    {
        return [
            'after a colon' => ['How to sing harmony: 7 exercises for beginners', null, 'How to sing harmony: <em>7 exercises for beginners</em>'],
            'the second sentence' => ['Learning is free. Plus is for what you make.', null, 'Learning is free. <em>Plus is for what you make.</em>'],
            'after a comma' => ['The difference, in short', null, 'The difference, <em>in short</em>'],
            'nothing to mark' => ['Questions', null, 'Questions'],
            'a phrase named' => ['Words on this page', 'on this page', 'Words <em>on this page</em>'],
            'a phrase that is not there' => ['Words here', 'on this page', 'Words here'],
            'escaped' => ['You & me, <b>now</b>', null, 'You &amp; me, <em>&lt;b&gt;now&lt;/b&gt;</em>'],
        ];
    }

    #[DataProvider('titles')]
    public function test_one_phrase_is_marked_and_the_words_stay(string $title, ?string $red, string $html): void
    {
        $shown = (string) Title::red($title, $red);

        $this->assertSame($html, $shown);
        $this->assertSame($title, html_entity_decode(strip_tags($shown), ENT_QUOTES));
        if ($shown !== e($title)) {
            $this->assertStringContainsString('<em class="pp-row">', (string) Title::red($title, $red, row: true));
        }
    }

    public function test_a_title_in_its_two_halves(): void
    {
        $this->assertSame(['Your first voice is the hardest.', "Let's find it together."], Title::split("Your first voice is the hardest. Let's find it together."));
        $this->assertSame(['Questions', ''], Title::split('Questions'));
    }
}
