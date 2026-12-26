<?php

declare(strict_types=1);

namespace App\Jobs;

use App\Mail\Account\ExportReady;
use App\Models\AiVoice;
use App\Models\BetaAssignment;
use App\Models\BetaSinger;
use App\Models\BetaSubmission;
use App\Models\CoachMessage;
use App\Models\CoachRating;
use App\Models\DataExport;
use App\Models\Engagement;
use App\Models\GroupMember;
use App\Models\Harmony;
use App\Models\OwnChoirVoice;
use App\Models\Part;
use App\Models\Project;
use App\Models\ProjectMember;
use App\Models\ReviewItem;
use App\Models\SecurityEvent;
use App\Models\Take;
use App\Models\Template;
use App\Models\TemplateRecording;
use App\Models\TemplateVersion;
use App\Models\User;
use App\Models\UserLearning;
use App\Support\Http\Hosts;
use App\Support\Ids;
use App\Support\Mail\MailPreferences;
use App\Support\Mail\NewsEmails;
use App\Support\Mixes\MixAccess;
use App\Support\Push\AppPushes;
use App\Support\Sharing\FlightVideos;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Database\Query\Builder;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;
use stdClass;
use Throwable;
use ZipArchive;

/**
 * Build one "Download my data" ZIP under exports/ in `private` (the bucket expires it after 7
 * days), then tell the person. Everything we hold about them (docs/legal privacy, "Your rights"):
 * the main files are shaped for reading, and records/ holds the rest, a file per kind. Each list
 * is written to a temporary file a few rows at a time, and a take's outline is never read, so a
 * heavy account fits in the job's memory.
 */
final class BuildExport implements ShouldQueue
{
    use Dispatchable;
    use InteractsWithQueue;
    use Queueable;

    public int $tries = 3;

    /** @var list<int> */
    public array $backoff = [60, 300];

    /** A very active account's export (thousands of links) can outlast the default worker's minute. */
    public int $timeout = 280;

    public function __construct(public readonly int $exportId)
    {
        $this->onQueue('long');
    }

    public function failed(?Throwable $e): void
    {
        DataExport::query()->whereKey($this->exportId)->where('status', 'preparing')->update(['status' => 'failed']);
    }

    public function handle(): void
    {
        $export = DataExport::query()->with('user')->find($this->exportId);

        if ($export === null || $export->status !== 'preparing') {
            return;
        }

        $user = $export->user;
        $path = (string) tempnam(sys_get_temp_dir(), 'export');
        $zip = new ZipArchive;
        $zip->open($path, ZipArchive::OVERWRITE);

        $zip->addFromString('account.json', (string) json_encode([
            'name' => $user->name,
            'handle' => $user->handle,
            'email' => $user->email,
            'locale' => $user->locale,
            'timezone' => $user->timezone,
            'bio' => $user->bio,
            'xHandle' => $user->x_handle,
            'blueskyHandle' => $user->bluesky_handle,
            'signInMethods' => array_keys(array_filter(['google' => $user->google_id !== null, 'apple' => $user->apple_id !== null, 'event_schedule' => $user->event_schedule_id !== null, 'password' => $user->password !== null])),
            'heardFrom' => $user->heard_from,
            // The country they last signed in from (Cloudflare's), never an address.
            'country' => $user->country,
            'onGlobalBoard' => $user->board_global_at !== null,
            'ref' => $user->ref,
            'ageConfirmedAt' => $user->age_confirmed_at?->utc()->toIso8601ZuluString(),
            'adultConfirmedAt' => $user->adult_confirmed_at?->utc()->toIso8601ZuluString(),
            'birthMonth' => $user->birth_month,
            'birthYear' => $user->birth_year,
            // The AI features setting (docs/ai-optional-plan.md) and when it was chosen; the band kept from the birth date.
            'aiFeatures' => $user->ai_features,
            'aiFeaturesAt' => $user->ai_features_at?->utc()->toIso8601ZuluString(),
            'aiFeaturesSource' => $user->ai_features_source,
            'ageBand' => $user->age_band,
            'practiceReminders' => ['on' => (bool) $user->reminder_enabled, 'days' => $user->reminder_days, 'time' => $user->reminder_time, 'timezone' => $user->reminder_timezone],
            'appPushes' => AppPushes::settings($user),
            'appearance' => $user->appearance,
            'tried' => $user->tried,
            // The account's first day, and the last day a return was counted for it (anonymous counts; only that day is kept).
            'firstDay' => $user->firstDay(),
            'nameAskedAt' => $user->name_asked_at?->utc()->toIso8601ZuluString(),
            'play' => isset($user->getAttributes()['play']) ? $user->play : null,
            'returnCountedOn' => isset($user->getAttributes()['back_on']) ? $user->back_on?->toDateString() : null,
            'ideaEmails' => (bool) ($user->getAttributes()['idea_emails'] ?? true),
            'choirEmail' => (bool) ($user->getAttributes()['choir_email'] ?? true),
            // The Plus badge on their shared songs, and trying new features early (docs/plus-value-plan.md, feature 11).
            'showPlusBadge' => (bool) ($user->getAttributes()['show_plus_badge'] ?? true),
            'earlyAccess' => (bool) ($user->getAttributes()['early_access'] ?? false),
            // Which emails come (Settings, and every email's footer link).
            'emails' => MailPreferences::view($user),
            // News by email: their answer, and of a yes when, where and to which words; null while they've given none.
            'newsEmails' => NewsEmails::kept($user),
            // The first song whose practice tracks they took free (tracks.claim).
            'freeTrackSong' => $user->getAttributes()['free_track_song'] ?? null,
            // The own songs whose mix they downloaded free (mixes.claim).
            'freeMixSongs' => MixAccess::projects($user),
            // The take their free flight video was made of (flightVideos.claim).
            'freeFlightVideo' => FlightVideos::take($user),
            'storePlusUntil' => $user->store_plus_until?->utc()->toIso8601ZuluString(),
            'schoolPlusUntil' => $user->school_plus_until?->utc()->toIso8601ZuluString(),
            'emailVerifiedAt' => $user->email_verified_at?->utc()->toIso8601ZuluString(),
            'hideProfile' => (bool) ($user->getAttributes()['hide_profile'] ?? false),
            'initials' => $user->getAttributes()['initials'] ?? null,
            'boardsName' => (string) ($user->getAttributes()['boards_name'] ?? 'name'),
            'publicProfileSince' => ($at = $user->getAttributes()['public_profile_at'] ?? null) !== null ? Carbon::parse($at)->utc()->toIso8601ZuluString() : null,
            'league' => ['tier' => $user->getAttributes()['league_tier'] ?? null, 'joinedAt' => ($at = $user->getAttributes()['league_joined_at'] ?? null) !== null ? Carbon::parse($at)->utc()->toIso8601ZuluString() : null],
            'plan' => $user->plan,
            'plus' => [
                'renewsAt' => $user->plus_renews_at?->utc()->toIso8601ZuluString(),
                'paidAt' => $user->plus_paid_at?->utc()->toIso8601ZuluString(),
                'endedAt' => $user->plus_ended_at?->utc()->toIso8601ZuluString(),
                'endedReason' => $user->plus_ended_reason,
                'pastDueUntil' => $user->past_due_until?->utc()->toIso8601ZuluString(),
                'card' => $user->pm_last_four !== null ? ['type' => $user->pm_type, 'lastFour' => $user->pm_last_four] : null,
            ],
            'coachSince' => ($at = $user->getAttributes()['coach_active_at'] ?? null) !== null ? Carbon::parse($at)->utc()->toIso8601ZuluString() : null,
            // The terms of use they agreed to, and when.
            'termsAccepted' => ['version' => $user->terms_version, 'at' => $user->terms_accepted_at?->utc()->toIso8601ZuluString()],
            'trialUsedAt' => $user->trial_used_at?->utc()->toIso8601ZuluString(),
            'joinedThroughEarlyAccess' => $user->early_access_link_id !== null,
            'plusPaidUntil' => $user->plus_paid_until?->utc()->toIso8601ZuluString(),
            'createdAt' => $user->created_at?->utc()->toIso8601ZuluString(),
        ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));

        // What we keep about their sign-ins, for abuse (raw IPs only for 30 days).
        $zip->addFromString('sign-ins.json', (string) json_encode(SecurityEvent::query()->where('user_id', $user->id)->orderBy('id')->get()->map(static fn (SecurityEvent $e): array => [
            'type' => $e->type->value,
            'ip' => $e->ip,
            'at' => $e->created_at->utc()->toIso8601ZuluString(),
        ])->all(), JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));

        // Every project, its parts, and each take as a link that works as long as the export (M4).
        $linksUntil = now()->addDays(DataExport::DAYS);
        $takeColumns = ['id', 'uuid', 'part_id', 'project_id', 'status', 'sample_rate', 'frames', 'file_key', 'binned_at', 'created_at'];
        $projects = Project::query()->where('user_id', $user->id)->lazyById(50)->map(static function (Project $project) use ($takeColumns, $linksUntil): array {
            $parts = Part::query()->where('project_id', $project->id)->orderBy('order')->get(['id', 'uuid', 'name', 'kind', 'order', 'current_take_id']);
            $takes = Take::query()->where('project_id', $project->id)->where('status', Take::READY)->orderBy('id')->get($takeColumns);
            $current = Take::query()->whereKey($parts->pluck('current_take_id')->filter()->all())->pluck('uuid', 'id');

            return [
                'id' => $project->uuid,
                'title' => $project->title,
                'bpm' => (float) $project->bpm,
                'key' => $project->music_key,
                'timeSignature' => $project->time_signature,
                'template' => $project->template_slug !== null ? ['id' => $project->template_slug, 'version' => $project->template_version] : null,
                'inBin' => $project->binned_at !== null,
                'parts' => $parts->map(static fn (Part $part): array => ['id' => $part->uuid, 'name' => $part->name, 'kind' => $part->kind, 'order' => $part->order, 'currentTakeId' => $current->get($part->current_take_id)])->all(),
                'takes' => $takes->map(static fn (Take $take): array => [
                    'id' => $take->uuid,
                    'part' => $parts->firstWhere('id', $take->part_id)?->name,
                    'sampleRate' => $take->sample_rate,
                    'frames' => $take->frames,
                    'recordedAt' => $take->created_at?->utc()->toIso8601ZuluString(),
                    'inBin' => $take->binned_at !== null,
                    'flac' => Storage::disk('private')->temporaryUrl((string) $take->file_key, $linksUntil),
                ])->values()->all(),
            ];
        });
        $this->addList($zip, 'projects.json', $projects);

        // Shared harmonies, with a link to each mix (as for the takes) and the reports they had.
        $harmonies = Harmony::query()->where('user_id', $user->id)->whereNull('deleted_at')->orderBy('id')->get()->map(static fn (Harmony $harmony): array => [
            'id' => $harmony->public_id,
            'title' => $harmony->title,
            'sungBy' => $harmony->nickname(),
            'visibility' => $harmony->visibility,
            'page' => Hosts::public('h/'.$harmony->public_id),
            'sharedAt' => $harmony->created_at?->utc()->toIso8601ZuluString(),
            'signUps' => $harmony->sign_ups,
            'moderation' => $harmony->hidden_reason,
            // A flight of Fly the Song: their pitch line and how it went.
            'flight' => $harmony->flight,
            'mix' => $harmony->audio_key !== null ? Storage::disk('private')->temporaryUrl($harmony->audio_key, $linksUntil) : null,
        ])->all();
        $zip->addFromString('shared-harmonies.json', (string) json_encode($harmonies, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));

        // Their own templates, every version as made (so they can be imported again), and the
        // choir groups they're in.
        $templates = Template::query()->with(['versions', 'recordings'])->where('owner_id', $user->id)->whereNull('deleted_at')->orderBy('id')->get()->map(static fn (Template $template): array => [
            'id' => $template->slug,
            'visibility' => $template->visibility,
            // A song made from sheet music: when they confirmed the right to use it, and the wording's version.
            'fromSheetMusic' => $template->imported_at !== null ? ['importedAt' => $template->imported_at->utc()->toIso8601ZuluString(), 'rightsConfirmedAt' => $template->rights_confirmed_at?->utc()->toIso8601ZuluString(), 'rightsWording' => $template->rights_wording ?? $template->rights_statement, 'rightsConfirmedBy' => $template->rights_confirmed_by, 'rightsSource' => $template->rights_source] : null,
            'versions' => $template->versions->sortBy('version')->map(static fn (TemplateVersion $version): array => (array) $version->data)->values()->all(),
            'recordedGuides' => $template->recordings->where('status', TemplateRecording::READY)->map(static fn (TemplateRecording $recording): array => [
                'part' => $recording->part_key,
                'recordedAt' => $recording->created_at?->utc()->toIso8601ZuluString(),
                'aac' => Storage::disk('private')->temporaryUrl((string) $recording->file_key, $linksUntil),
            ])->values()->all(),
        ])->all();
        // Their original choir clip, kept with their voice (2026-11-23).
        $kept = OwnChoirVoice::query()->where('user_id', $user->id)->where('status', 'ready')->whereNotNull('clip_key')->latest('id')->first();
        $zip->addFromString('own-choir-recording.json', (string) json_encode($kept === null ? null : ['aac' => Storage::disk('private')->temporaryUrl((string) $kept->clip_key, $linksUntil), 'savedAt' => $kept->saved_at?->utc()->toIso8601ZuluString()], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));
        $zip->addFromString('my-templates.json', (string) json_encode($templates, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
        // What they sang on other people's projects is theirs too, and where they sing.
        $sung = Take::query()->select($takeColumns)->with(['project:id,title', 'part:id,name'])->where('recorded_by', $user->id)->where('user_id', '!=', $user->id)->where('status', Take::READY)->orderBy('id')->get()->map(static fn (Take $take): array => [
            'project' => $take->project->title,
            'part' => $take->part?->name,
            'recordedAt' => $take->created_at?->utc()->toIso8601ZuluString(),
            'flac' => Storage::disk('private')->temporaryUrl((string) $take->file_key, $linksUntil),
        ])->all();
        $zip->addFromString('sung-on-shared-projects.json', (string) json_encode([
            'projects' => ProjectMember::query()->with('project')->where('user_id', $user->id)->get()->map(static fn (ProjectMember $member): array => ['project' => $member->project->title, 'joinedAt' => $member->created_at?->utc()->toIso8601ZuluString()])->all(),
            'takes' => $sung,
        ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));

        $groups = GroupMember::query()->with('group')->where('user_id', $user->id)->get()->map(static fn (GroupMember $member): array => ['group' => $member->group->name, 'role' => $member->role, 'joinedAt' => $member->created_at?->utc()->toIso8601ZuluString()])->all();
        $zip->addFromString('choir-groups.json', (string) json_encode($groups, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));

        // Coaching: what they bought (and paid, and were refunded), the reviews they were given, and
        // as a coach, what they sold and how they were rated.
        $engagements = Engagement::query()->with(['coach', 'reviews'])->where('singer_id', $user->id)->orderBy('id')->get()->map(static fn (Engagement $e): array => [
            'kind' => $e->kind,
            'coach' => $e->coach->name ?? __('coaching.deleted_account'),
            'status' => $e->status,
            'priceCents' => $e->price_cents,
            'currency' => $e->currency,
            'refundedCents' => $e->refunded_cents,
            'createdAt' => $e->created_at?->utc()->toIso8601ZuluString(),
            'reviews' => $e->reviews->map(static fn (ReviewItem $r): array => ['question' => $r->question, 'review' => $r->delivered, 'deliveredAt' => $r->delivered_at?->utc()->toIso8601ZuluString()])->values()->all(),
        ])->all();
        $coached = CoachRating::query()->where('coach_id', $user->id)->orderBy('id')->get()->map(static fn (CoachRating $r): array => ['stars' => $r->stars, 'text' => $r->text, 'reply' => $r->reply, 'at' => $r->created_at?->utc()->toIso8601ZuluString()])->all();
        $sold = Engagement::query()->where('coach_id', $user->id)->orderBy('id')->get()->map(static fn (Engagement $e): array => ['kind' => $e->kind, 'status' => $e->status, 'priceCents' => $e->price_cents, 'currency' => $e->currency, 'createdAt' => $e->created_at?->utc()->toIso8601ZuluString()])->all();
        $messages = CoachMessage::query()->where('sender_id', $user->id)->orderBy('id')->get()->map(static fn (CoachMessage $m): array => ['text' => $m->body, 'sentAt' => $m->created_at?->utc()->toIso8601ZuluString()])->all();
        $zip->addFromString('coaching.json', (string) json_encode(['bought' => $engagements, 'sold' => $sold, 'ratingsReceived' => $coached, 'messagesSent' => $messages], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));

        // A beta singer's own records, payments included: their data, in their own export (the
        // right of access), never shown in the app (Hillel's rule; docs/decisions.md).
        $singer = BetaSinger::query()->with(['assignments.template', 'assignments.submissions' => fn ($query) => $query->select(['id', 'beta_assignment_id', 'status', 'payable_cents', 'paid_at', 'singer_note', 'admin_note', 'device', 'mic', 'created_at'])])->where('user_id', $user->id)->first();

        if ($singer !== null) {
            $zip->addFromString('beta-singer.json', (string) json_encode([
                'agreement' => ['version' => $singer->consent_version, 'acceptedAt' => $singer->consented_at?->utc()->toIso8601ZuluString()],
                'agreementForSongsYouChose' => $singer->volunteer_consented_at !== null ? ['version' => $singer->volunteer_consent_version, 'acceptedAt' => $singer->volunteer_consented_at->utc()->toIso8601ZuluString()] : null,
                'agreementForWhatYouWereAsked' => $singer->asked_consented_at !== null ? ['version' => $singer->asked_consent_version, 'acceptedAt' => $singer->asked_consented_at->utc()->toIso8601ZuluString()] : null,
                // The AI voice licence (phase 1b), each time they accepted it: what its terms say is kept.
                'aiVoiceLicence' => AiVoice::query()->where('beta_singer_id', $singer->id)->whereNotNull('accepted_at')->orderBy('id')->get()->map(static fn (AiVoice $voice): array => [
                    'version' => (int) $voice->consent_version,
                    'acceptedAt' => $voice->accepted_at?->utc()->toIso8601ZuluString(),
                    'credited' => $voice->credited,
                    'withdrawnAt' => $voice->withdrawn_at?->utc()->toIso8601ZuluString(),
                ])->values()->all(),
                'credit' => $singer->credit_mode?->value,
                'creditLinksYourProfile' => $singer->credit_links_profile,
                // Lend your voice: a volunteer, and when claiming stopped (a take refused for abuse).
                'volunteer' => $singer->volunteer,
                'claimingStoppedAt' => $singer->volunteer_blocked_at?->utc()->toIso8601ZuluString(),
                'hourlyRateCents' => $singer->hourly_rate_cents,
                'currency' => $singer->currency,
                'parts' => $singer->assignments->map(static fn (BetaAssignment $a): array => [
                    'song' => $a->template?->title,
                    'part' => $a->part_key,
                    'halfStepsFromSongKey' => $a->transpose,
                    'courseClip' => $a->clip?->slot,
                    'minutes' => $a->minutes,
                    'claimedAt' => $a->claimed_at?->utc()->toIso8601ZuluString(),
                    'heldUntil' => $a->claimed_at !== null ? $a->expires_at?->utc()->toIso8601ZuluString() : null,
                    'askedAgain' => $a->asked_again_at !== null ? ['at' => $a->asked_again_at->utc()->toIso8601ZuluString(), 'note' => $a->asked_again_note] : null,
                    'takes' => $a->submissions->map(static fn (BetaSubmission $s): array => [
                        'sentAt' => $s->created_at?->utc()->toIso8601ZuluString(),
                        'status' => $s->status->value,
                        'payableCents' => $s->payable_cents,
                        'paidAt' => $s->paid_at?->utc()->toIso8601ZuluString(),
                        'yourNote' => $s->singer_note,
                        'ourNote' => $s->admin_note,
                        'device' => $s->device,
                        'mic' => $s->mic,
                    ])->values()->all(),
                ])->values()->all(),
                'feedback' => DB::table('beta_feedback')->where('beta_singer_id', $singer->id)->orderBy('id')->get(['template_slug', 'part_key', 'beat', 'text', 'created_at'])->all(),
            ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
        }

        foreach ($this->records($user, $linksUntil) as $name => $query) {
            $this->addList($zip, 'records/'.$name.'.json', $query);
        }

        $learning = UserLearning::query()->where('user_id', $user->id)->first();
        $zip->addFromString('course-progress.json', (string) json_encode((object) ($learning->progress ?? []), JSON_PRETTY_PRINT));

        // Kept for 30 days after "Start over", for its undo: it's theirs too.
        if ($learning?->reset_snapshot !== null) {
            $zip->addFromString('course-progress-before-reset.json', (string) json_encode((object) $learning->reset_snapshot, JSON_PRETTY_PRINT));
        }

        if ($user->avatar_key !== null && Storage::disk('media')->exists($user->avatar_key)) {
            $zip->addFromString('avatar.jpg', (string) Storage::disk('media')->get($user->avatar_key));
        }

        $zip->close();

        foreach ($this->lists as $list) {
            @unlink($list);
        }

        $key = 'exports/'.Str::lower(Str::random(32)).'.zip';
        $stream = fopen($path, 'rb');

        if ($stream === false) {
            throw new RuntimeException("Couldn't open the export at {$path}.");
        }

        Storage::disk('private')->writeStream($key, $stream);
        is_resource($stream) && fclose($stream);
        @unlink($path);

        // The account (or its request) was deleted while this ran: the file goes, and nobody is emailed.
        if (! DataExport::query()->whereKey($export->id)->exists() || ! User::query()->whereKey($user->id)->exists()) {
            Storage::disk('private')->delete($key);

            return;
        }

        $expiresAt = now()->addDays(DataExport::DAYS);
        $export->forceFill(['status' => 'ready', 'file_key' => $key, 'ready_at' => now(), 'expires_at' => $expiresAt])->save();

        if ($user->email !== null) {
            Mail::to($user->email)->locale($user->preferredLocale())->send(new ExportReady(Hosts::appLink('/account/export'), $expiresAt->copy()->setTimezone($user->zone())->settings(['locale' => $user->locale])->isoFormat('LL')));
        }
    }

    /**
     * Temporary files holding the lists, read when the ZIP closes.
     *
     * @var list<string>
     */
    private array $lists = [];

    /**
     * A JSON list written to a temporary file one row at a time, added to the ZIP from there.
     *
     * @param  iterable<mixed>  $rows
     */
    private function addList(ZipArchive $zip, string $name, iterable $rows): void
    {
        $path = (string) tempnam(sys_get_temp_dir(), 'list');
        $file = fopen($path, 'wb');

        if ($file === false) {
            throw new RuntimeException("Couldn't write {$path}.");
        }

        fwrite($file, '[');
        $first = true;

        foreach ($rows as $row) {
            fwrite($file, ($first ? "\n" : ",\n").json_encode(self::decoded($row), JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
            $first = false;
        }

        fwrite($file, "\n]\n");
        fclose($file);
        $this->lists[] = $path;
        $zip->addFile($path, $name);
    }

    /**
     * A row with its JSON columns as JSON, not as strings of it.
     */
    private static function decoded(mixed $row): mixed
    {
        if (! $row instanceof stdClass) {
            return $row;
        }

        foreach (get_object_vars($row) as $column => $value) {
            if (is_string($value) && ($value[0] ?? '') !== '' && in_array($value[0], ['{', '['], true) && json_validate($value)) {
                $row->{$column} = json_decode($value);
            }
        }

        return $row;
    }

    /**
     * Everything else we hold about them, a list per kind, never another person's id, a secret
     * or a file's key (a recording is a link instead).
     *
     * @return array<string, iterable<mixed>>
     */
    private function records(User $user, Carbon $linksUntil): array
    {
        $id = $user->id;
        $engagements = static fn (string $as) => DB::table('engagements')->where($as, $id)->select('id');
        $lazy = static fn (Builder $query): iterable => $query->lazy(500);

        return [
            'pitch-history' => $lazy(DB::table('scores')->where('user_id', $id)->orderBy('id')->select(['take_uuid', 'template_slug', 'template_version', 'part_key', 'lesson', 'recorded_at', 'summary'])),
            // The choir gallery: each song added, its consent and where it stands (docs/choir-gallery-plan.md).
            'choir-gallery' => $lazy(DB::table('choir_gallery_items')->where('user_id', $id)->orderBy('id')->select(['own_choir_request_id', 'status', 'reason', 'reason_text', 'consent_version', 'words_hash', 'locale', 'added_at', 'decided_at'])),
            // The singing test: each test's numbers as sent and its score (docs/singing-test-v1.md); never audio.
            'singing-tests' => $lazy(DB::table('singing_tests')->where('user_id', $id)->orderBy('id')->select(['uuid', 'test_version', 'scored_version', 'taken_at', 'anchor', 'device', 'warm_up', 'status', 'match_points', 'back_points', 'hold_points', 'total', 'band', 'items'])),
            // Each message's reference is its Sqid, never our own number (which would say how many there are).
            'support-messages' => DB::table('support_messages')->where(fn ($query) => $query->where('user_id', $id)->when($user->email !== null, fn ($q) => $q->orWhere('email', $user->email)))->orderBy('id')->select(['id', 'email', 'category', 'body', 'context', 'status', 'answered_at', 'closed_at', 'created_at'])->lazy(500)
                ->map(static fn (stdClass $m): array => ['id' => Ids::encode((int) $m->id), ...array_diff_key((array) $m, ['id' => true])]),
            'support-replies' => DB::table('support_replies')->whereIn('support_message_id', DB::table('support_messages')->where('user_id', $id)->when($user->email !== null, fn ($q) => $q->orWhere('email', $user->email))->select('id'))->orderBy('id')->select(['support_message_id', 'body', 'created_at'])->lazy(500)
                ->map(static fn (stdClass $r): array => ['message' => Ids::encode((int) $r->support_message_id), 'body' => $r->body, 'createdAt' => $r->created_at]),
            // The score files sent with learning tracks requests, each a link like a recording.
            'score-files-you-sent' => DB::table('track_scores')->where('user_id', $id)->where('status', 'ready')->orderBy('id')->select(['support_message_id', 'name', 'kind', 'bytes', 'file_key', 'created_at'])->lazy(500)->map(static fn (stdClass $score): array => [
                'request' => $score->support_message_id !== null ? Ids::encode((int) $score->support_message_id) : null,
                'name' => $score->name,
                'kind' => $score->kind,
                'bytes' => $score->bytes,
                'sentAt' => $score->created_at,
                'file' => $score->file_key !== null ? Storage::disk('private')->temporaryUrl((string) $score->file_key, $linksUntil) : null,
            ]),
            'notices-and-appeals' => $lazy(DB::table('notices')->where('user_id', $id)->orderBy('id')->select(['kind', 'rule', 'note', 'automatic', 'appeal_text', 'appealed_at', 'decision', 'decision_note', 'decided_at', 'created_at'])),
            'reports-you-sent' => $lazy(DB::table('reports')->where('reporter_id', $id)->orderBy('id')->select(['reportable_type', 'reason', 'note', 'status', 'resolved_at', 'created_at'])),
            'coaching-problems-you-reported' => $lazy(DB::table('engagement_reports')->where('user_id', $id)->orderBy('id')->select(['text', 'resolved_at', 'created_at'])),
            'coach-ratings-you-gave' => $lazy(DB::table('coach_ratings')->where('singer_id', $id)->orderBy('id')->select(['stars', 'text', 'reply', 'replied_at', 'removed_at', 'created_at'])),
            'lessons' => $lazy(DB::table('lesson_bookings')->where(fn ($query) => $query->whereIn('engagement_id', $engagements('singer_id'))->orWhereIn('engagement_id', $engagements('coach_id')))->orderBy('id')->select(['status', 'starts_at', 'ends_at', 'timezone', 'guest_timezone', 'notes', 'refund_until', 'cancelled_at', 'completed_at', 'created_at'])),
            'exercise-packs-you-bought' => $lazy(DB::table('pack_purchases')->join('exercise_packs', 'exercise_packs.id', '=', 'pack_purchases.pack_id')->where('pack_purchases.user_id', $id)->orderBy('pack_purchases.id')->select(['exercise_packs.title', 'pack_purchases.created_at'])),
            'teacher-links' => $lazy(DB::table('teacher_links')->where(fn ($query) => $query->where('singer_id', $id)->orWhere('teacher_id', $id))->orderBy('id')->select(['name', 'status', 'created_at'])),
            'coach-application' => $lazy(DB::table('coach_applications')->where('user_id', $id)->orderBy('id')->select(['answers', 'sample_review', 'agreement_version', 'status', 'decided_at', 'note', 'created_at'])),
            'coach-profile' => $lazy(DB::table('coach_profiles')->where('user_id', $id)->orderBy('id')->select(['status', 'bio', 'voice_types', 'styles', 'languages', 'timezone', 'cancellation_hours', 'stripe_account_id', 'charges_enabled', 'payouts_enabled', 'rating_average', 'rating_count', 'approved_at', 'created_at'])),
            'coach-offerings' => $lazy(DB::table('coach_offerings')->where('coach_id', $id)->orderBy('id')->select(['kind', 'title', 'description', 'price_cents', 'currency', 'turnaround_days', 'max_seconds', 'reviews_per_month', 'duration_minutes', 'archived_at', 'created_at'])),
            'exercise-packs-you-made' => $lazy(DB::table('exercise_packs')->where('coach_id', $id)->orderBy('id')->select(['title', 'description', 'price_cents', 'currency', 'exercises', 'status', 'note', 'reviewed_at', 'created_at'])),
            'reviews-you-gave' => $lazy(DB::table('review_items')->whereIn('engagement_id', $engagements('coach_id'))->orderBy('id')->select(['question', 'delivered', 'delivered_at', 'follow_up_question', 'follow_up_answer', 'created_at'])),
            'review-recordings-you-made' => DB::table('review_media')->where('user_id', $id)->where('status', 'ready')->orderBy('id')->select(['kind', 'sample_rate', 'frames', 'file_key', 'created_at'])->lazy(500)->map(static fn (stdClass $media): array => [
                'kind' => $media->kind,
                'sampleRate' => $media->sample_rate,
                'frames' => $media->frames,
                'recordedAt' => $media->created_at,
                'file' => $media->file_key !== null ? Storage::disk('private')->temporaryUrl((string) $media->file_key, $linksUntil) : null,
            ]),
            'plus-subscriptions' => $lazy(DB::table('subscriptions')->where('user_id', $id)->orderBy('id')->select(['type', 'stripe_status', 'trial_ends_at', 'ends_at', 'created_at'])),
            'plus-checkouts' => $lazy(DB::table('checkout_sessions')->where('user_id', $id)->orderBy('id')->select(['moment', 'interval', 'currency', 'trial', 'completed_at', 'created_at'])),
            'songs-unlocked' => $lazy(DB::table('template_unlocks')->join('templates', 'templates.id', '=', 'template_unlocks.template_id')->where('template_unlocks.user_id', $id)->orderBy('template_unlocks.id')->select(['templates.slug', 'template_unlocks.created_at'])),
            'payment-disputes' => $lazy(DB::table('billing_disputes')->where('user_id', $id)->orderBy('id')->select(['amount_cents', 'currency', 'reason', 'status', 'created_at'])),
            'reminder-devices' => $lazy(DB::table('push_devices')->where('user_id', $id)->orderBy('id')->select(['last_sent_at', 'created_at'])),
            'devices-signed-in' => $lazy(DB::table('user_devices')->where('user_id', $id)->orderBy('id')->select(['last_seen_at', 'created_at'])),
            'passkeys' => $lazy(DB::table('passkeys')->where('user_id', $id)->orderBy('id')->select(['name', 'last_used_at', 'created_at'])),
            'event-schedule' => $lazy(DB::table('es_connections')->where('user_id', $id)->orderBy('id')->select(['mode', 'base_url', 'es_user_name', 'schedule_name', 'schedule_timezone', 'status', 'disconnected_at', 'created_at'])),
            'choir-parts' => $lazy(DB::table('group_assignments')->join('group_songs', 'group_songs.id', '=', 'group_assignments.group_song_id')->join('templates', 'templates.id', '=', 'group_songs.template_id')->where('group_assignments.user_id', $id)->orderBy('group_assignments.id')->select(['templates.slug', 'group_assignments.part_key', 'group_assignments.created_at'])),
            // Hear yourself as a choir (track B): the terms you accepted and each song asked for (the clips aren't kept;
            // the parts are yours in the app while the song is).
            'own-choir-consent' => $lazy(DB::table('own_choir_consents')->where('user_id', $id)->orderBy('id')->select(['version', 'accepted_at'])),
            // A choir with friends, as the owner: the invites they made, and friends' parts charged to them (never who).
            'own-choir-invites' => $lazy(DB::table('own_choir_invites')->join('own_choir_requests', 'own_choir_requests.id', '=', 'own_choir_invites.own_choir_request_id')->join('template_versions', 'template_versions.id', '=', 'own_choir_requests.template_version_id')->join('templates', 'templates.id', '=', 'template_versions.template_id')->where('own_choir_requests.user_id', $id)->orderBy('own_choir_invites.id')->select(['templates.slug', 'own_choir_invites.parts', 'own_choir_invites.created_at', 'own_choir_invites.expires_at', 'own_choir_invites.used_at', 'own_choir_invites.revoked_at'])),
            'own-choir-friend-parts' => $lazy(DB::table('own_choir_requests')->join('template_versions', 'template_versions.id', '=', 'own_choir_requests.template_version_id')->join('templates', 'templates.id', '=', 'template_versions.template_id')->where('own_choir_requests.bill_to_user_id', $id)->orderBy('own_choir_requests.id')->select(['templates.slug', 'own_choir_requests.only_parts', 'own_choir_requests.part_minutes', 'own_choir_requests.status', 'own_choir_requests.created_at'])),
            // A choir with friends: the songs they joined, by song and the parts their voice sings (never the owner).
            'own-choir-choirs-you-joined' => $lazy(DB::table('own_choir_members')->join('own_choir_requests', 'own_choir_requests.id', '=', 'own_choir_members.own_choir_request_id')->join('template_versions', 'template_versions.id', '=', 'own_choir_requests.template_version_id')->join('templates', 'templates.id', '=', 'template_versions.template_id')->where('own_choir_members.user_id', $id)->orderBy('own_choir_members.id')->select(['templates.slug', 'own_choir_members.parts', 'own_choir_members.show_name', 'own_choir_members.consent_version', 'own_choir_members.joined_at'])),
            'own-choir-voice' => $lazy(DB::table('own_choir_voices')->where('user_id', $id)->where('status', 'ready')->orderBy('id')->select(['saved_at', 'last_used_at'])),
            'own-choir' => $lazy(DB::table('own_choir_requests')->join('template_versions', 'template_versions.id', '=', 'own_choir_requests.template_version_id')->join('templates', 'templates.id', '=', 'template_versions.template_id')->where('own_choir_requests.user_id', $id)->orderBy('own_choir_requests.id')->select(['templates.slug', 'own_choir_requests.part_key', 'own_choir_requests.status', 'own_choir_requests.failure', 'own_choir_requests.failure_detail', 'own_choir_requests.failure_numbers', 'own_choir_requests.created_at', 'own_choir_requests.ready_at'])),
            'share-videos' => $lazy(DB::table('share_videos')->where('user_id', $id)->orderBy('id')->select(['start_ms', 'end_ms', 'look', 'words', 'layout', 'quality', 'mark', 'status', 'expires_at', 'created_at'])),
            'project-invites-you-made' => $lazy(DB::table('project_invites')->where('created_by', $id)->orderBy('id')->select(['part_name', 'expires_at', 'used_at', 'revoked_at', 'created_at'])),
            // The gallery (N1).
            'gallery-likes' => $lazy(DB::table('harmony_likes')->join('harmonies', 'harmonies.id', '=', 'harmony_likes.harmony_id')->where('harmony_likes.user_id', $id)->orderBy('harmony_likes.id')->select(['harmonies.public_id', 'harmony_likes.created_at'])),
            'gallery-comments' => $lazy(DB::table('comments')->join('harmonies', 'harmonies.id', '=', 'comments.harmony_id')->where('comments.user_id', $id)->orderBy('comments.id')->select(['harmonies.public_id', 'comments.body', 'comments.held_at', 'comments.hidden_at', 'comments.created_at'])),
            'gallery-following' => $lazy(DB::table('follows')->join('users', 'users.id', '=', 'follows.followee_id')->where('follows.follower_id', $id)->orderBy('follows.id')->select(['users.handle', 'follows.created_at'])),
            'gallery-blocked' => $lazy(DB::table('user_blocks')->join('users', 'users.id', '=', 'user_blocks.blocked_id')->where('user_blocks.blocker_id', $id)->orderBy('user_blocks.id')->select(['users.handle', 'user_blocks.created_at'])),
            'leagues' => $lazy(DB::table('league_members')->join('leagues', 'leagues.id', '=', 'league_members.league_id')->where('league_members.user_id', $id)->orderBy('league_members.id')->select(['leagues.week', 'leagues.tier', 'league_members.xp', 'league_members.promoted', 'league_members.created_at'])),
            // Plus bought in an app (never its token), the app devices signed in, and their pushes' settings
            // are in account.json.
            'store-purchases' => $lazy(DB::table('store_subscriptions')->where('user_id', $id)->orderBy('id')->select(['store', 'product_id', 'interval', 'status', 'expires_at', 'grace_until', 'will_renew', 'environment', 'refunded_at', 'created_at'])),
            'app-devices' => $lazy(DB::table('app_devices')->where('user_id', $id)->orderBy('id')->select(['name', 'platform', 'model', 'app_version', 'method', 'signed_in_at', 'last_used_at', 'revoked_at', DB::raw('push_service is not null as push'), 'created_at'])),
            // The bell: what happened, never who (the people are named in the app).
            'bell' => $lazy(DB::table('bell_items')->where('user_id', $id)->orderBy('id')->select(['kind', 'others', 'read_at', 'created_at'])),
            // Ideas: their own tunes shared, and the voices they sang on anyone's (each a link).
            'ideas' => $lazy(DB::table('ideas')->join('templates', 'templates.id', '=', 'ideas.template_id')->where('ideas.user_id', $id)->orderBy('ideas.id')->select(['ideas.public_id', 'templates.title', 'ideas.note', 'ideas.voicing', 'ideas.part_keys', 'ideas.held_at', 'ideas.hidden_at', 'ideas.completed_at', 'ideas.created_at'])),
            'idea-voices' => DB::table('idea_voices')->join('ideas', 'ideas.id', '=', 'idea_voices.idea_id')->where('idea_voices.user_id', $id)->orderBy('idea_voices.id')->select(['ideas.public_id', 'idea_voices.part_key', 'idea_voices.status', 'idea_voices.file_key', 'idea_voices.hidden_at', 'idea_voices.ready_at', 'idea_voices.created_at'])->lazy(500)->map(static fn (stdClass $voice): array => [
                'idea' => $voice->public_id,
                'part' => $voice->part_key,
                'status' => $voice->status,
                'hiddenAt' => $voice->hidden_at,
                'readyAt' => $voice->ready_at,
                'createdAt' => $voice->created_at,
                'file' => $voice->file_key !== null ? Storage::disk('private')->temporaryUrl((string) $voice->file_key, $linksUntil) : null,
            ]),
            // Their part leaderboard scores, the people connected to them for friends' boards, and
            // the challenge links they made (each token kept only as a hash, so not here).
            'part-scores' => DB::table('part_scores')->join('templates', 'templates.id', '=', 'part_scores.template_id')->join('template_versions', 'template_versions.id', '=', 'part_scores.template_version_id')->where('part_scores.user_id', $id)->orderBy('part_scores.id')->select(['templates.slug', 'template_versions.version', 'part_scores.part_key', 'part_scores.score', 'part_scores.scoring_version', 'part_scores.mode', 'part_scores.output', 'part_scores.hidden_at', 'part_scores.recorded_at'])->lazy(500)->map(static fn (stdClass $score): array => [
                'song' => $score->slug,
                'version' => (int) $score->version,
                'part' => $score->part_key,
                'score' => (int) $score->score,
                'scoringVersion' => (int) $score->scoring_version,
                'mode' => $score->mode,
                'output' => $score->output,
                'hiddenAt' => $score->hidden_at,
                'recordedAt' => $score->recorded_at,
            ]),
            'board-friends' => DB::table('board_connections')->join('users', 'users.id', '=', 'board_connections.friend_id')->where('board_connections.user_id', $id)->orderBy('board_connections.id')->select(['users.name', 'board_connections.source', 'board_connections.created_at'])->lazy(500)->map(static fn (stdClass $c): array => ['name' => $c->name, 'source' => $c->source, 'since' => $c->created_at]),
            // A teacher's class codes (seats used, never who), and a student's free year: the code and
            // dates only, as the class's name is the teacher's (docs/school-offer-plan.md).
            'school-classes' => DB::table('school_classes')->where('teacher_id', $id)->orderBy('id')->select(['name', 'code', 'seats', 'expires_at', 'closed_at', 'created_at'])->lazy(500)->map(static fn (stdClass $c): array => ['name' => $c->name, 'code' => $c->code, 'seats' => $c->seats, 'expiresAt' => $c->expires_at, 'closedAt' => $c->closed_at, 'createdAt' => $c->created_at]),
            // "Email me when my next part is ready": when they tapped, where their song is, and when each email went.
            'next-part-emails' => DB::table('part_emails')->where('user_id', $id)->orderBy('id')->select(['user_id', 'song', 'sung', 'next_part', 'sung_at', 'asked_at', 'stopped_at'])->lazy(500)->map(static fn (stdClass $p): array => ['song' => $p->song, 'partsSung' => $p->sung, 'nextPart' => $p->next_part, 'lastSungAt' => $p->sung_at, 'askedAt' => $p->asked_at, 'stoppedAt' => $p->stopped_at, 'emailsSentAt' => DB::table('part_email_sends')->where('user_id', $p->user_id)->whereNotNull('sent_at')->orderBy('number')->pluck('sent_at')->all()]),
            // A teacher's class licences (docs/class-license-plan.md): how each was bought, its currency and dates.
            'school-licences' => DB::table('school_licenses')->where('teacher_id', $id)->orderBy('id')->select(['method', 'currency', 'organisation', 'renews_at', 'invoice_due_at', 'created_at'])->lazy(500)->map(static fn (stdClass $l): array => ['method' => $l->method, 'currency' => $l->currency, 'organisation' => $l->organisation, 'renewsAt' => $l->renews_at, 'invoiceDueAt' => $l->invoice_due_at, 'boughtAt' => $l->created_at]),
            'school-year' => DB::table('school_redemptions')->join('school_classes', 'school_classes.id', '=', 'school_redemptions.school_class_id')->where('school_redemptions.user_id', $id)->orderBy('school_redemptions.id')->select(['school_classes.code', 'school_redemptions.created_at', 'school_redemptions.plus_until', 'school_redemptions.ended_at'])->lazy(500)->map(static fn (stdClass $r): array => ['code' => $r->code, 'redeemedAt' => $r->created_at, 'plusUntil' => $r->plus_until, 'endedAt' => $r->ended_at]),
            'board-challenges' => DB::table('board_challenges')->join('templates', 'templates.id', '=', 'board_challenges.template_id')->where('board_challenges.user_id', $id)->orderBy('board_challenges.id')->select(['templates.slug', 'board_challenges.part_key', 'board_challenges.created_at'])->lazy(500)->map(static fn (stdClass $c): array => ['song' => $c->slug, 'part' => $c->part_key, 'createdAt' => $c->created_at]),
            // Their Today's song scores (kept 30 days) and the ghosts of their bests.
            'daily-scores' => DB::table('daily_scores')->join('templates', 'templates.id', '=', 'daily_scores.template_id')->where('daily_scores.user_id', $id)->orderBy('daily_scores.id')->select(['daily_scores.date', 'templates.slug', 'daily_scores.part_key', 'daily_scores.score', 'daily_scores.recorded_at'])->lazy(500)->map(static fn (stdClass $d): array => ['date' => $d->date, 'song' => $d->slug, 'part' => $d->part_key, 'score' => (int) $d->score, 'recordedAt' => $d->recorded_at]),
            'monthly-scores' => DB::table('monthly_scores')->join('template_versions', 'template_versions.id', '=', 'monthly_scores.template_version_id')->join('templates', 'templates.id', '=', 'template_versions.template_id')->where('monthly_scores.user_id', $id)->orderBy('monthly_scores.id')->select(['monthly_scores.month', 'templates.slug', 'template_versions.version', 'monthly_scores.part_key', 'monthly_scores.score', 'monthly_scores.recorded_at'])->lazy(500)->map(static fn (stdClass $m): array => ['month' => $m->month, 'song' => $m->slug, 'version' => (int) $m->version, 'part' => $m->part_key, 'score' => (int) $m->score, 'recordedAt' => $m->recorded_at]),
            'ghosts' => DB::table('ghosts')->join('template_versions', 'template_versions.id', '=', 'ghosts.template_version_id')->join('templates', 'templates.id', '=', 'template_versions.template_id')->where('ghosts.user_id', $id)->orderBy('ghosts.id')->select(['templates.slug', 'template_versions.version', 'ghosts.part_key', 'ghosts.score', 'ghosts.rate', 'ghosts.start_seconds', 'ghosts.key_offset', 'ghosts.pitches', 'ghosts.updated_at'])->lazy(100)->map(static fn (stdClass $g): array => ['song' => $g->slug, 'version' => (int) $g->version, 'part' => $g->part_key, 'score' => (int) $g->score, 'rate' => (int) $g->rate, 'startSeconds' => (float) $g->start_seconds, 'keyOffset' => (int) $g->key_offset, 'pitches' => base64_encode((string) $g->pitches), 'keptAt' => $g->updated_at]),
            // Their voices in the virtual choirs (each a link).
            'choir-voices' => DB::table('choir_voices')->join('choirs', 'choirs.id', '=', 'choir_voices.choir_id')->join('templates', 'templates.id', '=', 'choirs.template_id')->where('choir_voices.user_id', $id)->orderBy('choir_voices.id')->select(['templates.slug', 'choir_voices.part_key', 'choir_voices.status', 'choir_voices.credit', 'choir_voices.score', 'choir_voices.file_key', 'choir_voices.in_mix_at', 'choir_voices.hidden_at', 'choir_voices.created_at'])->lazy(500)->map(static fn (stdClass $voice): array => [
                'song' => $voice->slug,
                'part' => $voice->part_key,
                'status' => $voice->status,
                'credit' => $voice->credit,
                'score' => $voice->score,
                'inMixAt' => $voice->in_mix_at,
                'hiddenAt' => $voice->hidden_at,
                'createdAt' => $voice->created_at,
                'file' => $voice->file_key !== null ? Storage::disk('private')->temporaryUrl((string) $voice->file_key, $linksUntil) : null,
            ]),
            'song-ratings' => $lazy(DB::table('template_ratings')->join('templates', 'templates.id', '=', 'template_ratings.template_id')->where('template_ratings.user_id', $id)->orderBy('template_ratings.id')->select(['templates.slug', 'template_ratings.stars', 'template_ratings.created_at'])),
            'song-requests' => $lazy(DB::table('song_requests')->where('user_id', $id)->orderBy('id')->select(['title', 'writer', 'why', 'status', 'votes_count', 'released_at', 'created_at'])),
            'song-request-votes' => $lazy(DB::table('song_request_votes')->join('song_requests', 'song_requests.id', '=', 'song_request_votes.song_request_id')->where('song_request_votes.user_id', $id)->orderBy('song_request_votes.id')->select(['song_requests.title', 'song_request_votes.created_at'])),
            'gallery-consents' => $lazy(DB::table('harmony_consents')->join('harmonies', 'harmonies.id', '=', 'harmony_consents.harmony_id')->where('harmony_consents.user_id', $id)->orderBy('harmony_consents.id')->select(['harmonies.public_id', 'harmony_consents.status', 'harmony_consents.decided_at', 'harmony_consents.created_at'])),
        ];
    }
}
