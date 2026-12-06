<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Actions\Counts\RecordCounts;
use App\Actions\Mudeo\MudeoList;
use App\Models\MudeoContact;
use App\Models\User;
use App\Support\Ids;
use App\Support\Mail\MailKinds;
use App\Support\Mail\MailPreferences;
use App\Support\Mail\MailUnsubscribe;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

/**
 * The mudeo email's unsubscribe (docs/mudeo-transition-plan.md): its signed link shows one button,
 * and the POST (from it, or the mail provider's one click) suppresses the address for good. The
 * test email's link (`test`) does nothing.
 */
final class UnsubscribeController extends Controller
{
    private const HEADERS = ['X-Robots-Tag' => 'noindex', 'Referrer-Policy' => 'no-referrer'];

    public function show(Request $request, string $contact): Response
    {
        $found = $this->contact($contact);

        return response()->view('pages.unsubscribe', [
            'title' => __('mudeo.unsubscribe.title'),
            'email' => $found?->isForgotten() === false ? $found->email : null,
            'done' => $found?->opted_out_at !== null,
            'action' => $request->fullUrl(),
        ], 200, ['X-Robots-Tag' => 'noindex', 'Referrer-Policy' => 'no-referrer']);
    }

    public function store(Request $request, string $contact, MudeoList $list): Response
    {
        $found = $this->contact($contact);

        if ($found !== null) {
            $list->unsubscribe($found);
        }

        return response()->view('pages.unsubscribe', [
            'title' => __('mudeo.unsubscribe.done_title'),
            'email' => $found?->isForgotten() === false ? $found->email : null,
            'done' => $found !== null,
            'action' => null,
        ], 200, ['X-Robots-Tag' => 'noindex', 'Referrer-Policy' => 'no-referrer']);
    }

    /**
     * Ideas' emails to their writer: the button, and its POST turns them off.
     */
    public function showIdeas(Request $request, string $user): Response
    {
        $found = User::query()->find(Ids::decode($user) ?? 0);

        return response()->view('pages.idea-emails-off', ['title' => __('ideas.unsubscribe.title'), 'done' => $found === null || ! $found->idea_emails, 'action' => $request->fullUrl()], 200, self::HEADERS);
    }

    public function storeIdeas(string $user): Response
    {
        User::query()->whereKey(Ids::decode($user) ?? 0)->update(['idea_emails' => false]);

        return response()->view('pages.idea-emails-off', ['title' => __('ideas.unsubscribe.done_title'), 'done' => true, 'action' => null], 200, self::HEADERS);
    }

    /**
     * The choir's ready email: the button, and its POST (or the mail provider's one click) turns them off.
     */
    public function showChoir(Request $request, string $user): Response
    {
        $found = User::query()->find(Ids::decode($user) ?? 0);

        return response()->view('pages.choir-emails-off', ['title' => __('own_choir.email_off.title'), 'done' => $found === null || ! $found->choir_email, 'action' => $request->fullUrl()], 200, self::HEADERS);
    }

    public function storeChoir(string $user): Response
    {
        if (User::query()->whereKey(Ids::decode($user) ?? 0)->where('choir_email', true)->update(['choir_email' => false]) === 1) {
            app(RecordCounts::class)->serverAmount('choir_email_off', 1);
        }

        return response()->view('pages.choir-emails-off', ['title' => __('own_choir.email_off.done_title'), 'done' => true, 'action' => null], 200, self::HEADERS);
    }

    /**
     * Every email's footer link (MailUnsubscribe): what it would stop, with a button for that kind and one for everything
     * they didn't ask for (a plain form: the signed route needs no session or token).
     */
    public function showMail(Request $request, string $kind, string $who): Response
    {
        ['user' => $user, 'address' => $address] = MailUnsubscribe::who($who);
        $kind = MailKinds::offable($kind) ? $kind : MailKinds::ALL;
        $done = match (true) {
            $user !== null => $kind === MailKinds::ALL ? MailPreferences::allOff($user) : in_array($kind, MailPreferences::off($user), true),
            $address !== null => MailPreferences::unsubscribed($address),
            default => true,
        };

        return response()->view('pages.emails-off', ['kind' => $kind, 'done' => $done, 'account' => $user !== null, 'action' => $request->fullUrl()], 200, self::HEADERS);
    }

    /**
     * Its POST: the button (`all` for everything), or the mail provider's one click (RFC 8058's body, which names
     * nothing: the link's own kind). An address with no account stops everything it didn't ask for.
     */
    public function storeMail(Request $request, string $kind, string $who): Response
    {
        ['user' => $user, 'address' => $address] = MailUnsubscribe::who($who);
        $kind = MailKinds::offable($kind) && $request->input('all') !== '1' ? $kind : MailKinds::ALL;

        if ($user !== null) {
            MailPreferences::set($user, [$kind => false]);
        } elseif ($address !== null) {
            MailPreferences::unsubscribe($address);
            $kind = MailKinds::ALL;
        }

        return response()->view('pages.emails-off', ['kind' => $kind, 'done' => true, 'account' => $user !== null, 'action' => null], 200, self::HEADERS);
    }

    private function contact(string $sqid): ?MudeoContact
    {
        $id = $sqid === 'test' ? null : Ids::decode($sqid);

        return $id !== null ? MudeoContact::query()->find($id) : null;
    }
}
