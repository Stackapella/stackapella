<?php

declare(strict_types=1);

namespace Tests\Feature\Site;

use App\Support\Flags;
use App\Support\Site\HelpGuide;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Lang;
use Tests\TestCase;

/**
 * Play along's help page (/help/play-along, docs/play-along-plan.md item 8): listed, searched and found only while
 * play_along is on, in the Learn group, and every label it bolds is the app's own, in English and Spanish.
 */
final class PlayAlongHelpTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_page_is_there_only_while_play_along_is_on(): void
    {
        $title = (string) __('pages.help.pages.play-along.title');

        $this->assertNotContains('play-along', HelpGuide::slugs());
        $this->get('/help/play-along')->assertNotFound();
        $this->assertStringNotContainsString($title, implode(' ', array_column(HelpGuide::searchIndex(), 'text')));

        app(Flags::class)->set('play_along', 'on', null, 'Play along');
        $this->assertContains('play-along', HelpGuide::slugs());
        $this->get('/help/play-along')->assertOk()->assertSee('<h1', false)->assertSee($title);
        $this->get('/help')->assertOk()->assertSee('href="/help/play-along"', false);
    }

    public function test_every_label_it_names_is_the_apps_own_in_english_and_spanish(): void
    {
        foreach (['en', 'es'] as $locale) {
            $app = json_decode((string) file_get_contents(dirname(base_path()).'/web/locales/'.$locale.'.json'), true, flags: JSON_THROW_ON_ERROR);
            $words = [];
            array_walk_recursive($app, function (mixed $value) use (&$words): void {
                if (is_string($value)) {
                    $words[] = $value;
                }
            });
            app()->setLocale($locale);
            preg_match_all('/\*\*(.+?)\*\*/u', (string) json_encode(Lang::get('pages.help.pages.play-along'), JSON_UNESCAPED_UNICODE), $found);
            $this->assertNotEmpty($found[1]);
            foreach (array_unique($found[1]) as $label) {
                $this->assertContains(stripslashes($label), $words, "/help/play-along names **{$label}** in {$locale}, which the app doesn't say");
            }
        }
    }
}
