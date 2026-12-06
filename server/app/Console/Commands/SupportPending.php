<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Http\Resources\Admin\AccountAdminResource;
use App\Models\Group;
use App\Models\SupportMessage;
use App\Models\SupportReply;
use App\Models\User;
use Illuminate\Console\Command;

/**
 * The support messages waiting on an answer, as JSON, for the /support workflow (Hillel, 2026-12-02; Event Schedule's
 * own, mirrored): read on prod through the console, drafted, and answered with app:support-reply once approved.
 * Read-only. A waiting thread is an open one: its latest word is the person's. Who's asking says their name, plan,
 * language and account age; never their email address (the reply goes to it without anyone reading it).
 */
final class SupportPending extends Command
{
    protected $signature = 'app:support-pending {--limit=20 : At most this many threads, oldest first, answers to Home\'s question last} {--messages=12 : The newest messages of each thread}';

    protected $description = 'Print the support messages waiting on an answer, as JSON';

    public function handle(): int
    {
        $keep = max(1, (int) $this->option('messages'));
        $waiting = SupportMessage::query()->with(['user', 'replies.admin'])->where('status', SupportMessage::OPEN)
            // People waiting on a reply first, then the answers to Home's question, so those never crowd them out.
            ->orderByRaw("coalesce(moment, '') = ?", [SupportMessage::HOME])->oldest('id')->limit(max(1, min(100, (int) $this->option('limit'))))->get()
            ->map(static function (SupportMessage $message) use ($keep): array {
                $thread = collect([['from' => 'them', 'at' => $message->created_at?->utc()->toIso8601ZuluString(), 'body' => $message->body]])
                    ->concat($message->replies->sortBy('id')->map(static fn (SupportReply $r): array => ['from' => 'us', 'at' => $r->created_at?->utc()->toIso8601ZuluString(), 'body' => $r->body]))
                    ->slice(-$keep)->values()->all();

                return [
                    'id' => $message->sqid(),
                    'category' => $message->category,
                    'moment' => $message->moment,
                    // An answer to Home's one question, and what it asked: nobody is waiting on a reply.
                    'homeQuestion' => $message->homeQuestion()['text'] ?? null,
                    'maybeSpam' => $message->maybe_spam,
                    // A message sent with "Don't reply to me" (or a guest's with no address) can only be answered as a note.
                    'canReply' => $message->email !== null,
                    'asking' => $message->user !== null ? self::who($message->user) : ['guest' => true],
                    'context' => $message->context,
                    'messages' => $thread,
                ];
            })->values()->all();

        $this->line((string) json_encode(['waiting' => $waiting], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));

        return self::SUCCESS;
    }

    /**
     * @return array<string, mixed>
     */
    private static function who(User $user): array
    {
        $plan = AccountAdminResource::plan($user);
        $choir = $user->subscriptions()->where('type', 'like', 'choir\_%')->whereIn('stripe_status', ['active', 'trialing', 'past_due'])->exists()
            || Group::query()->where('director_id', $user->id)->whereNotNull('plan_override')->exists();

        return [
            'name' => $user->name !== '' ? $user->name : null,
            'plan' => $choir ? 'choir plan' : ($plan['plus'] ? 'Plus' : 'free'),
            'planSource' => $plan['source'],
            'locale' => $user->preferredLocale(),
            'accountAgeDays' => $user->created_at !== null ? (int) $user->created_at->diffInDays(now()) : null,
        ];
    }
}
