<?php

declare(strict_types=1);

/**
 * Serves the web app locally, as nginx does in production:
 *
 *   php -S localhost:8081 tool/serve.php                               # the mock API (?api=mock)
 *   API=http://127.0.0.1:8000 php -S localhost:8081 tool/serve.php     # the real Laravel server
 *
 * - Files come from /web as they are; any other path is the app (index.html), so /p/<id> and
 *   /admin reloads work.
 * - With API set to a server, /api and the server's own pages (admin sign-in and second factor,
 *   /auth, /dev, /assets, /up, and the local stand-ins for the media buckets, /media and
 *   /private-media) are forwarded to it on this same origin, so cookies and CSRF
 *   behave as in production (docs/parallel-agents-plan.md, "The integration check").
 * - /contract/* is served from the repo for the mock, which reads the contract's examples.
 * - Only what production serves is served: the folders and files in WebAppController::SERVED
 *   (read from it, so the two can't drift), plus tests/ for the test pages. A file anywhere else
 *   is a 404 here as it is in production, so a new top-level folder fails locally first.
 * - POST /test-result writes a test run's report to tests/last-result.json.
 */
$root = realpath(__DIR__.'/..');
$repo = dirname($root);
$path = rawurldecode(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?: '/');
$api = getenv('API') ?: 'mock';

if ($path === '/test-result' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    file_put_contents($root.'/tests/last-result.json', file_get_contents('php://input'));
    http_response_code(204);

    return true;
}

// The pinned CDN files the flow harness keeps on this machine (tool/cdn_cache.py, each checked against its hash when kept),
// for the local worker below. One not kept yet is a 204: the worker asks the CDN itself, as in production.
if (preg_match('#^/tests/cdn/([a-f0-9]{64})$#', $path, $name) === 1) {
    $file = __DIR__.'/cache/'.$name[1];
    header('Cache-Control: no-store');
    if (! is_file($file)) {
        http_response_code(204);

        return true;
    }
    header('Content-Type: application/javascript; charset=utf-8');
    readfile($file);

    return true;
}

// The worker, as a page registers it (the browser says so itself: Service-Worker: script), with two things of this
// server's own; any other request, a test reading it included, has the file as it is.
// - Its kill switch, played locally (tests/flows/deploy.py): while tool/sw-kill.txt exists, the worker is served with KILL
//   on, as a deploy that sets it would be.
// - Its CDN files from this machine: the harness answers a page's requests, never a worker's, so every fresh browser's
//   install waited on jsDelivr, and a dropped line failed a run (2026-12-23). FLOW_CDN_CACHE=0 turns it off, as there.
if ($path === '/sw.js') {
    $killed = is_file(__DIR__.'/sw-kill.txt');
    $local = ($_SERVER['HTTP_SERVICE_WORKER'] ?? '') === 'script' && getenv('FLOW_CDN_CACHE') !== '0';
    if ($killed || $local) {
        header('Content-Type: text/javascript; charset=utf-8');
        header('Cache-Control: no-cache');
        $worker = (string) file_get_contents($root.'/sw.js');
        echo $local ? localCdn($worker) : '', $killed ? str_replace('const KILL = false;', 'const KILL = true;', $worker) : $worker;

        return true;
    }
}

$serverPaths = '#^/(api(/|$)|admin/(sign-in|sign-out|second-factor)(/|$)|auth/|dev(/|$)|assets/|media/|private-media/|up$)#';
if (preg_match($serverPaths, $path) === 1) {
    if ($api === 'mock' && $path === '/up') {
        // The mock's version (contract/api.md, "The version"): for the admin's badge and "A new
        // version is ready". tests/flows/deploy.py writes tool/mock-build.txt to play a deploy.
        $build = is_file(__DIR__.'/mock-build.txt') ? trim((string) file_get_contents(__DIR__.'/mock-build.txt')) : 'mock0000000000000000000000000000000000000';
        header('Content-Type: application/json');
        header('Cache-Control: no-store');
        echo json_encode(['status' => 'ok', 'build' => $build, 'builtAt' => null]);
        return true;
    }
    if ($api === 'mock' && preg_match('#^/admin/(sign-in|second-factor)$#', $path) === 1) {
        // A stand-in for the server's own sign-in and second-factor pages, which go back where
        // the person was going. (A developer page, so its words aren't translated.)
        $intended = (string) ($_GET['intended'] ?? '/admin');
        $back = str_starts_with($intended, '/admin') || str_starts_with($intended, '/styleguide') ? $intended : '/admin';
        header('Content-Type: text/html; charset=utf-8');
        echo '<!DOCTYPE html><meta charset="utf-8"><title>Mock '.htmlspecialchars($path).'</title><body style="font:16px system-ui;padding:2rem;background:#17120f;color:#f4eee6">'
            .'<p>The server\'s '.htmlspecialchars($path).' page goes here (the mock API has no server).</p>'
            .'<p><a style="color:#4ccfb0" href="'.htmlspecialchars($back).'">Continue as the demo admin</a></p></body>';

        return true;
    }
    if ($api === 'mock' && $path === '/dev/moving') {
        // A stand-in for the server's "Stackapella has moved" page (public.moving), for
        // tests/flows/moving.py: the same markup and script, `to` the new address.
        $to = (string) ($_GET['to'] ?? '/');
        header('Content-Type: text/html; charset=utf-8');
        echo '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Stackapella</title>'
            .'<script src="/js/theme-boot.js"></script><link rel="stylesheet" href="/css/site.css"></head>'
            .'<body class="min-h-dvh bg-ink font-sans text-cream antialiased"><main class="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-6 px-6 py-16">'
            .'<section class="card space-y-4 p-6 md:p-8" data-moving data-app-url="'.htmlspecialchars($to).'" aria-live="polite"></section></main>'
            .'<script type="module" src="/js/public/moving.js"></script></body></html>';

        return true;
    }
    if ($api === 'mock' && $path === '/api/counts') {
        // A page's own beacon (js/boot-watch.js, the public pages' js/public/count.js), sent past the browser's mock: taken and dropped.
        http_response_code(204);

        return true;
    }
    if ($api === 'mock') {
        // The app answers these from the mock (js/api-mock.js); a request here is a bug.
        header('Content-Type: application/json');
        http_response_code(404);
        echo json_encode(['message' => 'The mock API runs in the browser (?api=mock). Start with API=http://127.0.0.1:8000 for the real one.', 'code' => 'not_found']);

        return true;
    }
    forward($api, $_SERVER['REQUEST_URI']);

    return true;
}

// A song's watercolor, which the server serves in production (SongMedia): the linked content's, or another of our paintings in its place, so nothing here is a gap.
if (preg_match('#^/song-media/([a-z0-9-]+/(?:\d|place)-wc-(?:wide-|tall-)?\d+\.webp)$#', $path, $painting) === 1) {
    $file = $repo.'/server/database/templates/stories/media/'.$painting[1];
    header('Content-Type: image/webp');
    readfile(is_file($file) ? $file : $root.'/icons/fly/songs/amazing-grace.webp');

    return true;
}

// Which comments the deployed image serves our scripts without (App\Support\Http\CommentFree, .do/Dockerfile), and the
// hash of what it serves instead, for tests/comment-free.test.js to put to the browser's own parser.
if ($path === '/tests/comment-free.json') {
    foreach (['ScriptComments', 'ScriptReadings', 'CommentFree'] as $class) {
        require_once $repo.'/server/app/Support/Http/'.$class.'.php';
    }
    // One part in sixteen at a time, so the other page of tests isn't kept waiting (this server answers one at a time).
    $part = (int) ($_GET['part'] ?? 0);
    $scripts = [];
    foreach (array_keys($files = App\Support\Http\CommentFree::files($root)) as $index => $name) {
        if ($index % 16 === $part) {
            $served = App\Support\Http\CommentFree::of((string) file_get_contents($files[$name]));
            $scripts[] = ['name' => $name, 'doubt' => $served['doubt'], 'gone' => $served['gone'], 'served' => hash('sha256', $served['code'])];
        }
    }
    header('Content-Type: application/json');
    echo json_encode($scripts, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES);

    return true;
}

// The library's songs, as the server keeps them, for the scoring guard (tests/score-guard.test.js) to sing a course's
// song steps without a server: only a plain id, only from that folder.
if (preg_match('#^/tests/templates/([a-z0-9-]+)\.json$#', $path, $song) === 1) {
    $file = $repo.'/server/database/templates/'.$song[1].'.json';
    header('Content-Type: application/json');
    if (! is_file($file)) {
        http_response_code(404);
        echo json_encode(['code' => 'not_found']);

        return true;
    }
    readfile($file);

    return true;
}

// Their ids, for a test over every song in the library (tests/flight-lyrics.test.js).
if ($path === '/tests/templates.json') {
    header('Content-Type: application/json');
    echo json_encode(array_map(static fn (string $file): string => basename($file, '.json'), glob($repo.'/server/database/templates/*.json') ?: []));

    return true;
}

// /contract/ serves only the contract folder: never anything else in the repo (.env, .git).
$contract = str_starts_with($path, '/contract/');

// Production serves only these (server/app/Http/Controllers/WebAppController.php, .do/nginx.conf).
$relative = ltrim($path, '/');
$served = [...servedByProduction($repo), 'tests/'];
$allowed = $contract || $relative === '' || $relative === 'index.html'
    || array_filter($served, fn (string $entry): bool => str_ends_with($entry, '/') ? str_starts_with($relative, $entry) : $relative === $entry) !== [];
if (! $allowed && pathinfo($path, PATHINFO_EXTENSION) !== '') {
    header('Content-Type: application/json');
    http_response_code(404);
    echo json_encode(['message' => "Production doesn't serve {$path}: add its folder to WebAppController::SERVED and .do/nginx.conf.", 'code' => 'not_found']);

    return true;
}
$base = $contract ? $repo.'/contract' : $root;
$file = realpath($base.($contract ? substr($path, strlen('/contract')) : $path));
if ($file !== false && is_dir($file) && is_file($file.'/index.html')) {
    $file .= '/index.html';
}
$inside = $file !== false && str_starts_with($file, $base.DIRECTORY_SEPARATOR) && is_file($file)
    // The folders tool/ and bin/, not every name that starts so (/tools-sw.js, the tools' own worker, was answered with
    // the app's page here: the Safari audit, 2026-11-14).
    && ! str_starts_with($file, $root.'/tool/') && ! str_starts_with($file, $root.'/bin/');
if (! $inside) {
    // A file production's nginx would look for and not find (a served folder, a name with an extension): a 404, as
    // there, never the app's page with a 200 (a mock once took that page for a song file: course_song, 2026-11-02).
    if (! $contract && pathinfo($path, PATHINFO_EXTENSION) !== '' && array_filter($served, fn (string $entry): bool => str_ends_with($entry, '/') && str_starts_with($relative, $entry)) !== []) {
        http_response_code(404);
        header('Content-Type: text/plain; charset=utf-8');
        echo "Not found: {$path}";

        return true;
    }
    $file = $root.'/index.html';
}

$types = [
    'html' => 'text/html; charset=utf-8',
    'js' => 'text/javascript; charset=utf-8',
    'css' => 'text/css; charset=utf-8',
    'json' => 'application/json',
    'md' => 'text/markdown; charset=utf-8',
    'webmanifest' => 'application/manifest+json',
    'svg' => 'image/svg+xml',
    'png' => 'image/png',
    'webp' => 'image/webp',
    'avif' => 'image/avif',
];
header('Content-Type: '.($types[pathinfo($file, PATHINFO_EXTENSION)] ?? 'application/octet-stream'));
// As production's nginx (.do/nginx.conf): every file revalidates with its ETag, a cheap 304 when
// unchanged, so a deploy (or an edit) shows on the next load, never mixed with older modules. A
// max-age would let the browser's memory cache answer a module before the service worker sees it
// (tests/flows/deploy.py).
header('Cache-Control: no-cache');
header('ETag: "'.md5_file($file).'"');
if (($_SERVER['HTTP_IF_NONE_MATCH'] ?? '') === '"'.md5_file($file).'"') {
    http_response_code(304);
    return true;
}
// Text compressed as production's edge sends it (Cloudflare's gzip), so a throttled line in a flow
// (tests/flows/slow_phone.py) carries the bytes a singer's phone would.
if (preg_match('/\bgzip\b/', $_SERVER['HTTP_ACCEPT_ENCODING'] ?? '') && in_array(pathinfo($file, PATHINFO_EXTENSION), ['html', 'js', 'css', 'json', 'md', 'webmanifest', 'svg'], true)) {
    ob_start('ob_gzhandler');
}
readfile($file);

return true;

/** The folders (ending in /) and files production serves from /web, as WebAppController lists them. */
function servedByProduction(string $repo): array
{
    $source = @file_get_contents($repo.'/server/app/Http/Controllers/WebAppController.php');
    if ($source === false || preg_match('/SERVED\s*=\s*\[(.*?)\];/s', $source, $list) !== 1) {
        error_log('serve.php: WebAppController::SERVED not found; serving every file');

        return [''];
    }
    preg_match_all("/'([^']+)'/", $list[1], $entries);

    return $entries[1];
}

/**
 * Script to go before the worker's own: its fetch of a CDN file it names is answered from /tests/cdn/, else by the CDN. The
 * same text whatever is kept so far, or the browser would take the difference for a new version.
 */
function localCdn(string $worker): string
{
    preg_match_all("#'(https://cdn\\.jsdelivr\\.net/[^']+)'#", $worker, $urls);
    $kept = [];
    foreach (array_unique($urls[1]) as $url) {
        $kept[$url] = '/tests/cdn/'.hash('sha256', $url);
    }

    return '{ const network = self.fetch.bind(self); const kept = '.json_encode($kept, JSON_UNESCAPED_SLASHES).';'
        .' self.fetch = async (request, options) => {'
        .' const here = kept[typeof request === "string" ? request : request.url];'
        .' const answer = here ? await network(here).catch(() => null) : null;'
        // A new Response has no address of its own, so the file's own imports still start from the CDN's.
        .' return answer?.status === 200 ? new Response(await answer.blob(), { headers: { "Content-Type": "application/javascript; charset=utf-8" } }) : network(request, options);'
        ." }; }\n";
}

/** Passes the request to the API server and its answer back, keeping this origin's Host. */
function forward(string $api, string $uri): void
{
    // accept-language: the server's language for a request (RequestLanguage: a new account's locale, its mails).
    $keep = ['accept', 'accept-language', 'content-type', 'cookie', 'x-xsrf-token', 'x-app-version', 'x-account', 'x-requested-with', 'origin', 'referer', 'user-agent'];
    $headers = ['Host: '.($_SERVER['HTTP_HOST'] ?? 'localhost'), 'X-Forwarded-For: '.($_SERVER['REMOTE_ADDR'] ?? '127.0.0.1')];
    foreach (getallheaders() as $name => $value) {
        if (in_array(strtolower($name), $keep, true)) {
            $headers[] = "{$name}: {$value}";
        }
    }
    $responseHeaders = [];
    $curl = curl_init(rtrim($api, '/').$uri);
    curl_setopt_array($curl, [
        CURLOPT_CUSTOMREQUEST => $_SERVER['REQUEST_METHOD'],
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_TIMEOUT => 60,
        CURLOPT_HEADERFUNCTION => function ($curl, string $line) use (&$responseHeaders): int {
            $responseHeaders[] = $line;

            return strlen($line);
        },
    ]);
    if (! in_array($_SERVER['REQUEST_METHOD'], ['GET', 'HEAD'], true)) {
        // A form with files (a picture): PHP has read it already and php://input is empty, so it's made again, curl writing its own boundary.
        $form = str_starts_with(strtolower($_SERVER['CONTENT_TYPE'] ?? ''), 'multipart/form-data');
        $sent = $form ? $_POST : file_get_contents('php://input');
        if ($form) {
            foreach ($_FILES as $field => $file) {
                $sent[$field] = new CURLFile($file['tmp_name'], $file['type'], $file['name']);
            }
            curl_setopt($curl, CURLOPT_HTTPHEADER, array_filter($headers, static fn (string $line): bool => stripos($line, 'content-type:') !== 0));
        }
        curl_setopt($curl, CURLOPT_POSTFIELDS, $sent);
    }
    $body = curl_exec($curl);
    if ($body === false) {
        header('Content-Type: application/json');
        http_response_code(502);
        echo json_encode(['message' => 'The API server at '.$api.' did not answer: '.curl_error($curl), 'code' => 'server_error']);

        return;
    }
    http_response_code(curl_getinfo($curl, CURLINFO_RESPONSE_CODE));
    $passOn = ['content-type', 'set-cookie', 'location', 'retry-after', 'cache-control', 'content-disposition', 'www-authenticate'];
    foreach ($responseHeaders as $line) {
        $name = strtolower(trim(strstr($line, ':', true) ?: ''));
        if (in_array($name, $passOn, true)) {
            // A redirect to the API server's own address comes back to this origin instead.
            header(trim(str_replace(rtrim($api, '/'), '', $line)), false);
        }
    }
    echo $body;
}
