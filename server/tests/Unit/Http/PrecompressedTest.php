<?php

declare(strict_types=1);

namespace Tests\Unit\Http;

use App\Support\Http\Precompressed;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

/**
 * The PWA's files compressed as the image is built (.do/Dockerfile), for nginx's gzip_static (.do/nginx.conf).
 */
final class PrecompressedTest extends TestCase
{
    private string $web;

    protected function setUp(): void
    {
        parent::setUp();
        $this->web = sys_get_temp_dir().'/stk-gzip-'.bin2hex(random_bytes(4));
        File::ensureDirectoryExists($this->web.'/js/views');
        File::put($this->web.'/sw.js', 'self.x = 1;');
        File::put($this->web.'/js/views/a.js', str_repeat('export const a = 1;', 50));
        File::put($this->web.'/js/sound.mp3', 'sound');
        touch($this->web.'/js/views/a.js', 1_700_000_000);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->web);
        parent::tearDown();
    }

    public function test_every_text_file_has_its_own_bytes_and_date_and_nothing_else_is_compressed(): void
    {
        $this->assertCount(2, Precompressed::stale($this->web), 'none made yet');
        $this->assertSame(2, Precompressed::make($this->web));
        $this->assertSame([], Precompressed::stale($this->web));

        $packed = $this->web.'/js/views/a.js.gz';
        $this->assertSame(File::get($this->web.'/js/views/a.js'), gzdecode(File::get($packed)));
        $this->assertSame(1_700_000_000, filemtime($packed));
        $this->assertFileDoesNotExist($this->web.'/js/sound.mp3.gz');
    }

    public function test_a_file_changed_after_its_gz_was_made_is_found_even_with_the_same_date(): void
    {
        Precompressed::make($this->web);
        File::put($this->web.'/js/views/a.js', 'export const a = 2;');
        touch($this->web.'/js/views/a.js', 1_700_000_000);
        $this->assertSame([$this->web.'/js/views/a.js'], Precompressed::stale($this->web));

        Precompressed::make($this->web);
        touch($this->web.'/js/views/a.js', 1_700_000_100);
        $this->assertSame([$this->web.'/js/views/a.js'], Precompressed::stale($this->web), 'another date');

        Precompressed::make($this->web);
        File::delete($this->web.'/sw.js');
        $this->assertSame([$this->web.'/sw.js.gz'], Precompressed::stale($this->web), 'its file is gone');
    }

    public function test_the_build_compresses_last_checks_it_and_nginx_sends_what_it_made(): void
    {
        $nginx = (string) file_get_contents(base_path('../.do/nginx.conf'));
        $docker = (string) file_get_contents(base_path('../.do/Dockerfile'));

        $this->assertStringContainsString('gzip_static on;', $nginx);

        $at = strpos($docker, 'Precompressed::make("/app/web")');
        $this->assertNotFalse($at);
        $after = substr($docker, $at);
        $this->assertStringContainsString('Precompressed::stale("/app/web")', $after);
        $this->assertStringContainsString('exit(1)', $after);
        // Nothing is copied or run after it, so nothing can change a file under its .gz.
        $this->assertDoesNotMatchRegularExpression('/^(COPY|ADD|RUN)\b/m', $after);
    }

    public function test_it_compresses_the_kinds_nginx_does(): void
    {
        $nginx = (string) file_get_contents(base_path('../.do/nginx.conf'));
        $this->assertSame(1, preg_match('/^\s*gzip_types ([^;]+);/m', $nginx, $types));
        $this->assertSame(['text/css', 'text/javascript', 'application/javascript', 'application/json', 'application/manifest+json', 'image/svg+xml', 'font/ttf'], explode(' ', $types[1]), 'a kind added there is added to Precompressed::KINDS');
    }
}
