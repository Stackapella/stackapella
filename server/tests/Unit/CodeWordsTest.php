<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Support\Site\CodeWords;
use Tests\TestCase;

/** Self-host's lines with their commands, settings and paths set as code, the rest escaped (Hillel's 2026-12 design). */
final class CodeWordsTest extends TestCase
{
    public function test_commands_settings_files_and_paths_are_code_and_the_words_around_them_are_not(): void
    {
        $this->assertSame(
            'Run <code translate="no">php artisan app:doctor</code>: every check. Copy <code translate="no">.env.example</code> to <code translate="no">.env</code>, set <code translate="no">APP_URL</code> and <code translate="no">SELF_HOSTED=true</code>, point it at <code translate="no">server/public</code> and <code translate="no">web/</code>.',
            (string) CodeWords::mark('Run php artisan app:doctor: every check. Copy .env.example to .env, set APP_URL and SELF_HOSTED=true, point it at server/public and web/.'),
        );
        $this->assertSame('<code translate="no">php artisan migrate --force</code> and <code translate="no">composer install --no-dev</code>', (string) CodeWords::mark('php artisan migrate --force and composer install --no-dev'));
        // Plain capitals, and anything else, stay words; the line is escaped first.
        $this->assertSame('HTTPS, MP3 and CC0 &lt;b&gt;', (string) CodeWords::mark('HTTPS, MP3 and CC0 <b>'));
    }
}
