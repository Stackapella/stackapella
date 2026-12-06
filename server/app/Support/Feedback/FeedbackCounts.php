<?php

declare(strict_types=1);

namespace App\Support\Feedback;

use App\Models\SupportMessage;

/**
 * Feedback's daily counts (docs/feedback-plan.md, "What we'd measure"), anonymous: the app's fb_open:<from> (the form
 * opened, by where from, `direct` with no moment) and fb_ask:<shown|right|off> (the choir ask), and the server's
 * fb_sent:<topic> (a message kept, by its topic, `none` when none was chosen). Home's one question has its own: the
 * app's fb_home_shown:<question> and the server's fb_home_sent:<question>, so fb_sent stays Contact us's.
 */
final class FeedbackCounts
{
    public const ASK = ['shown', 'right', 'off'];

    /** fb_open's `direct`: /contact opened with no moment (a typed or old link). */
    public const DIRECT = 'direct';

    /** @return list<string> */
    public static function appKinds(): array
    {
        return [
            ...array_map(static fn (string $from): string => 'fb_open:'.$from, [...SupportMessage::MOMENTS, self::DIRECT]),
            ...array_map(static fn (string $answer): string => 'fb_ask:'.$answer, self::ASK),
            ...array_map(static fn (string $question): string => 'fb_home_shown:'.$question, SupportMessage::QUESTIONS),
        ];
    }

    /** @return list<string> */
    public static function serverKinds(): array
    {
        return [
            ...array_map(static fn (string $topic): string => 'fb_sent:'.$topic, [...SupportMessage::CATEGORIES, SupportMessage::BETA, 'none']),
            ...array_map(self::homeSent(...), SupportMessage::QUESTIONS),
        ];
    }

    public static function sent(?string $topic): string
    {
        return 'fb_sent:'.($topic ?? 'none');
    }

    public static function homeSent(string $question): string
    {
        return 'fb_home_sent:'.$question;
    }
}
