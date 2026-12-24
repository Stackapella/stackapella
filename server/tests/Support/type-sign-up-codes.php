<?php

declare(strict_types=1);

/*
 * One of several browsers' tabs typing codes at the same moment (SignUpCodeRaceTest): boots the app on the test's own database,
 * waits for the time given on its input, then types each code given and prints what it was told, one a line.
 *
 *     php tests/Support/type-sign-up-codes.php <browser hash> <code>...
 */

use App\Actions\Users\VerifyByCode;
use App\Exceptions\Refusal;
use Illuminate\Contracts\Console\Kernel;

require __DIR__.'/../../vendor/autoload.php';

$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (! $app->environment('testing') || ! str_contains((string) config('database.connections.'.config('database.default').'.database'), 'test')) {
    fwrite(STDERR, "Only on a test database.\n");
    exit(1);
}

[, $browserHash] = $argv;
echo "ready\n";
$start = (float) fgets(STDIN);

while (microtime(true) < $start) {
    usleep(50);
}

foreach (array_slice($argv, 2) as $code) {
    try {
        $app->make(VerifyByCode::class)->handle($code, $browserHash);
        echo "ok\n";
    } catch (Refusal $refusal) {
        echo $refusal->refusalCode."\n";
    }
}
