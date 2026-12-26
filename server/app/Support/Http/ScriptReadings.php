<?php

declare(strict_types=1);

namespace App\Support\Http;

/**
 * A second reading of a script, for CommentFree, which doesn't share the first one's guess (ScriptComments). Where a slash
 * could be a division or start a regular expression (after `}`, `++`, `--` and a few words), it doesn't choose: it
 * follows both, drops one that the grammar or its brackets rule out, and trusts only the comments that are comments in every
 * reading left. It splits by the grammar's tokens and pairs brackets by kind, so it knows the `)` of an `if` from a sum's,
 * where the first walks byte by byte. Pure.
 */
final class ScriptReadings
{
    /** More live readings than this at once and the file is left as it is. */
    private const MOST = 64;

    private const TOKEN = '~\G(?:'
        .'(?<space>[ \t\v\f\n]++)'
        .'|(?<comment>//[^\n]*+|/\*(?s:.*?)\*/)'
        .'|(?<string>"(?:[^"\\\\\n]++|\\\\(?s:.))*+"|\'(?:[^\'\\\\\n]++|\\\\(?s:.))*+\')'
        .'|(?<number>(?:0[xXbBoO][0-9a-fA-F_]++|(?:[0-9][0-9_]*+(?:\.[0-9_]*+)?+|\.[0-9][0-9_]*+)(?:[eE][+-]?[0-9]++)?+)n?+)'
        .'|(?<word>[A-Za-z_$#\x80-\xff][A-Za-z0-9_$\x80-\xff]*+)'
        .'|(?<sign>\.\.\.|=>|\+\+|--|\?\.(?![0-9])|&&=?|\|\|=?|\?\?=?|\*\*=?|<<=?|>>>?=?|[=!]==?|[<>+\-*%&|^]=?|[=!\~?:;,.@(){}[\]])'
        .'|(?<template>`)'
        .')~';

    private const REGEX = '~\G/(?:[^/\\\\[\n]++|\\\\[^\n]|\[(?:[^\]\\\\\n]++|\\\\[^\n])*+\])++/[a-z]*+~';

    /** A template's own text, to its end or its next ${ (both kept by the caller). */
    private const TEXT = '~\G(?:[^`\\\\$]++|\\\\(?s:.)|\$(?!\{))*+~';

    /** Reserved words no value ends with: a slash after one starts a regular expression. */
    private const BEFORE_VALUE = ['return', 'typeof', 'case', 'in', 'delete', 'void', 'throw', 'new', 'else', 'do', 'instanceof', 'extends', 'default'];

    /** Words that may be either: a name, or one an expression follows. */
    private const EITHER = ['of', 'yield', 'await', 'async', 'let', 'static', 'get', 'set'];

    /** Words whose brackets a statement follows, not a sum: if (x) /re/.test(y). */
    private const HEADS = ['if', 'while', 'for', 'with'];

    /** Just after one of those words; its bracket is kept as "?" until it closes. */
    private const HEAD = 'head';

    private const PAIRS = [')' => '(', ']' => '[', '}' => '{'];

    private const FORK = 'either';

    private const VALUE = 'value';

    private const NOT_VALUE = 'not';

    /** Just after a regular expression: a value, which no other value can follow on its line. */
    private const REGEX_ENDED = 'regex';

    /** Just after a division chosen where the slash could be either: a value has to follow. */
    private const DIVIDED = 'divided';

    /**
     * The script's comments, those every possible reading agrees on, and one hash of its tokens without them: the tokens in
     * order, and whether a line ends between two (JavaScript reads that). Null when nothing here reads it whole.
     *
     * @return array{comments: array<int, int>, tokens: string}|null comments: each one's first byte => the byte after it
     */
    public static function of(string $code): ?array
    {
        $live = [['at' => 0, 'open' => '', 'last' => self::NOT_VALUE, 'dot' => false, 'line' => false, 'comments' => [], 'hash' => '']];
        $done = [];
        $end = strlen($code);

        while ($live !== []) {
            // The reading furthest behind goes on, so two that come to the same place in the same state meet there.
            $key = 0;

            if (count($live) > 1) {
                foreach ($live as $index => $reading) {
                    $key = $reading['at'] < $live[$key]['at'] ? $index : $key;
                }
            }

            $reading = $live[$key];

            if ($reading['at'] >= $end) {
                if ($reading['open'] === '' && $reading['last'] !== self::DIVIDED) {
                    $done[] = $reading;
                }

                array_splice($live, $key, 1);

                continue;
            }

            $next = self::step($code, $reading);
            array_splice($live, $key, 1);

            foreach ($next as $one) {
                foreach ($live as $index => $other) {
                    if ($other['at'] === $one['at'] && $other['open'] === $one['open'] && $other['last'] === $one['last'] && $other['dot'] === $one['dot'] && $other['line'] === $one['line']) {
                        $live[$index] = self::met($other, $one);

                        continue 2;
                    }
                }

                $live[] = $one;
            }

            if (count($live) > self::MOST) {
                return null;
            }
        }

        if ($done === []) {
            return null;
        }

        $all = array_shift($done);

        foreach ($done as $one) {
            $all = self::met($all, $one);
        }

        return ['comments' => $all['comments'], 'tokens' => $all['hash']];
    }

    /**
     * Two readings as one: the comments both have, and both ones' tokens.
     *
     * @param  array{at: int, open: string, last: string, dot: bool, line: bool, comments: array<int, int>, hash: string}  $a
     * @param  array{at: int, open: string, last: string, dot: bool, line: bool, comments: array<int, int>, hash: string}  $b
     * @return array{at: int, open: string, last: string, dot: bool, line: bool, comments: array<int, int>, hash: string}
     */
    private static function met(array $a, array $b): array
    {
        $hashes = [$a['hash'], $b['hash']];
        sort($hashes);
        $a['comments'] = array_intersect_assoc($a['comments'], $b['comments']);
        $a['hash'] = hash('xxh128', implode('|', $hashes));

        return $a;
    }

    /**
     * The reading a token further: none when it can't go on, two at a slash that could be either.
     *
     * @param  array{at: int, open: string, last: string, dot: bool, line: bool, comments: array<int, int>, hash: string}  $on
     * @return list<array{at: int, open: string, last: string, dot: bool, line: bool, comments: array<int, int>, hash: string}>
     */
    private static function step(string $code, array $on): array
    {
        $at = $on['at'];

        if (str_ends_with($on['open'], '`')) {
            if (preg_match(self::TEXT, $code, $m, 0, $at) !== 1) {
                return [];
            }

            $to = $at + strlen($m[0]);

            if (($code[$to] ?? '') === '`') {
                $on['open'] = substr($on['open'], 0, -1);

                return [self::after($on, $m[0].'`', self::VALUE)];
            }

            if (substr($code, $to, 2) !== '${') {
                return [];
            }

            $on['open'] .= '{';

            return [self::after($on, $m[0].'${', self::NOT_VALUE)];
        }

        if ($code[$at] === '/' && ($code[$at + 1] ?? '') !== '/' && ($code[$at + 1] ?? '') !== '*') {
            $either = $on['last'] === self::FORK;
            $next = [];

            if ($either || $on['last'] === self::VALUE || $on['last'] === self::REGEX_ENDED) {
                $next[] = self::after($on, ($code[$at + 1] ?? '') === '=' ? '/=' : '/', $either ? self::DIVIDED : self::NOT_VALUE);
            }

            if (($either || $on['last'] === self::NOT_VALUE) && preg_match(self::REGEX, $code, $m, 0, $at) === 1) {
                $next[] = self::after($on, $m[0], self::REGEX_ENDED);
            }

            return $next;
        }

        if (preg_match(self::TOKEN, $code, $m, PREG_UNMATCHED_AS_NULL, $at) !== 1) {
            return [];
        }

        $text = $m[0];

        if ($m['space'] !== null || $m['comment'] !== null) {
            if ($m['comment'] !== null) {
                $on['comments'][$at] = $at + strlen($text);
            }

            $on['at'] = $at + strlen($text);
            $on['line'] = $on['line'] || str_contains($text, "\n");

            return [$on];
        }

        $operand = $m['string'] !== null || $m['number'] !== null || $m['word'] !== null || $m['template'] !== null;

        // A regular expression with a value right after it was a division; a division with none after it, a regular expression.
        if ($on['last'] === self::REGEX_ENDED && ! $on['line'] && ($m['string'] !== null || $m['number'] !== null || ($m['word'] !== null && ! in_array($text, ['in', 'instanceof', 'of'], true)))) {
            return [];
        }

        if ($on['last'] === self::DIVIDED && ! $operand && ! in_array($text, ['(', '[', '{', '+', '-', '++', '--', '!', '~'], true)) {
            return [];
        }

        if ($m['template'] !== null) {
            $on['open'] .= '`';

            return [self::after($on, $text, self::NOT_VALUE)];
        }

        if ($m['word'] !== null) {
            $last = match (true) {
                $on['dot'] => self::VALUE,
                in_array($text, self::HEADS, true) => self::HEAD,
                $text === 'await' && $on['last'] === self::HEAD => self::HEAD, // for await (
                in_array($text, self::BEFORE_VALUE, true) => self::NOT_VALUE,
                in_array($text, self::EITHER, true) => self::FORK,
                default => self::VALUE,
            };

            return [self::after($on, $text, $last)];
        }

        if ($m['sign'] === null) {
            return [self::after($on, $text, self::VALUE)];
        }

        // An HTML-like comment, which only an old-style script has: nothing here says which this file is.
        if (($text === '<' && substr($code, $at, 4) === '<!--') || ($text === '--' && ($code[$at + 2] ?? '') === '>')) {
            return [];
        }

        if ($text === '(' && $on['last'] === self::HEAD) {
            $on['open'] .= '?';
        } elseif ($text === ')' && str_ends_with($on['open'], '?')) {
            $on['open'] = substr($on['open'], 0, -1);

            return [self::after($on, $text, self::NOT_VALUE)];
        } elseif (in_array($text, self::PAIRS, true)) {
            $on['open'] .= $text;
        } elseif (isset(self::PAIRS[$text])) {
            if (! str_ends_with($on['open'], self::PAIRS[$text])) {
                return [];
            }

            $on['open'] = substr($on['open'], 0, -1);
        }

        return [self::after($on, $text, match ($text) {
            '}', '++', '--' => self::FORK,
            ')', ']' => self::VALUE,
            default => self::NOT_VALUE,
        })];
    }

    /**
     * The reading with this token behind it.
     *
     * @param  array{at: int, open: string, last: string, dot: bool, line: bool, comments: array<int, int>, hash: string}  $on
     * @return array{at: int, open: string, last: string, dot: bool, line: bool, comments: array<int, int>, hash: string}
     */
    private static function after(array $on, string $token, string $last): array
    {
        $on['hash'] = hash('xxh128', $on['hash'].($on['line'] ? "\n" : ' ').strlen($token).':'.$token);
        $on['at'] += strlen($token);
        $on['last'] = $last;
        $on['dot'] = $token === '.' || $token === '?.';
        $on['line'] = false;

        return $on;
    }
}
