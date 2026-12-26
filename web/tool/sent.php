<?php

declare(strict_types=1);

/**
 * How many bytes production sends for each text file, for the browser flows' weight budgets (tests/flows/sent.py): gzipped, and a
 * script without its comments, the app's data without its indentation, by the same steps as the image's (App\Support\Http\CommentFree
 * and CompactJson, .do/Dockerfile). Reads a JSON object of address => text from its input and prints address => bytes.
 */
foreach (['ScriptComments', 'ScriptReadings', 'CommentFree', 'CompactJson'] as $class) {
    require_once dirname(__DIR__, 2).'/server/app/Support/Http/'.$class.'.php';
}

$sent = [];

foreach (json_decode((string) stream_get_contents(STDIN), true, 4, JSON_THROW_ON_ERROR) as $address => $text) {
    $script = str_ends_with($address, '.js') && ! in_array($address, App\Support\Http\CommentFree::AS_IT_IS, true);
    $data = str_ends_with($address, '.json') && preg_match('~^('.implode('|', App\Support\Http\CompactJson::FOLDERS).')~', $address) === 1;
    $sent[$address] = strlen((string) gzencode(match (true) {
        $script => App\Support\Http\CommentFree::of($text)['code'],
        $data => App\Support\Http\CompactJson::of($text)['json'],
        default => $text,
    }, 9));
}

echo json_encode($sent, JSON_THROW_ON_ERROR | JSON_FORCE_OBJECT);
