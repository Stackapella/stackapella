<?php

declare(strict_types=1);

namespace Tests\Unit\Templates;

use App\Support\Templates\TemplateRules;
use PHPUnit\Framework\TestCase;

/**
 * The printed bar numbers (`barNumbers`, contract/schemas/template.json) checked as the app's song check does: on a
 * whole bar's line from the pickup on, through metre changes, never lower than the one before.
 */
final class BarNumberRulesTest extends TestCase
{
    /**
     * @param  list<mixed>|mixed  $marks
     * @param  list<array<string, mixed>>|null  $meters
     * @return list<string>
     */
    private function problems(mixed $marks, float $pickup = 0, ?array $meters = null): array
    {
        return TemplateRules::barNumberProblems(['timeSignature' => '4/4', 'pickupBeats' => $pickup, 'barNumbers' => $marks, ...($meters !== null ? ['meters' => $meters] : [])]);
    }

    public function test_good_marks_pass_and_none_is_fine(): void
    {
        $this->assertSame([], TemplateRules::barNumberProblems(['timeSignature' => '4/4', 'pickupBeats' => 0]));
        $this->assertSame([], $this->problems([['beat' => 0, 'bar' => 7]]));
        $this->assertSame([], $this->problems([['beat' => 1, 'bar' => 7], ['beat' => 13, 'bar' => 20]], pickup: 1));
        // Through a change to 3/4 at beat 8: bar lines at 8, 11, 14, then 4/4 again at 14.
        $meters = [['beat' => 8, 'timeSignature' => '3/4'], ['beat' => 14, 'timeSignature' => '4/4']];
        $this->assertSame([], $this->problems([['beat' => 11, 'bar' => 4], ['beat' => 18, 'bar' => 9]], meters: $meters));
        $this->assertNotSame([], $this->problems([['beat' => 12, 'bar' => 4]], meters: $meters));
    }

    public function test_bad_marks_are_refused(): void
    {
        $this->assertSame(['barNumbers must be a list, or left out'], $this->problems([]));
        $this->assertSame(['barNumbers[0]: beat must be on a bar line, from the first whole bar'], $this->problems([['beat' => 2, 'bar' => 7]]));
        $this->assertSame(['barNumbers[0]: beat must be on a bar line, from the first whole bar'], $this->problems([['beat' => 0, 'bar' => 7]], pickup: 1));
        $this->assertSame(['barNumbers[0]: bar must be a whole number from 1'], $this->problems([['beat' => 0, 'bar' => 0]]));
        $order = ['barNumbers[1]: must come after the one before it, with the same bar or a higher one'];
        $this->assertSame($order, $this->problems([['beat' => 4, 'bar' => 7], ['beat' => 0, 'bar' => 9]]));
        $this->assertSame($order, $this->problems([['beat' => 0, 'bar' => 7], ['beat' => 4, 'bar' => 6]]));
        $this->assertSame($order, $this->problems([['beat' => 4, 'bar' => 7], ['beat' => 4, 'bar' => 7]]));
    }

    /** Slow printed bars written as two or four of ours (Handel's Since by Man Came Death): each shows the same number. */
    public function test_a_printed_bar_may_be_several_of_ours(): void
    {
        $marks = array_map(
            static fn (int $i, int $bar): array => ['beat' => $i * 3, 'bar' => $bar],
            range(0, 14),
            [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 6, 6, 7],
        );
        $slow = ['timeSignature' => '3/4', 'pickupBeats' => 0, 'meters' => [['beat' => 42, 'timeSignature' => '4/4']]];

        $this->assertSame([], TemplateRules::barNumberProblems([...$slow, 'barNumbers' => $marks]));
        $marks[13]['bar'] = 5;
        $this->assertSame(['barNumbers[13]: must come after the one before it, with the same bar or a higher one'], TemplateRules::barNumberProblems([...$slow, 'barNumbers' => $marks]));
    }

    public function test_aliases_and_verified_are_checked(): void
    {
        $this->assertSame([], TemplateRules::aliasProblems(['aliases' => ['O Haupt voll Blut und Wunden']]));
        $this->assertSame([], TemplateRules::aliasProblems([]));
        $this->assertNotSame([], TemplateRules::aliasProblems(['aliases' => []]));
        $this->assertNotSame([], TemplateRules::aliasProblems(['aliases' => ['Wie lieblich', 'wie lieblich']]));
        $this->assertNotSame([], TemplateRules::aliasProblems(['aliases' => [str_repeat('a', 201)]]));
        $this->assertNotSame([], TemplateRules::aliasProblems(['aliases' => array_fill(0, 21, 'x')]));
        $this->assertSame([], TemplateRules::verifiedProblems(['verified' => ['date' => '2026-12-10', 'source' => 'Novello vocal score (1902)']]));
        $this->assertNotSame([], TemplateRules::verifiedProblems(['verified' => ['date' => '2026-02-30', 'source' => 'Novello']]));
        $this->assertNotSame([], TemplateRules::verifiedProblems(['verified' => ['date' => '2026-12-10', 'source' => '']]));
    }
}
