<?php

declare(strict_types=1);

namespace App\Actions\Sets;

use App\Actions\Counts\RecordCounts;
use App\Models\Group;
use App\Models\GroupSong;
use App\Models\SetLink;
use App\Models\Template;
use App\Support\Flags;

/**
 * A choir group started from a set (director path fix 3, "Run this as a choir group"): the set's songs that are open
 * where the director is go into the new group, in the set's order, as groups.songs.create would share them. A code that
 * isn't a set, or the switch off, adds nothing and never stops the group being made.
 */
final class ShareSetIntoGroup
{
    public function __construct(private readonly Flags $flags, private readonly ShowSet $sets, private readonly RecordCounts $counts) {}

    /** The songs shared. */
    public function handle(Group $group, string $code, string $country): int
    {
        $set = $this->flags->on('set_links') && preg_match('/^[A-Za-z0-9]{8}$/', $code) === 1
            ? SetLink::query()->where('code', $code)->first()
            : null;

        if ($set === null) {
            return 0;
        }

        $songs = array_values(array_unique(array_column($this->sets->view($set, $country, 'en')['items'], 'song')));
        $shared = 0;

        foreach ($songs as $slug) {
            $template = Template::query()->where('slug', $slug)->whereNull('owner_id')->whereNull('deleted_at')->whereNotNull('current_version_id')->first();

            if ($template !== null && GroupSong::query()->firstOrCreate(['group_id' => $group->id, 'template_id' => $template->id])->wasRecentlyCreated) {
                $shared++;
            }
        }

        if ($shared > 0) {
            $this->counts->server('set_to_group', true, $country === '' ? null : $country);
        }

        return $shared;
    }
}
