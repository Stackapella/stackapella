<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Support\Sharing\Lettering;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class LetteringTest extends TestCase
{
    /**
     * @return array<string, array{string, string, string}> the words, in the plain type, on the paper
     */
    public static function words(): array
    {
        return [
            'English' => ["Grandma's song", "Grandma's song", "Grandma's song"],
            'Spanish' => ['¿Cuándo volverás, corazón?', '¿Cuándo volverás, corazón?', '¿Cuándo volverás, corazón?'],
            'Polish, which the paper lacks' => ['Kołysanka', 'Kołysanka', ''],
            'an accent typed apart' => ["Jose\u{0301}", 'José', 'José'],
            'an emoji and spaces' => [" For  Grandma \u{2764}\u{FE0F} ", 'For Grandma', 'For Grandma'],
            'a sign we have' => ['Joy™ 20°', 'Joy™ 20°', 'Joy™ 20°'],
            'only emoji' => ["\u{1F3B5}\u{1F3B6}", '', ''],
            'Hebrew' => ['שיר לסבתא', '', ''],
            'part in Hebrew, never half a name' => ['Noa נועה', '', ''],
            'Ukrainian' => ['Щедрик', '', ''],
            'Japanese' => ['さくら', '', ''],
            'nothing' => ['', '', ''],
        ];
    }

    #[DataProvider('words')]
    public function test_words_are_drawn_whole_or_not_at_all(string $words, string $plain, string $paper): void
    {
        $this->assertSame([$plain, $paper], [Lettering::drawable($words), Lettering::drawable($words, Lettering::ALEGREYA)]);
    }
}
