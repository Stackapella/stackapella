<?php

declare(strict_types=1);

namespace App\Support\Mail;

use App\Models\User;

/**
 * The free course's next lesson for an account (docs/retention-plan.md, row 7): its first lesson without a star in its
 * saved progress or among the lessons the device finished signed out (a guest who did lesson 1 at the account wall is
 * sent to lesson 2). The verify email's and the welcome email's next lesson.
 */
final class NextLesson
{
    /**
     * @param  list<string>  $doneLessons
     * @return array{n: int, id: string, title: string}|null
     */
    public static function for(?User $user, array $doneLessons = []): ?array
    {
        $done = (array) ($user?->learning?->progress['lessons'] ?? []);
        $file = dirname(base_path()).'/web/course/course.json';
        $course = is_file($file) ? json_decode((string) file_get_contents($file), true) : null;
        $n = 0;

        foreach (is_array($course) ? (array) ($course['units'] ?? []) : [] as $unit) {
            foreach (is_array($unit) ? (array) ($unit['lessons'] ?? []) : [] as $lesson) {
                if (! is_array($lesson) || ! is_string($lesson['id'] ?? null)) {
                    continue;
                }

                $n++;

                if ((int) ($done[$lesson['id']]['stars'] ?? 0) > 0 || in_array($lesson['id'], $doneLessons, true)) {
                    continue;
                }

                $title = $lesson['title'] ?? '';
                $title = is_array($title) ? (string) ($title[app()->getLocale()] ?? $title['en'] ?? '') : (string) $title;

                return ['n' => $n, 'id' => $lesson['id'], 'title' => $title];
            }
        }

        return null;
    }
}
