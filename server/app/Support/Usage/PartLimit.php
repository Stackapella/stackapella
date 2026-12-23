<?php

declare(strict_types=1);

namespace App\Support\Usage;

use App\Exceptions\Refusal;
use App\Models\Group;
use App\Models\GroupSong;
use App\Models\Part;
use App\Models\Project;
use App\Models\Take;
use App\Models\Template;
use App\Models\User;
use App\Support\Flags;
use App\Support\Groups\ChoirPlans;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Carbon;

/**
 * Parts on your own songs: 2 free, unlimited with Plus (docs/plus-value-plan.md, feature 1; Hillel, 2026-12-21: "free
 * gets 2 tracks, plus is unlimited"). Behind the `part_limit` switch, on from the start; off, nothing here refuses.
 *
 * A recorded part is a part with a take that didn't fail and isn't in the bin, voice or instrument; the practice voice,
 * guides, AI parts and the chords are never parts. An own song is the owner's project with no template, or a template
 * of their own that isn't a song we gave them, a song kept from a course (`settings.fromLesson`) aside, and a choir's
 * own song while a choir plan covers it. Library songs, someone else's public arrangement (that's learning) and lessons
 * are never limited.
 *
 * Only a new part's first take is gated (takes.create), so every part that already has one is grandfathered with no
 * backfill, and a part made on a device before the switch day is exempt (a guest's offline songs). The owner's plan
 * decides, as every usage rule: a singer on a Plus member's song is never limited.
 */
final class PartLimit
{
    public const FLAG = 'part_limit';

    public function __construct(private readonly Plans $plans, private readonly Flags $flags, private readonly ChoirPlans $choirPlans) {}

    public function on(): bool
    {
        return $this->flags->exists(self::FLAG) && $this->flags->on(self::FLAG);
    }

    /** The owner's limit: the free plan's 2, or null with Plus and while the switch is off. */
    public function limit(?User $owner): ?int
    {
        if (! $this->on()) {
            return null;
        }

        $limit = config('usage.plans.'.($owner === null ? 'free' : $this->plans->plan($owner)).'.parts');

        return is_int($limit) ? $limit : null;
    }

    /** The day it went on, from its start (UTC). */
    public static function since(): Carbon
    {
        return Carbon::parse((string) config('usage.part_limit_since'), 'UTC')->startOfDay();
    }

    /**
     * auth.config's `partLimit`: null while the switch is off; `limit` null with Plus; `choirSongs`, their own
     * arrangements a choir plan covers (never limited), so the app asks the same as the server.
     *
     * @return array{limit: int|null, since: string, choirSongs: list<string>}|null
     */
    public function forApp(?User $user): ?array
    {
        if (! $this->on()) {
            return null;
        }

        $limit = $this->limit($user);

        return ['limit' => $limit, 'since' => self::since()->toDateString(), 'choirSongs' => $user === null || $limit === null ? [] : $this->choirSongs($user)];
    }

    /**
     * Whether the project is one of its owner's own songs, the songs the limit counts on.
     */
    public function ownSong(Project $project): bool
    {
        $fromLesson = $project->settings['fromLesson'] ?? null;

        if ((is_string($fromLesson) && $fromLesson !== '') || $fromLesson === true) {
            return false;
        }

        if ($project->template_slug === null) {
            return true;
        }

        $template = Template::query()->where('slug', $project->template_slug)->where('owner_id', $project->user_id)->first();

        return $template !== null && ! $template->isGiven() && ! $this->choirCovered($template);
    }

    /**
     * A take is about to start on this part: 403 plus_required (reason part_limit, with `limit` and `used`) when it would
     * be a new recorded part past the owner's limit on an own song. Returns whether it starts a new part on an own song
     * (the read's own_part_new count), on either plan.
     */
    public function ensureMayRecord(Part $part, User $owner): bool
    {
        $project = $part->project;

        if (self::recorded()->where('part_id', $part->id)->exists() || ! $this->ownSong($project)) {
            return false;
        }

        $limit = $this->limit($owner);
        $made = $part->device_created_at ?? $part->created_at;

        if ($limit === null || ($made !== null && $made->lt(self::since()))) {
            return true;
        }

        $used = self::recorded()->where('project_id', $project->id)->where('part_id', '!=', $part->id)->distinct()->count('part_id');

        if ($used >= $limit) {
            throw new Refusal(403, 'plus_required', ['reason' => 'part_limit', 'limit' => $limit, 'used' => $used]);
        }

        return true;
    }

    /**
     * A flight sung over the singer's own earlier ones, in Fly the Song (Hillel, 2026-12-23: "the 3rd track requires plus"): the same limit, on any
     * song, since what it counts is the harmony built in the game. Learning every part of a library song in Sing stays free (ownSong). `layer`
     * is the app's own word: a client that leaves it out isn't caught.
     */
    public function ensureMayLayer(int $layer, User $owner): void
    {
        $limit = $this->limit($owner);

        if ($limit !== null && $layer > $limit) {
            throw new Refusal(403, 'plus_required', ['reason' => 'part_limit', 'limit' => $limit, 'used' => $layer - 1]);
        }
    }

    /**
     * Their own arrangements shared with a choir group a plan covers (with choir_seats off, any group: its leader's Plus
     * covered it), as slugs, for the app.
     *
     * @return list<string>
     */
    public function choirSongs(User $user): array
    {
        return array_values(Template::query()->where('owner_id', $user->id)->whereNull('deleted_at')
            ->whereIn('id', GroupSong::query()->select('template_id'))->get()
            ->filter(fn (Template $template): bool => $this->choirCovered($template))
            ->map(static fn (Template $template): string => $template->slug)->sort()->values()->all());
    }

    /** A choir's own song: shared with a group whose plan isn't paused (with choir_seats off, any group). */
    private function choirCovered(Template $template): bool
    {
        $groups = Group::query()->whereIn('id', GroupSong::query()->where('template_id', $template->id)->select('group_id'))->get();

        if ($groups->isEmpty()) {
            return false;
        }

        return ! $this->choirPlans->on() || $groups->contains(fn (Group $group): bool => $this->choirPlans->status($group) !== 'paused');
    }

    /**
     * Takes that make a part recorded: not failed, not in the bin.
     *
     * @return Builder<Take>
     */
    private static function recorded(): Builder
    {
        return Take::query()->where('status', '!=', Take::FAILED)->whereNull('binned_at');
    }
}
