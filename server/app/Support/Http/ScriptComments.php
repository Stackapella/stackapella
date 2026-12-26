<?php

declare(strict_types=1);

namespace App\Support\Http;

/**
 * Where a script's comments are, for CommentFree: a walk from the first byte to the last, telling a regular expression from
 * a division by the token before it. It never judges its own work: ScriptReadings reads the same file another way, and the
 * browser suite asks Chrome (web/tests/comment-free.test.js). Pure (no config, no app), as StaticVersions is.
 */
final class ScriptComments
{
    /** Words an expression can follow, so a slash after one starts a regular expression. */
    private const BEFORE_VALUE = ['return', 'typeof', 'case', 'in', 'of', 'delete', 'void', 'throw', 'new', 'else', 'do', 'yield', 'await', 'instanceof'];

    /** @return list<array{int, int}>|null each comment's first byte and the byte after it; null when the walk loses its way */
    public static function in(string $code): ?array
    {
        $end = strlen($code);
        $at = 0;
        $open = [];
        $found = [];
        $value = false; // the last token ends a value, so a slash divides it

        while ($at < $end) {
            if ($open !== [] && $open[count($open) - 1] === '`') {
                $at += strcspn($code, '\\`$', $at);

                if ($at >= $end) {
                    return null;
                }

                if ($code[$at] === '`') {
                    array_pop($open);
                    $value = true;
                    $at++;
                } elseif ($code[$at] === '\\') {
                    $at += 2;
                } elseif (substr($code, $at, 2) === '${') {
                    $open[] = '{';
                    $value = false;
                    $at += 2;
                } else {
                    $at++;
                }

                continue;
            }

            $char = $code[$at];
            $next = $code[$at + 1] ?? '';

            if (ctype_space($char)) {
                $at += strspn($code, " \t\n\v\f", $at) ?: 1;
            } elseif ($char === '/' && $next === '/') {
                $from = $at;
                $at += strcspn($code, "\n", $at);
                $found[] = [$from, $at];
            } elseif ($char === '/' && $next === '*') {
                $close = strpos($code, '*/', $at + 2);

                if ($close === false) {
                    return null;
                }

                $found[] = [$at, $close + 2];
                $at = $close + 2;
            } elseif ($char === '"' || $char === "'") {
                for ($at++; $at < $end && $code[$at] !== $char; $at++) {
                    $at += strcspn($code, "\\\n".$char, $at);

                    if ($at >= $end || $code[$at] === "\n") {
                        return null;
                    }

                    if ($code[$at] === $char) {
                        break;
                    }

                    $at++; // the escaped character
                }

                $at++;
                $value = true;
            } elseif ($char === '`' || $char === '{') {
                $open[] = $char;
                $value = false;
                $at++;
            } elseif ($char === '}') {
                if (array_pop($open) === null) {
                    return null;
                }

                $value = true;
                $at++;
            } elseif ($char === '/' && ! $value) {
                $class = false;

                for ($at++; ; $at++) {
                    $char = $code[$at] ?? "\n";

                    if ($char === "\n") {
                        return null;
                    }

                    if ($char === '\\') {
                        $at++;
                    } elseif ($char === '[') {
                        $class = true;
                    } elseif ($char === ']') {
                        $class = false;
                    } elseif ($char === '/' && ! $class) {
                        break;
                    }
                }

                $at++;
                $value = true;
            } elseif (ctype_alnum($char) || $char === '_' || $char === '$' || $char === '#' || ord($char) > 127) {
                $from = $at;

                do {
                    $at++;
                } while ($at < $end && (ctype_alnum($code[$at]) || $code[$at] === '_' || $code[$at] === '$' || ord($code[$at]) > 127));

                $value = ! in_array(substr($code, $from, $at - $from), self::BEFORE_VALUE, true);
            } else {
                $value = $char === ')' || $char === ']';
                $at++;
            }
        }

        return $open === [] ? $found : null;
    }
}
