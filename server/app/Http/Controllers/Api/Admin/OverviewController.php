<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\Admin;

use App\Actions\Ideas\Ideas;
use App\Actions\Requests\SongRequests;
use App\Actions\Support\SupportInbox;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\Admin\Overview;
use App\Support\Outreach\Outreach;
use App\Support\Stats\ReportDay;
use Illuminate\Container\Attributes\CurrentUser;
use Illuminate\Http\JsonResponse;

/**
 * admin.overview: the numbers that matter, from our own records.
 */
final class OverviewController extends Controller
{
    public function __invoke(Overview $overview, #[CurrentUser] User $user): JsonResponse
    {
        // Outreach is the admin's alone: its follow-ups due and replies unread, for "What needs you now".
        $outreach = $user->is_admin ? ['followUpsDue' => Outreach::followUpsDue(), 'unreadReplies' => Outreach::unreadReplies(), 'sendBySoon' => Outreach::sendBySoonCount()] : null;

        // Support waiting on an answer, and how many are past their answer time, the admin's too (Hillel, 2026-12-02).
        $support = $user->is_admin ? ['open' => SupportInbox::waitingCount(), 'overdue' => SupportInbox::overdue()] : null;

        // Songs people asked for that nobody's dealt with, and ideas waiting for a yes, beside support (Hillel, 2026-12-08).
        $requests = $user->is_admin ? SongRequests::waiting() : null;
        $ideas = $user->is_admin ? Ideas::waiting() : null;

        return response()->json(['data' => [...$overview->numbers(), 'outreach' => $outreach, 'support' => $support, 'requests' => $requests, 'ideas' => $ideas, 'timezone' => ReportDay::zone()]]);
    }
}
