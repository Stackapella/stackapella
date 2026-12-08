<?php

declare(strict_types=1);

namespace App\Actions\Courses;

use App\Actions\Voices\LendVoice;
use App\Actions\Voices\VolunteerAbuse;
use App\Enums\SubmissionStatus;
use App\Models\AuditLog;
use App\Models\BetaAssignment;
use App\Models\BetaSinger;
use App\Models\CourseClip;
use App\Models\Report;
use App\Models\User;
use App\Services\DigitalOcean\CdnPurge;
use Illuminate\Support\Facades\Storage;

/**
 * The courses' real-voice clips (Hillel: "re-use the singer feature in admin to request singers to
 * record these missing parts"): the courses define them in web/course/plus/clips.json, each by a
 * slot id that never changes; the templates sync loads them; a beta singer records one like a part;
 * accepting it publishes it to the CDN, credited, and a course step plays it from
 * courses.clips.list (else its own fallback).
 */
final class CourseClips
{
    public function __construct(private readonly CdnPurge $cdn) {}

    /**
     * Loads clips.json: new slots made, changed briefs updated, slots gone from the file retired
     * (kept for what was recorded). A missing file is no clips. Answers the problems, by slot.
     *
     * @return list<string>
     */
    public function sync(): array
    {
        $path = (string) config('templates.clips');

        if (! is_file($path)) {
            return [];
        }

        $file = json_decode((string) file_get_contents($path), true);

        if (! is_array($file) || ! is_array($file['clips'] ?? null)) {
            return ['clips.json: no "clips" list'];
        }

        $problems = [];
        $seen = [];

        foreach ($file['clips'] as $i => $clip) {
            $problem = self::problem($clip);
            $slot = is_array($clip) && is_string($clip['id'] ?? null) ? $clip['id'] : "#{$i}";

            if ($problem === null && isset($seen[$slot])) {
                $problem = 'the id is used twice';
            }

            if ($problem !== null) {
                $problems[] = "clips.json {$slot}: {$problem}";

                continue;
            }

            /** @var array{id: string, course: string, lesson?: string, step?: int, sing: array<string, string>, pitch?: array<string, int>, seconds: int|float, style?: string, voices?: string|list<string>, used?: list<string>} $clip */
            $seen[$slot] = true;
            $row = CourseClip::query()->where('slot', $slot)->first() ?? new CourseClip;
            $row->forceFill([
                'slot' => $slot,
                'course_id' => $clip['course'],
                'lesson_id' => $clip['lesson'] ?? ($clip['used'][0] ?? null),
                'step' => $clip['step'] ?? null,
                'brief' => [
                    'sing' => $clip['sing'],
                    'pitch' => $clip['pitch'] ?? null,
                    'seconds' => (float) $clip['seconds'],
                    'style' => $clip['style'] ?? null,
                    'voices' => $clip['voices'] ?? 'any',
                    // Who can sing it (the file's `skills`): Lend your voice offers it to them.
                    'skill' => is_string($clip['skill'] ?? null) ? $clip['skill'] : 'any',
                    'used' => array_values($clip['used'] ?? []),
                    // Something to say: the exact words, read from the screen. Else it's sung.
                    'say' => is_string($clip['say'] ?? null) ? trim($clip['say']) : null,
                    // Whose lessons play it: a language, or any.
                    'language' => is_string($clip['language'] ?? null) ? $clip['language'] : 'any',
                    // What the app checks before it's sent: `sung` for long enough, or only its `level` (speech, a breath).
                    // What a learner gets until it's recorded: the guide voice's notes, words, or the question left out.
                    'fallback' => is_array($clip['fallback'] ?? null) ? $clip['fallback'] : null,
                    'check' => isset($clip['say']) ? 'level' : (is_string($clip['check'] ?? null) ? $clip['check'] : 'sung'),
                ],
                'retired_at' => null,
            ])->save();
        }

        CourseClip::query()->whereNotIn('slot', array_keys($seen))->whereNull('retired_at')->update(['retired_at' => now()]);

        return [...$problems, ...self::sessionProblems($file, array_keys($seen))];
    }

    /**
     * What's wrong with one entry of clips.json, or null.
     */
    private static function problem(mixed $clip): ?string
    {
        $pitch = is_array($clip) ? ($clip['pitch'] ?? null) : null;

        return match (true) {
            ! is_array($clip) => 'not an object',
            ! is_string($clip['id'] ?? null) || preg_match('/^[a-z0-9-]+\.[a-z0-9-]+$/', $clip['id']) !== 1 => 'the id must be "<course>.<name>", lower case',
            ! is_string($clip['course'] ?? null) || ! str_starts_with($clip['id'], $clip['course'].'.') => 'the course must be the id\'s first part',
            ! is_array($clip['sing'] ?? null) || ! is_string($clip['sing']['en'] ?? null) || trim($clip['sing']['en']) === '' => 'it needs sing.en',
            ! is_numeric($clip['seconds'] ?? null) || (float) $clip['seconds'] <= 0 || (float) $clip['seconds'] > 120 => 'seconds must be more than 0 and at most 120',
            $pitch !== null && ! (is_array($pitch) && (is_int($pitch['step'] ?? null) || (is_int($pitch['low'] ?? null) && is_int($pitch['high'] ?? null) && $pitch['low'] <= $pitch['high']))) => 'pitch must be { "step" } or { "low", "high" }',
            isset($clip['say']) && (! is_string($clip['say']) || trim($clip['say']) === '' || mb_strlen($clip['say']) > 1000) => 'say must be the words to read, at most 1000 letters',
            isset($clip['language']) && (! is_string($clip['language']) || preg_match('/^(any|[a-z]{2})$/', $clip['language']) !== 1) => 'language must be "any" or two letters',
            isset($clip['say']) && in_array($clip['language'] ?? 'any', ['any'], true) => 'something to say needs its language',
            isset($clip['check']) && ! in_array($clip['check'], ['sung', 'level'], true) => 'check must be "sung" or "level"',
            isset($clip['voices']) && $clip['voices'] !== 'any' && ! (is_array($clip['voices']) && array_filter($clip['voices'], 'is_string') === $clip['voices']) => 'voices must be "any" or a list',
            default => null,
        };
    }

    /** The sessions until clips.json lists its own (`sessions`), as Admin had them. */
    private const SESSIONS = [
        ['id' => 'pop', 'name' => ['en' => 'Pop\'s tone colours and styled line'], 'minutes' => 20, 'clips' => ['pop.breathy', 'pop.bright', 'pop.twang', 'pop.styled']],
        ['id' => 'breath', 'name' => ['en' => 'Breath onsets and ends'], 'minutes' => 20, 'clips' => ['breath.onset-balanced', 'breath.onset-breathy', 'breath.onset-hard', 'breath.end-steady', 'breath.end-ranout']],
        ['id' => 'yodel', 'name' => ['en' => 'Yodeling\'s flips'], 'minutes' => 20, 'clips' => ['yodel.hook-clean', 'yodel.hook-slid', 'yodel.roll-clean', 'yodel.roll-smeared']],
        ['id' => 'vibrato', 'name' => ['en' => 'Vibrato'], 'minutes' => 20, 'clips' => ['vibrato.straight', 'vibrato.natural', 'vibrato.wobble', 'vibrato.straight-high', 'vibrato.natural-high', 'vibrato.bloom', 'vibrato.wide', 'vibrato.steered']],
    ];

    /**
     * The recording sessions (clips.json `sessions`), most useful first: the clips one singer records in one sitting, in
     * order, so a new set of voices appears in Admin with no code. Only clips there to record.
     *
     * @return list<array{id: string, name: string, minutes: int, clips: list<string>}>
     */
    public static function sessions(): array
    {
        $path = (string) config('templates.clips');
        $file = is_file($path) ? json_decode((string) file_get_contents($path), true) : null;
        $listed = is_array($file) && is_array($file['sessions'] ?? null) ? $file['sessions'] : self::SESSIONS;
        $slots = CourseClip::query()->whereNull('retired_at')->pluck('slot')->all();
        $sessions = [];

        foreach ($listed as $session) {
            if (self::sessionProblem($session) !== null) {
                continue;
            }

            /** @var array{id: string, name: array<string, string>, minutes: int, clips: list<string>} $session */
            $clips = array_values(array_intersect($session['clips'], $slots));

            if ($clips !== []) {
                $sessions[] = ['id' => $session['id'], 'name' => $session['name'][app()->getLocale()] ?? $session['name']['en'], 'minutes' => $session['minutes'], 'clips' => $clips];
            }
        }

        return $sessions;
    }

    private static function sessionProblem(mixed $session): ?string
    {
        return match (true) {
            ! is_array($session) => 'not an object',
            ! is_string($session['id'] ?? null) || preg_match('/^[a-z0-9-]{1,40}$/', $session['id']) !== 1 => 'it needs an id, lower case',
            ! is_array($session['name'] ?? null) || ! is_string($session['name']['en'] ?? null) || trim($session['name']['en']) === '' => 'it needs name.en',
            ! is_int($session['minutes'] ?? null) || $session['minutes'] < 1 || $session['minutes'] > 600 => 'minutes must be a whole number, 1 to 600',
            ! is_array($session['clips'] ?? null) || $session['clips'] === [] || array_filter($session['clips'], 'is_string') !== $session['clips'] || ! array_is_list($session['clips']) => 'it needs its clips, in order',
            count(array_unique($session['clips'])) !== count($session['clips']) => 'a clip is in it twice',
            default => null,
        };
    }

    /**
     * @param  array<mixed>  $file
     * @param  list<string>  $slots
     * @return list<string>
     */
    private static function sessionProblems(array $file, array $slots): array
    {
        if (! isset($file['sessions'])) {
            return [];
        }

        if (! is_array($file['sessions'])) {
            return ['clips.json: sessions isn\'t a list'];
        }

        $problems = [];
        $seen = [];

        foreach ($file['sessions'] as $i => $session) {
            $id = is_array($session) && is_string($session['id'] ?? null) ? $session['id'] : "#{$i}";
            $problem = self::sessionProblem($session) ?? (isset($seen[$id]) ? 'the id is used twice' : null);
            $seen[$id] = true;

            if ($problem === null && is_array($session) && ($missing = array_diff((array) $session['clips'], $slots)) !== []) {
                $problem = 'no clip called '.implode(', ', $missing);
            }

            if ($problem !== null) {
                $problems[] = "clips.json session {$id}: {$problem}";
            }
        }

        return $problems;
    }

    /**
     * courses.clips.list: a course's published clips, for its steps.
     *
     * @return list<array{slot: string, url: string, durationSeconds: float, credit: string|null, creditHandle: string|null, creditStyle: string|null, language: string, say: string|null, asked: bool}>
     */
    public function published(string $courseId): array
    {
        return array_values(CourseClip::query()->with('submission.assignment.singer.user')->where('course_id', $courseId)->whereNotNull('media_key')->orderBy('slot')->get()
            ->map(static function (CourseClip $clip): array {
                $singer = $clip->submission?->assignment->singer;

                return [
                    'slot' => $clip->slot,
                    'url' => Storage::disk('media')->url((string) $clip->media_key),
                    'durationSeconds' => round((int) $clip->frames / max(1, (int) $clip->sample_rate), 2),
                    'credit' => $singer instanceof BetaSinger ? $singer->credit() : null,
                    'creditHandle' => $singer instanceof BetaSinger ? $singer->creditHandle() : null,
                    // The clip's style (the slot's `sing.style`, such as beatbox or yodel), so the app
                    // can say "Beatbox by" instead of "Sung by".
                    'creditStyle' => is_string($clip->brief['style'] ?? null) ? $clip->brief['style'] : null,
                    // Whose lessons may play it (never English speech over a Spanish one), and a spoken one's words.
                    'language' => (string) ($clip->brief['language'] ?? 'any'),
                    'say' => $clip->brief['say'] ?? null,
                    // Whether we asked for it: the app offers Report beside a volunteer's voice, not our own host's.
                    'asked' => $singer instanceof BetaSinger && $clip->submission !== null && ! $singer->chose($clip->submission->assignment),
                ];
            })->all());
    }

    /**
     * admin.beta.clips.list: every clip, current ones first, with its status and who has it.
     *
     * @return list<array<string, mixed>>
     */
    public function forAdmin(): array
    {
        $assignments = BetaAssignment::query()->with(['singer', 'latestSubmission'])->whereNotNull('course_clip_id')->orderBy('id')->get()->groupBy('course_clip_id');
        $lessons = self::lessonTitles();
        $skills = array_column(LendVoice::skills(), 'words', 'id');
        // Open reports on each clip's voice (Lend your voice's moderation).
        $reports = Report::query()->where('reportable_type', (new CourseClip)->getMorphClass())->where('status', Report::OPEN)
            ->selectRaw('reportable_id, count(*) as n')->groupBy('reportable_id')->pluck('n', 'reportable_id');

        return array_values(CourseClip::query()->with('submission.assignment.singer.user')->orderByRaw('retired_at is not null')->orderBy('course_id')->orderBy('slot')->get()->sortBy(self::recordingOrder(array_keys($lessons)))
            ->map(static function (CourseClip $clip) use ($assignments, $reports, $lessons, $skills): array {
                /** @var BetaAssignment|null $latest the newest assignment of it */
                $latest = $assignments->get($clip->id)?->sortByDesc('id')->first();
                $sent = $latest?->latestSubmission !== null;
                $singer = $clip->submission?->assignment->singer;
                $mine = $assignments->get($clip->id) ?? collect();
                // A take Hillel hasn't decided on, the oldest first; and who's been asked and hasn't sent one (or was asked again).
                $review = $mine->first(static fn (BetaAssignment $a): bool => in_array($a->latestSubmission?->status, [SubmissionStatus::Processing, SubmissionStatus::Submitted, SubmissionStatus::InReview], true));
                $asked = $mine->filter(static fn (BetaAssignment $a): bool => $a->singer->isLive() && ($a->latestSubmission === null || in_array($a->latestSubmission->status, [SubmissionStatus::Retake, SubmissionStatus::Failed], true))
                    && ($a->claimed_at === null || $a->expires_at === null || $a->expires_at->isFuture()));

                return [
                    ...self::brief($clip),
                    // The special skill it needs (a yodeler), so nobody's asked for what they can't sing.
                    'skill' => ($clip->brief['skill'] ?? 'any') === 'any' ? null : ($skills[$clip->brief['skill']] ?? (string) $clip->brief['skill']),
                    'courseTitle' => self::courseTitle($clip->course_id),
                    // The lessons that play it; one nothing plays isn't worth anyone's time.
                    'lessons' => array_values(array_map(static fn (string $id): array => ['id' => $id, 'title' => $lessons[$id] ?? $id], array_unique(array_filter([...($clip->brief['used'] ?? []), ($clip->brief['used'] ?? []) === [] ? $clip->lesson_id : null], 'is_string')))),
                    'fallback' => $clip->brief['fallback'] ?? null,
                    // Its one state, for Admin's Recordings.
                    'state' => match (true) {
                        $review !== null => 'review',
                        $clip->media_key !== null => 'live',
                        $asked->isNotEmpty() => 'asked',
                        default => 'needs',
                    },
                    'reviewId' => $review?->latestSubmission?->sqid(),
                    'asked' => $asked->map(static fn (BetaAssignment $a): array => ['singerId' => $a->singer->sqid(), 'name' => $a->singer->name, 'at' => ($a->asked_at ?? $a->claimed_at ?? $a->created_at)?->utc()->toIso8601ZuluString()])->values()->all(),
                    'retired' => $clip->retired_at !== null,
                    'reports' => (int) ($reports[$clip->id] ?? 0),
                    'status' => match (true) {
                        $clip->media_key !== null => 'published',
                        $sent => 'submitted',
                        $latest !== null => 'assigned',
                        default => 'open',
                    },
                    'assignee' => $latest !== null ? ['singerId' => $latest->singer->sqid(), 'name' => $latest->singer->name] : null,
                    'published' => $clip->media_key !== null ? [
                        'url' => Storage::disk('media')->url($clip->media_key),
                        'durationSeconds' => round((int) $clip->frames / max(1, (int) $clip->sample_rate), 2),
                        'credit' => $singer instanceof BetaSinger ? $singer->credit() : null,
                        'singer' => $singer instanceof BetaSinger && $singer->name !== '' ? $singer->name : null,
                    ] : null,
                ];
            })->all());
    }

    /**
     * A course's name, from its catalogue entry (web/course/plus/courses.json), else its id.
     */
    /**
     * admin.beta.clips.delete: a clip's published voice comes down (the synth plays again), audited;
     * for abuse, the volunteer who sang it can't claim again (Lend your voice, slice 3).
     */
    public function remove(CourseClip $clip, User $admin, bool $abuse, ?string $ip): void
    {
        $key = $clip->media_key;

        if ($key === null) {
            return;
        }

        if ($abuse) {
            VolunteerAbuse::block($clip->submission()->with('assignment.singer')->first(), $admin, $ip);
        }

        AuditLog::record('beta.clip_removed', null, $admin, before: ['slot' => $clip->slot, 'media_key' => $key, 'submission' => $clip->beta_submission_id], reason: $abuse ? 'abuse' : null, ip: $ip);
        $clip->forceFill(['media_key' => null, 'sample_rate' => null, 'frames' => null, 'published_at' => null, 'beta_submission_id' => null])->save();
        VolunteerAbuse::settleReports($clip);
        Storage::disk('media')->delete($key);
        $this->cdn->forget([$key]);
    }

    public static function courseTitle(string $courseId): string
    {
        static $titles = null;

        if ($titles === null) {
            $path = dirname(base_path()).'/web/course/plus/courses.json';
            $list = is_file($path) ? json_decode((string) file_get_contents($path), true) : null;
            $titles = [];
            // The beginner course, which has a file of its own.
            $beginner = dirname(base_path()).'/web/course/course.json';
            $first = is_file($beginner) ? json_decode((string) file_get_contents($beginner), true) : null;

            if (is_array($first) && is_string($first['id'] ?? null) && is_string($first['title']['en'] ?? null)) {
                $titles[$first['id']] = $first['title']['en'];
            }

            foreach (is_array($list) ? (array) ($list['courses'] ?? []) : [] as $course) {
                if (is_array($course) && is_string($course['id'] ?? null)) {
                    $titles[$course['id']] = is_string($course['title']['en'] ?? null) ? $course['title']['en'] : $course['id'];
                }
            }
        }

        return $titles[$courseId] ?? $courseId;
    }

    /**
     * The order to record them in (the coordinator, 2026-12-08): the beginner course first, as its lessons go, then each
     * other course in its session's order, where a clip may lean on the one before. Retired ones last, as they came.
     *
     * @param  list<string>  $lessons  every lesson's id, in order
     * @return callable(CourseClip): list<int|string>
     */
    private static function recordingOrder(array $lessons): callable
    {
        // The first song's days follow lesson 1.
        $song = array_values(array_filter($lessons, static fn (string $id): bool => str_starts_with($id, 'first-song-')));
        $course = array_values(array_diff($lessons, $song));
        $lesson = array_flip([...array_slice($course, 0, 1), ...$song, ...array_slice($course, 1)]);
        $place = array_flip(array_merge(...array_column(self::sessions(), 'clips')));

        return static fn (CourseClip $clip): array => [
            $clip->retired_at !== null ? 1 : 0,
            $clip->course_id === CourseClip::BEGINNER_COURSE ? 0 : 1,
            $clip->course_id,
            $clip->course_id === CourseClip::BEGINNER_COURSE ? $lesson[$clip->lesson_id] ?? PHP_INT_MAX : 0,
            $place[$clip->slot] ?? PHP_INT_MAX,
            $clip->slot,
        ];
    }

    /**
     * Every lesson's title by its id, in the courses that have clips and the beginner course (whose lessons may play
     * another course's).
     *
     * @return array<string, string>
     */
    private static function lessonTitles(): array
    {
        $root = dirname(base_path()).'/web/course';
        $list = is_file($root.'/plus/courses.json') ? json_decode((string) file_get_contents($root.'/plus/courses.json'), true) : null;
        $with = CourseClip::query()->distinct()->pluck('course_id')->all();
        $files = [$root.'/course.json', $root.'/first-song.json'];

        foreach (is_array($list) ? (array) ($list['courses'] ?? []) : [] as $course) {
            if (is_array($course) && in_array($course['id'] ?? null, $with, true) && is_string($course['file'] ?? null) && ! str_contains($course['file'], '..')) {
                $files[] = $root.'/plus/'.$course['file'];
            }
        }

        $titles = [];

        foreach ($files as $file) {
            $course = is_file($file) ? json_decode((string) file_get_contents($file), true) : null;

            foreach (is_array($course) ? (array) ($course['units'] ?? []) : [] as $unit) {
                foreach (is_array($unit) ? (array) ($unit['lessons'] ?? []) : [] as $lesson) {
                    if (is_array($lesson) && is_string($lesson['id'] ?? null) && is_string($lesson['title']['en'] ?? null)) {
                        $titles[$lesson['id']] = $lesson['title']['en'];
                    }
                }
            }
        }

        return $titles;
    }

    /**
     * A clip's brief as the singer and the admin see it.
     *
     * @return array<string, mixed>
     */
    public static function brief(CourseClip $clip): array
    {
        return [
            'id' => $clip->slot,
            'courseId' => $clip->course_id,
            'lessonId' => $clip->lesson_id,
            'step' => $clip->step,
            'sing' => (string) ($clip->brief['sing'][app()->getLocale()] ?? $clip->brief['sing']['en'] ?? ''),
            'pitch' => $clip->brief['pitch'] ?? null,
            'seconds' => (float) $clip->brief['seconds'],
            'style' => $clip->brief['style'] ?? null,
            'voices' => $clip->brief['voices'] ?? 'any',
            'say' => $clip->brief['say'] ?? null,
            'language' => (string) ($clip->brief['language'] ?? 'any'),
            'check' => (string) ($clip->brief['check'] ?? 'sung'),
        ];
    }
}
