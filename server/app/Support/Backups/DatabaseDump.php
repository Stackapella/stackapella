<?php

declare(strict_types=1);

namespace App\Support\Backups;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Pdo\Mysql;
use RuntimeException;
use Symfony\Component\Process\Process;

/**
 * mysqldump and mysql through the configured connection (a port of iaw's). The password goes in
 * through the environment (MYSQL_PWD), never on the command line where `ps` would show it.
 *
 * Generated columns (template_guides.default_slot): MariaDB's mysqldump (prod's client) writes their values, which
 * MySQL refuses on load (ERROR 3105; the 2026-12-02 drill). So a table with one is dumped by us, its rows with the
 * stored columns named; and a dump without MARK (made before 2026-12-02) loads with those columns plain, each such table
 * rebuilt as it should be after.
 */
final class DatabaseDump
{
    /** A dump's first line once generated columns are named in it. */
    public const MARK = '-- stackapella-dump: generated columns named';

    /**
     * Tables kept by their schema alone: the cache is rebuilt on its own, and its rows (once ~200 MB of each build's
     * stylesheets) ran the scheduler out of memory mid-dump on 2026-12-15 and 12-16, so no backup was made.
     */
    public const SCHEMA_ONLY = ['cache', 'cache_locks'];

    /** Rows an INSERT carries in our own part of the dump. */
    private const BATCH = 200;

    /**
     * The database to a gzipped file.
     */
    public function dump(string $path): void
    {
        $config = $this->connection();
        $gzip = gzopen($path, 'wb6');

        if ($gzip === false) {
            throw new RuntimeException("Can't write {$path}.");
        }

        gzwrite($gzip, self::MARK."\n");
        $generated = self::generated($config['database']);
        $base = [
            // MariaDB's client (Debian's default-mysql-client, our Aptfile) has no --set-gtid-purged.
            self::bin('mysqldump'), '--single-transaction', '--quick', ...(self::mariadb() ? [] : ['--set-gtid-purged=OFF']), '--no-tablespaces',
            '--host='.$config['host'], '--port='.$config['port'], '--user='.$config['username'],
            ...($config['ssl_ca'] !== null ? ['--ssl-ca='.$config['ssl_ca']] : []),
        ];
        $schemaOnly = array_values(array_filter(self::SCHEMA_ONLY, static fn (string $t): bool => Schema::hasTable($t)));
        $ignore = array_map(static fn (string $t): string => '--ignore-table='.$config['database'].'.'.$t, [...array_keys($generated), ...$schemaOnly]);

        try {
            // Everything but the tables with a generated column; then those tables' schema; then their rows, by us.
            $this->run([...$base, '--routines', ...$ignore, $config['database']], $config['password'], $gzip);

            if ($schemaOnly !== []) {
                $this->run([...$base, '--no-data', $config['database'], ...$schemaOnly], $config['password'], $gzip);
            }

            if ($generated !== []) {
                $this->run([...$base, '--no-data', $config['database'], ...array_keys($generated)], $config['password'], $gzip);
                gzwrite($gzip, "SET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS=0;\n");

                foreach ($generated as $table => $columns) {
                    $this->rows($table, $columns['stored'], $columns['binary'], $gzip);
                }

                gzwrite($gzip, "SET FOREIGN_KEY_CHECKS=1;\n");
            }
        } catch (RuntimeException $e) {
            gzclose($gzip);
            @unlink($path);

            throw $e;
        }

        gzclose($gzip);
    }

    /**
     * @param  list<string>  $command
     * @param  resource  $gzip
     */
    private function run(array $command, string $password, $gzip): void
    {
        $process = new Process($command, null, ['MYSQL_PWD' => $password], null, 3600);
        $process->run(function (string $type, string $output) use ($gzip): void {
            if ($type === Process::OUT) {
                gzwrite($gzip, $output);
            }
        });

        if (! $process->isSuccessful()) {
            throw new RuntimeException('mysqldump failed: '.trim($process->getErrorOutput()));
        }
    }

    /**
     * A table's rows as INSERTs naming its stored columns (never a generated one).
     *
     * @param  list<string>  $columns
     * @param  list<string>  $binary
     * @param  resource  $gzip
     */
    private function rows(string $table, array $columns, array $binary, $gzip): void
    {
        $pdo = DB::connection()->getPdo();
        $head = 'INSERT INTO `'.$table.'` (`'.implode('`,`', $columns).'`) VALUES ';
        $batch = [];

        foreach (DB::table($table)->select($columns)->orderBy($columns[0])->cursor() as $row) {
            $values = [];

            foreach ($columns as $column) {
                $v = ((array) $row)[$column];
                $values[] = match (true) {
                    $v === null => 'NULL',
                    in_array($column, $binary, true) => $v === '' ? "''" : '0x'.bin2hex((string) $v),
                    default => $pdo->quote((string) (is_scalar($v) ? $v : '')),
                };
            }

            $batch[] = '('.implode(',', $values).')';

            if (count($batch) >= self::BATCH) {
                gzwrite($gzip, $head.implode(',', $batch).";\n");
                $batch = [];
            }
        }

        if ($batch !== []) {
            gzwrite($gzip, $head.implode(',', $batch).";\n");
        }
    }

    /**
     * The tables with a generated column: each one's stored columns in order, and which of those are binary.
     *
     * @return array<string, array{stored: list<string>, binary: list<string>}>
     */
    public static function generated(string $database): array
    {
        $rows = DB::select("select table_name as t, column_name as c, extra as e, data_type as d from information_schema.columns c where table_schema = ?
            and table_name in (select table_name from information_schema.columns where table_schema = ? and (extra like '%VIRTUAL GENERATED%' or extra like '%STORED GENERATED%'))
            and table_name in (select table_name from information_schema.tables where table_schema = ? and table_type = 'BASE TABLE')
            order by table_name, ordinal_position", [$database, $database, $database]);
        $out = [];

        foreach ($rows as $row) {
            $out[(string) $row->t] ??= ['stored' => [], 'binary' => []];

            // MySQL's EXTRA says DEFAULT_GENERATED for a plain DEFAULT CURRENT_TIMESTAMP column: that one is data, kept.
            if (preg_match('/(VIRTUAL|STORED) GENERATED/i', (string) $row->e) !== 1) {
                $out[(string) $row->t]['stored'][] = (string) $row->c;

                if (in_array(strtolower((string) $row->d), ['binary', 'varbinary', 'tinyblob', 'blob', 'mediumblob', 'longblob', 'bit'], true)) {
                    $out[(string) $row->t]['binary'][] = (string) $row->c;
                }
            }
        }

        return $out;
    }

    /**
     * A .sql.gz file into a database on the same server (made if it's missing).
     */
    public function load(string $path, string $database): void
    {
        // Streamed to mysql as it's read, never held in memory whole.
        $stream = fopen('compress.zlib://'.$path, 'rb');

        if ($stream === false) {
            throw new RuntimeException("Can't read {$path}.");
        }

        $rebuild = [];

        try {
            $first = (string) fgets($stream);
            $this->mysql($database, trim($first) === self::MARK ? self::lines($stream, '') : self::plain($stream, $first, $rebuild));
        } finally {
            fclose($stream);
        }

        // An older dump: each table with a generated column came in with it plain; made again as it should be.
        foreach ($rebuild as $table => [$create, $stored]) {
            $copy = $table.'__generated';
            $cols = '`'.implode('`,`', $stored).'`';
            $this->mysql($database, ["SET FOREIGN_KEY_CHECKS=0;\nDROP TABLE IF EXISTS `{$copy}`;\n",
                (string) preg_replace('/^CREATE TABLE `'.preg_quote($table, '/').'`/', 'CREATE TABLE `'.$copy.'`', $create)."\n",
                "INSERT INTO `{$copy}` ({$cols}) SELECT {$cols} FROM `{$table}`;\nDROP TABLE `{$table}`;\nRENAME TABLE `{$copy}` TO `{$table}`;\nSET FOREIGN_KEY_CHECKS=1;\n"]);
        }
    }

    /**
     * @param  iterable<string>|string  $input
     */
    private function mysql(string $database, iterable|string $input): void
    {
        $config = $this->connection();
        $process = new Process([
            self::bin('mysql'), '--host='.$config['host'], '--port='.$config['port'], '--user='.$config['username'], '--default-character-set=utf8mb4',
            ...($config['ssl_ca'] !== null ? ['--ssl-ca='.$config['ssl_ca']] : []),
            $database,
        ], null, ['MYSQL_PWD' => $config['password']], is_string($input) ? $input : self::iterate($input), 3600);
        $process->run();

        if (! $process->isSuccessful()) {
            throw new RuntimeException('mysql failed: '.trim($process->getErrorOutput()));
        }
    }

    /**
     * @param  iterable<string>  $input
     * @return \Generator<int, string>
     */
    private static function iterate(iterable $input): \Generator
    {
        foreach ($input as $chunk) {
            yield $chunk;
        }
    }

    /**
     * @param  resource  $stream
     * @return \Generator<int, string>
     */
    private static function lines($stream, string $first): \Generator
    {
        if ($first !== '') {
            yield $first;
        }

        while (($line = fgets($stream)) !== false) {
            yield $line;
        }
    }

    /**
     * An older dump's lines, a generated column made plain in its CREATE TABLE (and the table's own foreign keys left
     * for its rebuild, whose names must be free), so the values mysqldump wrote for it load. `$rebuild` gets each such
     * table's own CREATE TABLE and its stored columns.
     *
     * @param  resource  $stream
     * @param  array<string, array{0: string, 1: list<string>}>  $rebuild
     * @return \Generator<int, string>
     */
    private static function plain($stream, string $first, array &$rebuild): \Generator
    {
        $block = null;

        foreach (self::lines($stream, $first) as $line) {
            if ($block === null && preg_match('/^CREATE TABLE `([^`]+)` \(/', $line) === 1) {
                $block = [$line];

                continue;
            }

            if ($block === null) {
                yield $line;

                continue;
            }

            $block[] = $line;

            if (! str_starts_with($line, ')')) {
                continue;
            }

            $create = implode('', $block);
            $name = preg_match('/^CREATE TABLE `([^`]+)`/', $create, $m) === 1 ? $m[1] : '';
            $body = array_slice($block, 1, -1);
            $generated = preg_grep('/ GENERATED ALWAYS AS /', $body);

            if ($generated === []) {
                yield $create;
                $block = null;

                continue;
            }

            $stored = [];

            foreach ($body as $l) {
                if (preg_match('/^\s+`([^`]+)` /', $l, $c) === 1 && ! str_contains($l, ' GENERATED ALWAYS AS ')) {
                    $stored[] = $c[1];
                }
            }

            $rebuild[$name] = [rtrim($create), $stored];
            $kept = [];

            foreach ($body as $l) {
                if (str_contains($l, ' CONSTRAINT ') && str_contains($l, 'FOREIGN KEY')) {
                    continue;
                }

                $kept[] = (string) preg_replace('/ GENERATED ALWAYS AS \(.*\) (VIRTUAL|STORED)/', ' NULL', $l);
            }

            $kept[count($kept) - 1] = rtrim(rtrim($kept[count($kept) - 1]), ',')."\n";
            yield $block[0].implode('', $kept).end($block);
            $block = null;
        }
    }

    /**
     * A MySQL client tool, from MYSQL_CLIENT_PATH when it isn't on the PATH (a laptop's MySQL).
     */
    private static function bin(string $tool): string
    {
        $folder = (string) config('database.mysql_client_path');

        return $folder !== '' ? rtrim($folder, '/').'/'.$tool : $tool;
    }

    private static function mariadb(): bool
    {
        $process = new Process([self::bin('mysqldump'), '--version']);
        $process->run();

        return str_contains(strtolower($process->getOutput()), 'mariadb');
    }

    public static function toolsInstalled(): bool
    {
        $process = new Process([self::bin('mysqldump'), '--version']);
        $process->run();

        return $process->isSuccessful();
    }

    /**
     * @return array{host: string, port: string, username: string, password: string, database: string, ssl_ca: string|null}
     */
    public function connection(): array
    {
        $config = (array) config('database.connections.'.DB::getDefaultConnection());
        $ca = $config['options'][Mysql::ATTR_SSL_CA] ?? null;

        return [
            'host' => (string) ($config['host'] ?? '127.0.0.1'),
            'port' => (string) ($config['port'] ?? '3306'),
            'username' => (string) ($config['username'] ?? 'root'),
            'password' => (string) ($config['password'] ?? ''),
            'database' => (string) ($config['database'] ?? ''),
            'ssl_ca' => is_string($ca) && $ca !== '' ? $ca : null,
        ];
    }
}
