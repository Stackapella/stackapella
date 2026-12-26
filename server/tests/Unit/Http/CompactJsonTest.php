<?php

declare(strict_types=1);

namespace Tests\Unit\Http;

use App\Support\Http\CompactJson;
use Illuminate\Support\Facades\File;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/** The courses, songs and words as the image serves them, without their indentation (.do/Dockerfile). */
final class CompactJsonTest extends TestCase
{
    private string $web;

    protected function setUp(): void
    {
        parent::setUp();
        $this->web = sys_get_temp_dir().'/stk-json-'.bin2hex(random_bytes(4));
        File::ensureDirectoryExists($this->web.'/course/plus');
        File::ensureDirectoryExists($this->web.'/js');
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->web);
        parent::tearDown();
    }

    /** @return array<string, array{string, string}> */
    public static function files(): array
    {
        return [
            'indentation goes' => ["{\n  \"a\": [1, 2.50],\n\t\"b\": {}\r\n}\n", '{"a":[1,2.50],"b":{}}'],
            'spaces in words stay' => ['{ "a": "one  two\\n \\" { b : 1 }", "é ": "\\\\" }', '{"a":"one  two\\n \\" { b : 1 }","é ":"\\\\"}'],
            'a key named twice stays so' => ['{ "a": 1, "a": 2 }', '{"a":1,"a":2}'],
            'a big number keeps its digits' => ['[ 123456789012345678901234567890, 1e3, -0.0 ]', '[123456789012345678901234567890,1e3,-0.0]'],
            'what is not JSON is as it was' => ["{ \"a\": 1, }\n", "{ \"a\": 1, }\n"],
            'nor one that never ends' => ['{ "a": "b ', '{ "a": "b '],
        ];
    }

    #[DataProvider('files')]
    public function test_only_the_spaces_between_values_go(string $json, string $expected): void
    {
        $this->assertSame($expected, CompactJson::of($json)['json']);
    }

    public function test_it_writes_the_data_folders_alone_and_names_what_it_leaves(): void
    {
        File::put($this->web.'/course/course.json', "{\n  \"id\": 1\n}\n");
        File::put($this->web.'/course/plus/bad.json', "{ \"id\": }\n");
        File::put($this->web.'/js/list.json', "{\n  \"id\": 1\n}\n");

        $said = CompactJson::make($this->web);

        $this->assertSame('{"id":1}', File::get($this->web.'/course/course.json'));
        $this->assertSame("{ \"id\": }\n", File::get($this->web.'/course/plus/bad.json'));
        $this->assertSame("{\n  \"id\": 1\n}\n", File::get($this->web.'/js/list.json'));
        $this->assertCount(2, $said);
        $this->assertSame('Served with its indentation: /course/plus/bad.json (it is not JSON)', $said[0]);
        $this->assertStringStartsWith('1 of 2 data files served without their indentation', $said[1]);
        $this->assertSame([], glob($this->web.'/course/*.part') ?: []);
    }

    public function test_the_build_runs_it_before_anything_is_hashed_or_compressed_and_never_fails_for_it(): void
    {
        $docker = (string) file_get_contents(base_path('../.do/Dockerfile'));
        $at = (int) strpos($docker, 'CompactJson::make("/app/web")');

        $this->assertGreaterThan(strpos($docker, 'content.sh fetch /app'), $at);
        $this->assertLessThan(strpos($docker, 'StaticVersions::nginxMap("/app/web")'), $at);
        $this->assertLessThan(strpos($docker, 'Precompressed::make("/app/web")'), $at);
        $this->assertSame(1, preg_match('/^RUN php .+CompactJson::make.+\\\\\n    \|\| echo "[^"]+"$/m', $docker));
    }
}
