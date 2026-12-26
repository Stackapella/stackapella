<?php

declare(strict_types=1);

namespace Tests\Unit\Pages;

use Illuminate\Support\Facades\File;
use Tests\TestCase;

/**
 * A tap before a page's scripts are up is made again for them (web/js/public/early-press.js). A browser lets sound start only inside the tap
 * itself, so a button that sounds must say so where it's drawn: `data-play` (its words) or `data-sounds`.
 */
final class EarlyPressTest extends TestCase
{
    public function test_a_public_button_that_sounds_says_so(): void
    {
        $silent = [];
        $sounding = 0;
        foreach (['components', 'pages', 'public', 'site'] as $folder) {
            foreach (File::allFiles(resource_path('views/'.$folder)) as $view) {
                preg_match_all('#<button type="button".*#', $view->getContents(), $buttons);
                foreach ($buttons[0] as $button) {
                    // Named for what it does (data-label-play and data-says-play are only its words); the home's own Play (data-lnf-play) has a
                    // rule of its own, and a hidden one can't be tapped.
                    if (preg_match('#\sdata-(?!lnf-|label-|says-)[a-z]+-(?:play|hear|hear-do|hear-alone)[\s=>]|\sdata-(?:hear-alone|demo-start)[\s=>]#', $button) !== 1
                        || preg_match('#\shidden[\s>]|class="hidden\s#', $button) === 1) {
                        continue;
                    }
                    $sounding++;
                    if (preg_match('#\sdata-(?:play|sounds)[\s=>]#', $button) !== 1) {
                        $silent[] = $view->getRelativePathname().': '.mb_substr($button, 0, 120);
                    }
                }
            }
        }

        $this->assertGreaterThan(50, $sounding);
        $this->assertSame([], $silent);
    }
}
