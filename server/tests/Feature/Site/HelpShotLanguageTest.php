<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Support\Site\HelpGuide;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

/**
 * A page in another language shows that language's own app screens (web/icons/help/<lang>/, the help_shots flow with
 * SHOTS_LANG) where they're there, and the English ones where they aren't; English pages never change.
 */
final class HelpShotLanguageTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_language_with_its_own_screens_shows_them_and_falls_back_to_english_without(): void
    {
        $id = 'studio--overview';
        $english = HelpGuide::shot($id);
        $this->assertNotNull($english, "{$id} isn't shot: run the help_shots flow");

        // A made-up language ("zz") with this one screen of its own, copied from the English files for the test.
        $help = dirname(base_path()).'/web/icons/help';
        $own = $help.'/zz';
        try {
            File::ensureDirectoryExists($own);
            foreach (['', '-dark'] as $suffix) {
                foreach (['png', 'webp'] as $ext) {
                    File::copy("{$help}/{$id}{$suffix}.{$ext}", "{$own}/{$id}{$suffix}.{$ext}");
                }
            }

            app()->setLocale('zz');
            $shot = HelpGuide::shot($id);
            $this->assertNotNull($shot);
            $this->assertSame("/icons/help/zz/{$id}.png", $shot['light']['png']);
            $this->assertSame("/icons/help/zz/{$id}-dark.webp", $shot['dark']['webp']);
            // Its serious pair isn't there in zz: the light and dark pair stand alone, never mixed with English's.
            $this->assertArrayNotHasKey('serious', $shot);

            // A screen zz doesn't have: the English one.
            $this->assertSame('/icons/help/your-voice--note.png', HelpGuide::shot('your-voice--note')['light']['png'] ?? null);

            // English pages keep the English screens.
            app()->setLocale('en');
            $this->assertSame($english, HelpGuide::shot($id));
        } finally {
            app()->setLocale('en');
            File::deleteDirectory($own);
        }
    }

    public function test_the_spanish_guide_shows_the_spanish_screens_and_the_english_one_the_english(): void
    {
        $this->assertNotNull(HelpGuide::shot('settings--page'));
        $this->get('/es/help/settings')->assertOk()->assertSee('/icons/help/es/settings--page.png', false);
        $this->get('/help/settings')->assertOk()->assertSee('/icons/help/settings--page.png', false)->assertDontSee('/icons/help/es/', false);
    }
}
