<?php

declare(strict_types=1);

/*
 * One of several requests with a wrong password at the same moment (WrongPasswordsAtOnceTest): boots the app on the test's own
 * database, waits for the time given on its input, then counts one wrong password for each address, all in step with the others.
 *
 *     php tests/Support/wrong-passwords.php <how many addresses> <ip>
 */

use App\Exceptions\Refusal;
use App\Support\Accounts\PasswordFailures;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\Cache;

require __DIR__.'/../../vendor/autoload.php';

$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

if (! $app->environment('testing') || ! str_contains((string) config('database.connections.'.config('database.default').'.database'), 'test')) {
    fwrite(STDERR, "Only on a test database.\n");
    exit(1);
}

[, $addresses, $ip] = $argv;
$failures = $app->make(PasswordFailures::class);
Cache::get('connected');
echo "ready\n";
$start = (float) fgets(STDIN);

for ($i = 0; $i < (int) $addresses; $i++) {
    while (microtime(true) < $start + $i * 0.05) {
        usleep(50);
    }

    try {
        $failures->count("at-once-{$i}@example.com", $ip);
        echo "answered {$i}\n";
    } catch (Refusal) {
        echo "refused {$i}\n";
    }
}
