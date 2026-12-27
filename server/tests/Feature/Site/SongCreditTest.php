<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Actions\Templates\SyncOfficialTemplates;
use App\Support\Flags;
use App\Support\Pages\SongCredit;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * A full score says whose harmony it prints, as the song's credits do (js/song-credit.js has the same rule and cases):
 * "Arranged by Stackapella" only where the parts are ours.
 */
final class SongCreditTest extends TestCase
{
    use RefreshDatabase;

    /** @return iterable<string, array{string, string|null, bool}> */
    public static function credits(): iterable
    {
        yield 'ours' => ['Stackapella', 'Arranged by Stackapella', false];
        yield 'a draft of ours' => ['Stackapella (draft)', 'Arranged by Stackapella', false];
        yield 'ours on a printed harmony' => ["Stackapella, on Petrie's harmony", "Arranged by Stackapella, on Petrie's harmony", true];
        yield 'ours, described' => ["Stackapella's own four-part voicing on Franck's harmony", "Arrangement: Stackapella's own four-part voicing on Franck's harmony", true];
        yield 'a composer, adapted' => ['Philip P. Bliss (1876), adapted by Stackapella', 'Harmony: Philip P. Bliss (1876), adapted by Stackapella', true];
        yield 'a composer, as printed' => ["Mozart's own four voice parts (1791)", "Harmony: Mozart's own four voice parts (1791)", true];
        yield 'none' => ['', null, false];
    }

    #[DataProvider('credits')]
    public function test_the_credit_names_whose_harmony_it_is(string $credit, ?string $line, bool $edition): void
    {
        $data = ['credits' => ['arrangement' => $credit]];
        $this->assertSame($line, SongCredit::harmony($data));
        $this->assertStringContainsString($edition ? 'This edition: Stackapella (https://stackapella.com), CC BY-SA 4.0' : 'Arrangement: Stackapella (https://stackapella.com), CC BY-SA 4.0', SongCredit::rights($data));
    }

    public function test_a_short_place_says_ours_only_of_our_own_parts(): void
    {
        $says = static fn (string $credit, string $licence = 'original, written for Stackapella'): bool => SongCredit::isOurs(['credits' => ['arrangement' => $credit], 'licence' => ['arrangement' => $licence]]);

        $this->assertSame([true, true, true], [$says('Stackapella'), $says("Stackapella, on Petrie's harmony"), $says("Stackapella's own four-part voicing on Franck's harmony")]);
        $this->assertSame([false, false], [$says('Philip P. Bliss (1876), adapted by Stackapella'), $says('')]);
        // Somebody's own song, whatever they typed as its arranger.
        $this->assertSame([false, false], [$says('Stackapella', 'made in Stackapella by its creator'), $says('Stackapella', 'by someone else, as the sheet says')]);
    }

    public function test_a_full_score_prints_it_in_english_and_in_spanish(): void
    {
        config(['app.is_nexus' => true, 'app.coming_soon' => false]);
        app(SyncOfficialTemplates::class)->handle();
        app(Flags::class)->set('lang_es', 'on', null, 'Spanish checked');

        $this->get('/songs/amazing-grace')->assertOk()->assertSee('Arranged by Stackapella</span>', false);
        $this->get('/es/songs/amazing-grace')->assertOk()->assertSee('Arreglo de Stackapella</span>', false);
        $this->get('/songs/it-is-well')->assertOk()->assertSee('Harmony: Philip P. Bliss (1876), adapted by Stackapella</span>', false)->assertDontSee('Arranged by Stackapella</span>', false);
        $this->get('/es/songs/it-is-well')->assertOk()->assertSee('Armonía: Philip P. Bliss (1876), adaptado por Stackapella</span>', false)->assertSee('Esta edición: Stackapella');
    }
}
