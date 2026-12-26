<?php

declare(strict_types=1);

namespace Tests\Unit\Http;

use App\Support\Http\CommentFree;
use App\Support\Http\ScriptComments;
use App\Support\Http\ScriptReadings;
use App\Support\Site\AppPrefetch;
use Illuminate\Support\Facades\File;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * The PWA's scripts as the image serves them, without their comments (.do/Dockerfile). Every real script's comments are put to
 * a browser's own parser in web/tests/comment-free.test.js.
 */
final class CommentFreeTest extends TestCase
{
    private string $web;

    protected function setUp(): void
    {
        parent::setUp();
        $this->web = sys_get_temp_dir().'/stk-comments-'.bin2hex(random_bytes(4));

        foreach (['/js/views', '/engine', '/course', '/tests'] as $folder) {
            File::ensureDirectoryExists($this->web.$folder);
        }
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->web);
        parent::tearDown();
    }

    /** @return array<string, array{string, string}> */
    public static function scripts(): array
    {
        return [
            'a line' => ["// one\nconst a = 1; // two\n", "\nconst a = 1;\n"],
            'a block keeps its lines' => ["/**\n * one\n */\nconst a = 1;", "\n\n\nconst a = 1;"],
            'code after one keeps its column' => ['f(/* é𝄞 */ 1);', 'f(          1);'],
            'and after a block\'s last line' => ["f(1, /* a\n  b */ 2);", "f(1,\n       2);"],
            'strings' => ['a("http://x", \'/* b */\', "\\"// c");', 'a("http://x", \'/* b */\', "\\"// c");'],
            'templates' => ['a = `// ${b /* c */ + `/* ${d} */`} // e`; // f', 'a = `// ${b         + `/* ${d} */`} // e`;'],
            'regular expressions' => ['a = /[/*]\\/\\//.test(b); // c', 'a = /[/*]\\/\\//.test(b);'],
            'one after an if, which the two read differently' => ['if (a) /[//]b/.test(c); // d', 'if (a) /[//]b/.test(c); // d'],
            'divisions' => ['a = (b + c) / 2; // (d) / e', 'a = (b + c) / 2;'],
            'a property named as a keyword, which they do too' => ['a = b.return / 2; // c / d', 'a = b.return / 2; // c / d'],
        ];
    }

    #[DataProvider('scripts')]
    public function test_only_comments_go_and_a_script_it_is_not_sure_of_stays(string $code, string $expected): void
    {
        $made = CommentFree::of($code);

        $this->assertSame($expected, $made['code']);
        $this->assertSame(substr_count($code, "\n"), substr_count($made['code'], "\n"));
        $this->assertSame($made['doubt'] !== null || $made['gone'] === [], $made['code'] === $code);
    }

    /** @return array<string, array{string}> */
    public static function notices(): array
    {
        return [
            'a licence' => ["// The signs are from Bravura, under the SIL Open Font License 1.1:\n// a subset."],
            'a copyright on its second line' => ["// The signs' outlines.\n// Copyright (c) 2015 Somebody."],
            'a banner' => ['/*! tool v1 */'],
            'an SPDX line' => ['// SPDX-License-Identifier: MIT'],
            '@license' => ["/**\n * @license\n */"],
            '@preserve' => ['/* @preserve */'],
            'a source address' => ['//# sourceURL=a.js'],
        ];
    }

    #[DataProvider('notices')]
    public function test_a_notice_stays_with_its_other_lines(string $notice): void
    {
        $this->assertSame("{$notice}\n\n\nconst a = 1;\n", CommentFree::of("{$notice}\n\n// ours\nconst a = 1;\n")['code']);
    }

    /** @return array<string, array{string, string}> a script, and a piece of it that is no comment */
    public static function mistakes(): array
    {
        return [
            'in a string' => ["a = 'http://b';\n", "//b';"],
            'in a template' => ["a = `b // c`;\n", '// c`;'],
            'in a regular expression' => ["a = /[//]/;\n", '//]/;'],
            'more than a comment' => ["a = 1; /* b */ c = 2; /* d */\n", '/* b */ c = 2; /* d */'],
            'less than one' => ["a = 1; // b // c\n", '// c'],
        ];
    }

    #[DataProvider('mistakes')]
    public function test_the_second_reading_catches_what_the_first_got_wrong(string $code, string $piece): void
    {
        $at = (int) strpos($code, $piece);
        $gone = [[$at, $at + strlen($piece)]];

        $this->assertNotNull(CommentFree::doubt($code, str_replace($piece, '', $code), $gone));
    }

    public function test_the_second_reading_catches_a_change_that_no_comment_explains(): void
    {
        $code = "return a // b\nc;";
        $gone = ScriptComments::in($code) ?? [];

        $this->assertSame([[9, 13]], $gone);
        $this->assertNull(CommentFree::doubt($code, "return a\nc;", $gone));
        $this->assertNotNull(CommentFree::doubt($code, 'return a c;', $gone), 'a line that ended there');
        $this->assertNotNull(CommentFree::doubt($code, "return ab\nc;", $gone), 'another word');
        $this->assertNotNull(CommentFree::doubt($code, "return a\n\nc;", $gone), 'a line more');
        $this->assertNotNull(CommentFree::doubt($code, "return a\n(c;", $gone), 'a bracket that never closes');
    }

    public function test_it_trusts_only_the_comments_that_every_reading_has(): void
    {
        // After "}" the slash could divide or start a regular expression: the last comment is one only if it divides.
        $code = "a = {} / b; // c / d\n";

        $this->assertSame([[12, 20]], ScriptComments::in($code));
        $this->assertSame([], ScriptReadings::of($code)['comments'] ?? null);
        $this->assertSame($code, CommentFree::of($code)['code']);
        $this->assertStringContainsString('the two readings differ at line 1', (string) CommentFree::of($code)['doubt']);
    }

    public function test_a_script_it_cannot_read_is_served_as_it_is_and_named_and_the_rest_go_on(): void
    {
        File::put($this->web.'/sw.js', "// ours\nself.a = 1;\n");
        File::put($this->web.'/js/views/a.js', "// ours\nexport const a = 1;\n");
        File::put($this->web.'/js/broken.js', "// ours\nconst a = 'never ends;\n");
        File::put($this->web.'/js/other-lines.js', "// ours\r\nconst a = 1;\r\n");
        File::put($this->web.'/engine/worklet.js', "/* ours */\nregisterProcessor('a', A);\n");
        File::put($this->web.'/js/preload.js', "// preload_list.py: begin\n'/js/a.js',\n// preload_list.py: end\n");
        File::put($this->web.'/course/not-ours.js', "// not served\n");
        File::put($this->web.'/js/list.json', '{ "a": "// b" }');

        $said = CommentFree::make($this->web);

        $this->assertCount(3, $said);
        $this->assertStringStartsWith('Served with its comments: /js/broken.js (', $said[0]);
        $this->assertStringStartsWith('Served with its comments: /js/other-lines.js (', $said[1]);
        $this->assertStringStartsWith('3 of 5 scripts served without their comments', $said[2]);
        $this->assertSame("\nself.a = 1;\n", File::get($this->web.'/sw.js'));
        $this->assertSame("\nexport const a = 1;\n", File::get($this->web.'/js/views/a.js'));
        $this->assertSame("\nregisterProcessor('a', A);\n", File::get($this->web.'/engine/worklet.js'));
        $this->assertSame("// ours\nconst a = 'never ends;\n", File::get($this->web.'/js/broken.js'));
        $this->assertStringContainsString("// preload_list.py: begin\n", File::get($this->web.'/js/preload.js'));
        $this->assertSame("// not served\n", File::get($this->web.'/course/not-ours.js'));
        $this->assertSame([], glob($this->web.'/js/*.part') ?: []);
    }

    public function test_the_app_s_prefetch_lists_are_still_there_after_the_step(): void
    {
        $this->assertSame(['/js/preload.js'], CommentFree::AS_IT_IS);
        $this->assertArrayNotHasKey('/js/preload.js', CommentFree::files(base_path('../web')));

        // The lists are read by their markers from the very file that stays, and each has the app's modules.
        foreach ([AppPrefetch::landing(), AppPrefetch::song()] as $list) {
            $this->assertStringContainsString('vue.esm-browser.prod.js', $list[0]);
            $this->assertGreaterThan(20, count($list));
        }
    }

    public function test_the_build_runs_it_before_anything_is_hashed_or_compressed_and_never_fails_for_it(): void
    {
        $docker = (string) file_get_contents(base_path('../.do/Dockerfile'));
        $at = (int) strpos($docker, 'CommentFree::make("/app/web")');

        $this->assertGreaterThan(strpos($docker, 'COPY web/ /app/web/'), $at);
        $this->assertLessThan(strpos($docker, 'StaticVersions::nginxMap("/app/web")'), $at);
        $this->assertLessThan(strpos($docker, 'Precompressed::make("/app/web")'), $at);
        $this->assertSame(1, preg_match('/^ARG SCRIPT_COMMENTS=remove\nRUN if \[ "\$SCRIPT_COMMENTS" = keep \]; then echo .+?; else \\\\\n.+?\\\\\n    \|\| echo "[^"]+"; fi$/ms', $docker));
    }
}
