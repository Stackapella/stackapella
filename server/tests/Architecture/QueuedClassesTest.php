<?php

declare(strict_types=1);

namespace Tests\Architecture;

use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Support\Facades\File;
use ReflectionClass;
use Symfony\Component\Finder\SplFileInfo;
use Tests\TestCase;

/**
 * What the queue holds outlives a release: the app as it was goes on queueing until the new one has taken over, and the
 * new workers then run what it queued. A class deleted (or renamed) in the same release that stops using it is gone when
 * they do, and the job is lost (MakeSongCard, 2026-12-24, Sentry PHP-LARAVEL-N). So every queued class is on a list, and
 * one taken away is noticed here first. The rule: docs/conventions.md, "Jobs and scheduling".
 */
final class QueuedClassesTest extends TestCase
{
    private const LIST = __DIR__.'/queued-classes.txt';

    public function test_a_queued_class_stays_for_a_release_after_its_last_use(): void
    {
        $listed = array_values(array_filter(array_map(trim(...), (array) file(self::LIST)), static fn (string $line): bool => $line !== '' && ! str_starts_with($line, '#')));
        $queued = $this->queued();
        $this->assertContains('App\Jobs\ProcessTake', $queued, 'the scan finds the jobs');

        $this->assertSame([], array_values(array_diff($listed, $queued)), 'Gone, but a worker may still be handed one that the release before this queued. Keep the class (its work too, or an empty handle()) '
            .'until the release after the one that stops queueing it is live, then take it off tests/Architecture/queued-classes.txt.');
        $this->assertSame([], array_values(array_diff($queued, $listed)), 'New: add it to tests/Architecture/queued-classes.txt, so that it isn\'t deleted too soon one day.');
    }

    /**
     * Every class of the app that goes on the queue itself: jobs, emails, notifications.
     *
     * @return list<string>
     */
    private function queued(): array
    {
        $classes = array_map(static fn (SplFileInfo $file): string => 'App\\'.str_replace('/', '\\', substr($file->getRelativePathname(), 0, -4)),
            array_filter(File::allFiles(app_path()), static fn (SplFileInfo $file): bool => $file->getExtension() === 'php'));

        return array_values(array_filter($classes, static fn (string $class): bool => is_subclass_of($class, ShouldQueue::class) && ! (new ReflectionClass($class))->isAbstract()));
    }
}
