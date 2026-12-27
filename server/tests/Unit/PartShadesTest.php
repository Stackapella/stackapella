<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Support\Sharing\PartShades;
use PHPUnit\Framework\TestCase;

/**
 * The server's part colors are the app's: the stored ones js/colors.js has, and the shades of its dark and its light theme.
 */
final class PartShadesTest extends TestCase
{
    public function test_the_shades_are_the_apps_own(): void
    {
        $web = dirname(__DIR__, 3).'/web';
        preg_match('/PART_COLORS = \[(.*?)\]/', (string) file_get_contents($web.'/js/colors.js'), $list);
        preg_match_all('/#[0-9a-f]{6}/', $list[1] ?? '', $stored);
        $this->assertCount(8, $stored[0]);

        foreach ($stored[0] as $i => $hex) {
            $this->assertSame($i + 1, PartShades::place($hex));
        }

        foreach (['graphite-dark' => PartShades::DARK, 'warm-light' => PartShades::LIGHT] as $theme => $shades) {
            preg_match('/:root\[data-theme="'.$theme.'"\] \{(.*?)\n\}/s', (string) file_get_contents($web.'/css/themes.css'), $block);
            preg_match_all('/--color-part-\d: (#[0-9a-f]{6})/', $block[1] ?? '', $its);
            $this->assertSame($its[1], $shades, $theme);
        }
    }

    public function test_a_color_that_is_not_a_parts_stays(): void
    {
        $this->assertSame([['color' => '#5a3ec8', 'name' => 'Tenor'], ['color' => '#e4a94b', 'name' => 'Old']], PartShades::on([['color' => '#4CCFB0', 'name' => 'Tenor'], ['color' => '#e4a94b', 'name' => 'Old']], light: true));
        $this->assertNull(PartShades::place('#e4a94b'));
    }
}
