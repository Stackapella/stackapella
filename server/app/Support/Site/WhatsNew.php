<?php

declare(strict_types=1);

namespace App\Support\Site;

use App\Support\Flags;
use App\Support\Languages\Dates;
use Illuminate\Support\Carbon;
use InvalidArgumentException;

/**
 * What's new (/whats-new): the entries in resources/whats-new/en.json, newest first, written by
 * hand when something people can use ships. Nothing behind a flag goes in until it's open, or it names that `flag`, and shows
 * once it's on for everyone. An entry may have a `picture` (a path without its .avif or .webp, 4:3) and a `link` into the app
 * with its `linkWords`. In Spanish, each line from
 * resources/whats-new/es.json (keyed by the English).
 */
final class WhatsNew
{
    /**
     * @return list<array{date: string, day: string, title: string, body: string, picture: string|null, link: string|null, linkWords: string}>
     */
    public static function entries(): array
    {
        $file = (string) config('content.whats_new');

        // An install without the content has no entries (config/content.php).
        if (! is_file($file)) {
            return [];
        }

        $entries = json_decode((string) file_get_contents($file), true, flags: JSON_THROW_ON_ERROR);

        if (! is_array($entries)) {
            throw new InvalidArgumentException('resources/whats-new/en.json must be a list.');
        }

        $entries = array_filter($entries, static fn (mixed $e): bool => ! isset($e['flag']) || app(Flags::class)->on((string) $e['flag']));

        // In another language, each title and body from the file beside it (resources/whats-new/<locale>.json, keyed by the
        // English, as the site's other words are), else the English.
        $locale = app()->getLocale();
        $words = $locale === 'en' ? [] : self::words(dirname($file).'/'.$locale.'.json');
        $say = static fn (string $english): string => $words[$english] ?? $english;
        $list = array_values(array_map(static fn (mixed $e): array => [
            'date' => (string) ($e['date'] ?? ''),
            'day' => Dates::dayMonthYear(Carbon::parse((string) ($e['date'] ?? ''))),
            'title' => $say((string) ($e['title'] ?? '')),
            'body' => $say((string) ($e['body'] ?? '')),
            'picture' => isset($e['picture']) ? (string) $e['picture'] : null,
            'link' => isset($e['link']) ? (string) $e['link'] : null,
            'linkWords' => $say((string) ($e['linkWords'] ?? '')),
        ], $entries));
        usort($list, static fn (array $a, array $b): int => strcmp($b['date'], $a['date']));

        return $list;
    }

    /**
     * A language's lines, keyed by the English, or none when it has no file yet.
     *
     * @return array<string, string>
     */
    private static function words(string $path): array
    {
        $map = is_file($path) ? json_decode((string) file_get_contents($path), true) : null;

        return is_array($map) ? array_filter($map, static fn (mixed $value, mixed $key): bool => is_string($key) && is_string($value), ARRAY_FILTER_USE_BOTH) : [];
    }
}
