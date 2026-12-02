<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Actions\Support\SupportInbox;
use App\Exceptions\Refusal;
use App\Models\User;
use Illuminate\Console\Command;

/**
 * Send an approved answer to a support message as staff, exactly as Admin's inbox reply does (SupportInbox::reply:
 * kept, emailed when the person left an address, marked answered). The body is base64, so quotes and new lines survive
 * the console's shell. Run only once the operator has approved the text.
 */
final class SupportReplyCommand extends Command
{
    /** As Admin's reply box (ReplySupportRequest). */
    public const MAX_LENGTH = 10000;

    protected $signature = 'app:support-reply
        {message : The message id app:support-pending prints}
        {--body= : The reply, base64-encoded}
        {--admin= : The admin sending it, by email; the first admin when left out}';

    protected $description = 'Send an approved reply to a support message';

    public function handle(SupportInbox $inbox): int
    {
        $body = trim((string) base64_decode((string) $this->option('body'), true));

        if (mb_strlen($body) < 2 || mb_strlen($body) > self::MAX_LENGTH || ! mb_check_encoding($body, 'UTF-8')) {
            $this->error('The reply must be base64 of 2 to '.self::MAX_LENGTH.' characters of UTF-8.');

            return self::FAILURE;
        }

        $admins = User::query()->where('is_admin', true)->whereNull('suspended_at');
        $admin = $this->option('admin') !== null ? $admins->where('email', strtolower((string) $this->option('admin')))->first() : $admins->orderBy('id')->first();

        if ($admin === null) {
            $this->error('No such admin.');

            return self::FAILURE;
        }

        try {
            $message = $inbox->reply($admin, (string) $this->argument('message'), $body, false);
        } catch (Refusal) {
            $this->error('No such message.');

            return self::FAILURE;
        }

        $this->info('Sent as message '.$message->replies()->latest('id')->value('id').' (to '.$message->sqid().', now '.$message->status.').');

        return self::SUCCESS;
    }
}
