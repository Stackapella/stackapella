<?php

declare(strict_types=1);

namespace App\Support\Site;

use App\Support\Http\StaticVersions;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;
use Throwable;

/**
 * A public page's stylesheet, only the rules its page family can use (docs/css-split-plan.md, step 4). css/site.css is
 * every public page's rules, render-blocking; a family (the songs, the
 * tools, the reference pages, the courses, the rest) uses about half. (The home page is its own document with its own
 * sheet, css/landing.css: no family's.) The layout links
 * /site-css/<family>.css?v=<version> (Public\SiteCssController):
 * the whole sheet less every rule none of whose selectors could match with the classes the family can show, in the
 * sheet's own order, each in its @media. Nothing that could match is left out and nothing moves, so a page looks exactly
 * as with the whole sheet.
 *
 * What a family can show: the classes of every page of it as rendered (server/resources/site-css-families.json, written
 * by web/tool/site_families.py from a running site), every word of the site's chrome (the layout, the header and the
 * footer, and the site components they use: what they show only now and then, as the language switcher), and every word
 * of the JS the public pages load, followed through its imports (a module can write any class; a word ending in "-"
 * before a template's ${} or a quote is a prefix). A selector needs a class only outside :not(), :is() and :where() and
 * outside an attribute selector. It also needs its ids and its data- attributes (2026-12-26): `#app` is the app's own page's, and an
 * attribute that no view, no server class and no public JS names (`data-plan-grid`) is only ever the app's. The rules for fonts
 * and custom properties stay, and so do the @keyframes a rule left in the sheet, a view or the JS names.
 *
 * The safety: a page that shows a class some selector needs and its family's manifest lacks (a new collection's tone, a
 * page added since the manifest was written) gets the whole site.css, as before; tests/Feature/Site/SiteCssPagesTest fails
 * on it, naming the command that writes the manifest again. So a stale manifest costs bytes, never looks.
 */
final class SiteCss
{
    public const WHOLE = '/css/site.css';

    /** Each family, and the first segments of the paths it serves (a language's /es/ left off); any other page is info. */
    public const FAMILIES = [
        'songs' => ['songs', 'songbook'],
        'tools' => ['tools', 'warmups'],
        'reference' => ['intervals', 'chords', 'voice-types', 'note-frequencies'],
        'courses' => ['courses'],
        'info' => [],
    ];

    public const MANIFEST = 'site-css-families.json';

    private const BLOCKS = ['@media', '@supports', '@container', '@layer'];

    /** The stylesheets no page links beside a family's: the one cut here, the app's, and the file they are built from. */
    private const NOT_BESIDE = ['site.css', 'app.css', 'input.css', 'painted.css'];

    /** The ids only the app's own document has (web/index.html): no public page shows them. */
    private const APP_IDS = ['app'];

    /** What a page's markup names as a class: every word of each class="..." or class='...'. */
    private const CLASS_ATTR = '/(?<=\s)class=(?:"([^"]*)"|\'([^\']*)\')/';

    /** @var array<string, array{styled: array<string, true>, words: array<string, true>, absent: array<string, true>, frames: array<string, true>, hash: string}> */
    private static array $known = [];

    /** @var array<string, string> */
    private static array $versions = [];

    /** @var array<string, string> */
    private static array $newest = [];

    /** @var array<string, string> the sheet's hash, once a request */
    private static array $sheets = [];

    /** @var array<string, array<string, array<string, true>>> */
    private static array $manifest = [];

    /** The family of a public page's path ("/es/songs/x" is songs). */
    public static function family(string $path): string
    {
        $segments = explode('/', trim($path, '/'));

        if (count($segments) > 1 && array_key_exists($segments[0], (array) config('languages.site'))) {
            array_shift($segments);
        }

        foreach (self::FAMILIES as $family => $firsts) {
            if (in_array($segments[0], $firsts, true)) {
                return $family;
            }
        }

        return 'info';
    }

    /**
     * The page's stylesheet: its family's when every class the page shows is one its family can, else (or if anything
     * fails) the whole site.css.
     */
    public static function url(string $webPath, string $path, string $html): string
    {
        $whole = StaticVersions::url($webPath, self::WHOLE);

        try {
            $family = self::family($path);
            $version = self::version($webPath);

            if ($version === '' || self::missing($webPath, $family, $html) !== []) {
                return $whole;
            }

            return '/site-css/'.$family.'.css?v='.$version;
        } catch (Throwable $error) {
            report($error);

            return $whole;
        }
    }

    /**
     * The classes and data- attributes the page's markup shows that its family can't (none: its family's sheet serves it exactly).
     *
     * @return list<string>
     */
    public static function missing(string $webPath, string $family, string $html): array
    {
        $manifest = self::manifest()[$family] ?? [];
        $known = self::known($webPath);

        // A class no selector needs can't change what the page looks like, whatever sheet it gets.
        $classes = array_filter(self::shown($html), static fn (string $class): bool => isset($known['styled'][$class]) && ! isset($manifest[$class]) && ! isset($known['words'][$class]));
        // A data- attribute no view names (one put together in a view: data-{{ $x }}), whose rules the sheets left out.
        preg_match_all('/\s(data-[a-z0-9-]+)/', $html, $m);

        return [...array_values($classes), ...array_values(array_filter(array_unique($m[1]), static fn (string $name): bool => isset($known['absent'][$name])))];
    }

    /**
     * Every class the markup names, each once.
     *
     * @return list<string>
     */
    public static function shown(string $html): array
    {
        preg_match_all(self::CLASS_ATTR, $html, $m);
        $words = preg_split('/\s+/', implode(' ', [...$m[1], ...$m[2]]), -1, PREG_SPLIT_NO_EMPTY);

        return array_values(array_unique(array_map(static fn (string $w): string => html_entity_decode($w, ENT_QUOTES | ENT_HTML5), $words === false ? [] : $words)));
    }

    /**
     * The version a family's sheet is asked for with: the whole sheet's, the manifest's and what the layout and the public
     * JS can show ('' when the sheet is missing).
     */
    public static function version(string $webPath): string
    {
        $site = StaticVersions::of($webPath, self::WHOLE);

        if ($site === '') {
            return '';
        }

        return self::$versions[$site] ??= substr(hash('xxh128', $site.self::fingerprint().self::known($webPath)['hash']), 0, 12);
    }

    /** The family's sheet: site.css less the rules it can't use, in its order. */
    public static function sheet(string $webPath, string $family): string
    {
        $path = rtrim($webPath, '/').self::WHOLE;
        $css = is_file($path) ? (string) file_get_contents($path) : '';
        $classes = self::manifest()[$family] ?? [];
        $known = self::known($webPath);
        $can = static fn (string $class): bool => isset($classes[$class]) || isset($known['words'][$class]);
        $has = static fn (string $name): bool => str_starts_with($name, '#') ? ! in_array(substr($name, 1), self::APP_IDS, true) : ! isset($known['absent'][$name]);

        return self::moving(self::cut((string) preg_replace('#/\*.*?\*/#s', '', $css), $can, $has), $known['frames']);
    }

    /** The manifest's content, hashed (part of the sheets' version). */
    public static function fingerprint(): string
    {
        $path = resource_path(self::MANIFEST);

        return is_file($path) ? (string) hash_file('xxh128', $path) : '';
    }

    /**
     * Each family's classes, from the manifest.
     *
     * @return array<string, array<string, true>>
     */
    public static function manifest(): array
    {
        $path = resource_path(self::MANIFEST);
        $key = is_file($path) ? $path.'@'.filemtime($path) : '';

        if (! isset(self::$manifest[$key])) {
            $data = $key === '' ? [] : json_decode((string) file_get_contents($path), true, 8, JSON_THROW_ON_ERROR);
            $families = is_array($data) && is_array($data['families'] ?? null) ? $data['families'] : [];
            $out = [];

            foreach ($families as $family => $classes) {
                $out[(string) $family] = array_fill_keys(array_map('strval', (array) $classes), true);
            }

            self::$manifest[$key] = $out;
        }

        return self::$manifest[$key];
    }

    /**
     * The classes a selector needs: those outside :not(), :is() and :where() and outside an attribute selector, unescaped.
     *
     * @return list<string>
     */
    public static function required(string $selector): array
    {
        $out = [];
        $n = strlen($selector);

        for ($i = 0; $i < $n; $i++) {
            $c = $selector[$i];

            if ($c === '\\') {
                $i++;
            } elseif ($c === '[') {
                $i = self::closing($selector, $i, '[', ']');
            } elseif ($c === ':' && preg_match('/\G:(?:not|is|where)\(/', $selector, $m, 0, $i) === 1) {
                $i = self::closing($selector, $i + strlen($m[0]) - 1, '(', ')');
            } elseif ($c === '.') {
                $name = '';

                for ($i++; $i < $n; $i++) {
                    $d = $selector[$i];

                    if ($d === '\\' && preg_match('/\G\\\\([0-9a-fA-F]{1,6}) ?/', $selector, $hex, 0, $i) === 1) {
                        $name .= mb_chr((int) hexdec($hex[1]));
                        $i += strlen($hex[0]) - 1;
                    } elseif ($d === '\\' && $i + 1 < $n) {
                        $name .= $selector[++$i];
                    } elseif (preg_match('/[A-Za-z0-9_-]/', $d) === 1 || ord($d) >= 0x80) {
                        $name .= $d;
                    } else {
                        break;
                    }
                }

                $i--;
                $out[] = $name;
            }
        }

        return $out;
    }

    /**
     * The ids (`#app`) and the data- attributes a selector needs, by required()'s rule: outside :not(), :is() and :where().
     *
     * @return list<string>
     */
    public static function marks(string $selector): array
    {
        $out = [];
        $n = strlen($selector);

        for ($i = 0; $i < $n; $i++) {
            $c = $selector[$i];

            if ($c === '\\') {
                $i++;
            } elseif ($c === '[') {
                if (preg_match('/\G\[\s*(data-[A-Za-z0-9_-]+)/', $selector, $m, 0, $i) === 1) {
                    $out[] = $m[1];
                }

                $i = self::closing($selector, $i, '[', ']');
            } elseif ($c === ':' && preg_match('/\G:(?:not|is|where)\(/', $selector, $m, 0, $i) === 1) {
                $i = self::closing($selector, $i + strlen($m[0]) - 1, '(', ')');
            } elseif ($c === '#' && preg_match('/\G#[A-Za-z_][A-Za-z0-9_-]*/', $selector, $m, 0, $i) === 1) {
                $out[] = $m[0];
                $i += strlen($m[0]) - 1;
            }
        }

        return $out;
    }

    /**
     * A sheet less the @keyframes nothing left can start: no rule of the sheet names them, and no view or script does (`$named`).
     *
     * @param  array<string, true>  $named
     */
    public static function moving(string $css, array $named): string
    {
        $rules = '';
        $statements = self::statements($css);

        foreach ($statements as $statement) {
            $rules .= preg_match('/^\s*@(?:-webkit-)?keyframes\s/', $statement) === 1 ? '' : $statement;
        }

        preg_match_all('/[A-Za-z_][A-Za-z0-9_-]*/', $rules, $m);
        $used = array_fill_keys($m[0], true);

        return implode('', array_filter($statements, static fn (string $statement): bool => preg_match('/^\s*@(?:-webkit-)?keyframes\s+([A-Za-z0-9_-]+)/', $statement, $m) !== 1 || isset($used[$m[1]]) || isset($named[$m[1]])));
    }

    /**
     * What the site's chrome (the layout, its header and footer) and the public JS can show, by this build: the classes
     * the sheet's selectors need (`styled`), and of them those the chrome and the JS name (`words`), a word or a prefix
     * a template or a joined string builds a class from ("s-tone-" before ${...}). And the data- attributes the selectors need
     * that no view, no server class and no public JS names (`absent`), and the @keyframes that something outside the sheet does (`frames`).
     *
     * @return array{styled: array<string, true>, words: array<string, true>, absent: array<string, true>, frames: array<string, true>, hash: string}
     */
    public static function known(string $webPath): array
    {
        $sheets = self::$sheets[$webPath] ??= StaticVersions::of($webPath, self::WHOLE).':'.filemtime(__FILE__);
        // A deployed build's files never change (APP_BUILD, its commit): read once per build and sheets. Locally, again
        // when a view or a script changes (their newest time: a few milliseconds of stat, never a read). In this
        // container's own file cache: a few hundred KB that no other server needs, kept out of the database.
        $build = config('app.build');
        $key = 'site-css:known:'.(is_string($build) && $build !== '' ? $build : 'local:'.self::newest($webPath)).':'.$sheets;

        return self::$known[$key] ??= Cache::store('file')->rememberForever($key, static fn (): array => self::read($webPath));
    }

    /** Locally: the newest change among the views and the scripts, and how many there are (one gone counts too); once a request. */
    private static function newest(string $webPath): string
    {
        return self::$newest[$webPath] ??= self::stat($webPath);
    }

    private static function stat(string $webPath): string
    {
        $newest = 0;
        $count = 0;

        foreach ([resource_path('views'), rtrim($webPath, '/').'/js'] as $dir) {
            if (! is_dir($dir)) {
                continue;
            }

            foreach (new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator($dir, \FilesystemIterator::SKIP_DOTS)) as $file) {
                if ($file instanceof \SplFileInfo) {
                    $newest = max($newest, $file->getMTime());
                    $count++;
                }
            }
        }

        return $newest.'.'.$count;
    }

    /**
     * known()'s reading.
     *
     * @return array{styled: array<string, true>, words: array<string, true>, absent: array<string, true>, frames: array<string, true>, hash: string}
     */
    private static function read(string $webPath): array
    {
        $styled = [];
        $marks = [];
        $path = rtrim($webPath, '/').self::WHOLE;
        $css = (string) preg_replace('#/\*.*?\*/#s', '', is_file($path) ? (string) file_get_contents($path) : '');
        // Every class a selector needs: cut() asks of each one, and keeps nothing when the answer is always no.
        self::cut($css, static function (string $class) use (&$styled): bool {
            $styled[$class] = true;

            return false;
        });
        self::cut($css, static fn (): bool => true, static function (string $name) use (&$marks): bool {
            $marks[$name] = true;

            return false;
        });
        preg_match_all('/@(?:-webkit-)?keyframes\s+([A-Za-z0-9_-]+)/', $css, $m);
        $frames = array_fill_keys($m[1], true);

        $words = [];
        $prefixes = [];

        foreach (self::sources($webPath) as $file) {
            $code = (string) file_get_contents($file);
            // A class in a template or a string is a run between spaces and quotes (an arbitrary value keeps its
            // parentheses and commas: text-[clamp(5rem,30vw,9rem)]); the stricter words split it at what a class can't
            // hold, for one joined to code ("classList.add").
            preg_match_all('/[^\s\'"`]+/', $code, $loose);
            preg_match_all('/[A-Za-z_][A-Za-z0-9_-]*/', $code, $strict);
            preg_match_all('/(?<![A-Za-z0-9_-])([A-Za-z][A-Za-z0-9_-]*-)(?:\$\{|\{\{|[\'"`]\s*[+.])/', $code, $pre);

            $words += array_fill_keys($loose[0], true) + array_fill_keys($strict[0], true);
            $prefixes += array_fill_keys($pre[1], true);
        }

        $prefixes = array_map('strval', array_keys($prefixes));

        $known = [];

        foreach (array_keys($styled) as $class) {
            $class = (string) $class;

            if (isset($words[$class]) || array_filter($prefixes, static fn (string $prefix): bool => str_starts_with($class, $prefix)) !== []) {
                $known[$class] = true;
            }
        }

        // An attribute or an animation may be named by any view or server class, and an animation by the other public sheets.
        $sheets = array_filter(self::files(rtrim($webPath, '/').'/css', '.css'), static fn (string $path): bool => ! in_array(basename($path), self::NOT_BESIDE, true));

        foreach ([...self::files(resource_path('views'), '.php'), ...self::files(app_path(), '.php'), ...$sheets] as $file) {
            preg_match_all('/[A-Za-z_][A-Za-z0-9_-]*/', (string) file_get_contents($file), $m);
            $words += array_fill_keys($m[0], true);
        }

        $absent = array_filter($marks, static fn (string $name): bool => str_starts_with($name, 'data-') && ! isset($words[$name]) && ! isset($words[Str::camel(substr($name, 5))]), ARRAY_FILTER_USE_KEY);
        $frames = array_filter($frames, static fn (string $name): bool => isset($words[$name]), ARRAY_FILTER_USE_KEY);
        ksort($known);
        ksort($absent);
        ksort($frames);

        return ['styled' => $styled, 'words' => $known, 'absent' => $absent, 'frames' => $frames, 'hash' => hash('xxh128', implode(' ', [...array_keys($known), '|', ...array_keys($absent), '|', ...array_keys($frames)]))];
    }

    /**
     * The site's chrome and every JS file the public pages can load: each /js/ module a server view names, all of
     * js/public and js/embed, and everything they import, followed through (tool/app_css.py's public_js).
     *
     * @return list<string>
     */
    public static function sources(string $webPath): array
    {
        $web = rtrim($webPath, '/');
        $views = resource_path('views');
        $seeds = [];

        foreach (self::files($views, '.php') as $view) {
            preg_match_all('#/js/([A-Za-z0-9_./-]+\.js)#', (string) file_get_contents($view), $m);

            foreach ($m[1] as $module) {
                $seeds[] = $web.'/js/'.$module;
            }
        }

        foreach (['/js/public', '/js/embed'] as $dir) {
            $seeds = [...$seeds, ...self::files($web.$dir, '.js')];
        }

        $seen = [];
        $todo = array_values(array_filter(array_map(static fn (string $p): string|false => realpath($p), $seeds), 'is_string'));
        $root = (string) realpath($web);

        while ($todo !== []) {
            $path = (string) array_pop($todo);

            if (isset($seen[$path])) {
                continue;
            }

            $seen[$path] = true;
            preg_match_all('/(?:\bimport\s*(?:[^\'"`;()]*?\bfrom\s*)?|\bimport\(\s*|\bexport\s+[^\'"`;]*?\bfrom\s*)[\'"]([^\'"]+\.js)[\'"]/', (string) file_get_contents($path), $m);

            foreach ($m[1] as $spec) {
                $target = realpath(str_starts_with($spec, '/') ? $web.$spec : dirname($path).'/'.$spec);

                if (is_string($target) && is_file($target) && str_starts_with($target, $root.'/')) {
                    $todo[] = $target;
                }
            }
        }

        // The site's chrome, on every page whatever it shows now and then (the language switcher, an arrival's line): the
        // layout, the header and the footer, and each <x-site.*> component they use, followed through.
        $chrome = [];
        $next = [$views.'/public/layout.blade.php', $views.'/components/site/header.blade.php', $views.'/components/site/footer.blade.php'];

        while ($next !== []) {
            $view = (string) array_pop($next);

            if (isset($chrome[$view]) || ! is_file($view)) {
                continue;
            }

            $chrome[$view] = true;
            preg_match_all('/<x-site\.([a-z0-9-]+)/', (string) file_get_contents($view), $m);

            foreach ($m[1] as $component) {
                $next[] = $views.'/components/site/'.$component.'.blade.php';
            }
        }

        $files = [...array_keys($seen), ...array_keys($chrome)];
        sort($files);

        return $files;
    }

    /**
     * A sheet (or a block's inside) less the rules none of whose selectors `$can` match, comments already gone. `$has`, when given, is
     * asked the same of each id and data- attribute a selector needs (marks()).
     *
     * @param  \Closure(string): bool  $can
     * @param  (\Closure(string): bool)|null  $has
     */
    public static function cut(string $css, \Closure $can, ?\Closure $has = null): string
    {
        $out = '';

        foreach (self::statements($css) as $statement) {
            $brace = strpos($statement, '{');

            if ($brace === false) {
                $out .= $statement;

                continue;
            }

            $head = trim(substr($statement, 0, $brace));

            if (str_starts_with($head, '@')) {
                if (array_filter(self::BLOCKS, static fn (string $block): bool => str_starts_with($head, $block)) !== []) {
                    $inner = self::cut(substr($statement, $brace + 1, -1), $can, $has);

                    // An empty @layer still says where its layer goes; an empty @media says nothing.
                    if ($inner !== '' || str_starts_with($head, '@layer')) {
                        $out .= substr($statement, 0, $brace + 1).$inner.'}';
                    }
                } else {
                    $out .= $statement;
                }

                continue;
            }

            foreach (self::selectors($head) as $selector) {
                if (array_filter(self::required($selector), static fn (string $class): bool => ! $can($class)) === []
                    && ($has === null || array_filter(self::marks($selector), static fn (string $name): bool => ! $has($name)) === [])) {
                    $out .= $statement;

                    break;
                }
            }
        }

        return $out;
    }

    /** The index of the bracket that closes the one at $at, quotes and escapes skipped. */
    private static function closing(string $s, int $at, string $open, string $close): int
    {
        $depth = 0;
        $n = strlen($s);

        for ($i = $at; $i < $n; $i++) {
            $c = $s[$i];

            if ($c === '\\') {
                $i++;
            } elseif ($c === '"' || $c === "'") {
                for ($i++; $i < $n && $s[$i] !== $c; $i++) {
                    if ($s[$i] === '\\') {
                        $i++;
                    }
                }
            } elseif ($c === $open) {
                $depth++;
            } elseif ($c === $close && --$depth === 0) {
                return $i;
            }
        }

        return $n;
    }

    /**
     * A selector list split at its top-level commas (escapes, brackets, parentheses and quotes respected).
     *
     * @return list<string>
     */
    private static function selectors(string $head): array
    {
        $parts = [];
        $depth = 0;
        $start = 0;
        $n = strlen($head);

        for ($i = 0; $i < $n; $i++) {
            $c = $head[$i];

            if ($c === '\\') {
                $i++;
            } elseif ($c === '"' || $c === "'") {
                for ($i++; $i < $n && $head[$i] !== $c; $i++) {
                    if ($head[$i] === '\\') {
                        $i++;
                    }
                }
            } elseif ($c === '(' || $c === '[') {
                $depth++;
            } elseif ($c === ')' || $c === ']') {
                $depth--;
            } elseif ($c === ',' && $depth === 0) {
                $parts[] = trim(substr($head, $start, $i - $start));
                $start = $i + 1;
            }
        }

        $parts[] = trim(substr($head, $start));

        return array_values(array_filter($parts, static fn (string $p): bool => $p !== ''));
    }

    /**
     * The top-level statements of a sheet (a rule, a block or a ";" statement); comments already gone.
     *
     * @return list<string>
     */
    private static function statements(string $css): array
    {
        $out = [];
        $depth = 0;
        $start = 0;
        $n = strlen($css);

        for ($i = 0; $i < $n; $i++) {
            $c = $css[$i];

            if ($c === '\\') {
                $i++;
            } elseif ($c === '"' || $c === "'") {
                for ($i++; $i < $n && $css[$i] !== $c; $i++) {
                    if ($css[$i] === '\\') {
                        $i++;
                    }
                }
            } elseif ($c === '{') {
                $depth++;
            } elseif ($c === '}') {
                if (--$depth === 0) {
                    $out[] = trim(substr($css, $start, $i + 1 - $start));
                    $start = $i + 1;
                }
            } elseif ($c === ';' && $depth === 0) {
                $out[] = trim(substr($css, $start, $i + 1 - $start));
                $start = $i + 1;
            }
        }

        return array_values(array_filter($out, static fn (string $s): bool => $s !== ''));
    }

    /**
     * The files under a directory with that ending.
     *
     * @return list<string>
     */
    private static function files(string $dir, string $ending): array
    {
        if (! is_dir($dir)) {
            return [];
        }

        $out = [];

        foreach (new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator($dir, \FilesystemIterator::SKIP_DOTS)) as $file) {
            if ($file instanceof \SplFileInfo && str_ends_with($file->getFilename(), $ending)) {
                $out[] = $file->getPathname();
            }
        }

        return $out;
    }
}
