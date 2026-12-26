<?php

declare(strict_types=1);

/**
 * How many bytes production sends for each text file, for the browser flows' weight budgets (tests/flows/sent.py): gzipped, and a
 * script without its comments, by the same step as the image's (App\Support\Http\CommentFree, .do/Dockerfile). Reads a JSON object
 * of address => text from its input and prints address => bytes.
 */
foreach (['ScriptComments', 'ScriptReadings', 'CommentFree'] as $class) {
    require_once dirname(__DIR__, 2).'/server/app/Support/Http/'.$class.'.php';
}

$sent = [];

foreach (json_decode((string) stream_get_contents(STDIN), true, 4, JSON_THROW_ON_ERROR) as $address => $text) {
    $script = str_ends_with($address, '.js') && ! in_array($address, App\Support\Http\CommentFree::AS_IT_IS, true);
    $sent[$address] = strlen((string) gzencode($script ? App\Support\Http\CommentFree::of($text)['code'] : $text, 9));
}

echo json_encode($sent, JSON_THROW_ON_ERROR | JSON_FORCE_OBJECT);
