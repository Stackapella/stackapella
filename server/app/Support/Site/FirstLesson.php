<?php

declare(strict_types=1);

namespace App\Support\Site;

/**
 * Lesson 1 as the app's home card has it, for the pages that draw it (components/site/lesson-card): its unit, its name and how many lessons the
 * unit has, from the beginner course's own file in the page's language; null when there is no course to read.
 */
final class FirstLesson
{
    /** About how long it takes, as the site says it everywhere (landing.hero.try_note, singingTest.result.lessonOne). */
    public const MINUTES = 2;

    /** @return array{unit: string, title: string, lessons: int}|null */
    public static function read(): ?array
    {
        $file = rtrim((string) config('app.web_path'), '/').'/course/course.json';
        $course = is_file($file) ? json_decode((string) file_get_contents($file), true) : null;
        $unit = is_array($course) ? (((array) ($course['units'] ?? []))[0] ?? null) : null;
        $lessons = is_array($unit) ? (array) ($unit['lessons'] ?? []) : [];
        if (! is_array($unit) || ! is_array($lessons[0] ?? null)) {
            return null;
        }

        return ['unit' => self::said($unit['title'] ?? ''), 'title' => self::said($lessons[0]['title'] ?? ''), 'lessons' => count($lessons)];
    }

    private static function said(mixed $words): string
    {
        return is_array($words) ? (string) ($words[app()->getLocale()] ?? $words['en'] ?? '') : (string) $words;
    }

    /**
     * Where a lesson stands on the drawn path of its unit, in hundredths of the drawing: `$at` is 0 at the first, 1 at the last.
     *
     * @return array{x: float, y: float}
     */
    private static function onPath(float $at): array
    {
        return ['x' => round(12.5 + 75 * $at, 2), 'y' => round(52 + 16 * cos(M_PI * (0.2 + 1.9 * $at)), 2)];
    }

    /** @return non-empty-list<array{x: float, y: float}> each of the unit's lessons, in order */
    public static function places(int $lessons): array
    {
        return array_map(static fn (int $i): array => self::onPath($i / max(1, $lessons - 1)), range(0, max(1, $lessons - 1)));
    }

    /** The path itself, as an svg polyline's points. */
    public static function path(): string
    {
        return implode(' ', array_map(static fn (int $i): string => implode(',', self::onPath($i / 40)), range(0, 40)));
    }
}
