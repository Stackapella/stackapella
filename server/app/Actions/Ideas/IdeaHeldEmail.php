<?php

declare(strict_types=1);

namespace App\Actions\Ideas;

use App\Actions\Billing\SaleEmail;
use App\Models\Idea;
use App\Notifications\Admin\OpsAlert;
use App\Support\Admin\InboxEmail;
use App\Support\Http\Hosts;

/**
 * An idea waiting for Hillel's yes, to the admins (InboxEmail): a new writer's, with its tune and note, or one that reports
 * took off the shelf, saying only that. Never whose. One that needs no yes emails nobody.
 */
final class IdeaHeldEmail
{
    public function __construct(private readonly InboxEmail $inbox) {}

    public function send(Idea $idea, bool $reported = false): void
    {
        $t = static fn (string $key, array $with = []): string => (string) __('ops.idea_mail.'.$key, $with);
        $title = $idea->template->title;

        $this->inbox->send('idea', new OpsAlert(
            $reported ? $t('reported_subject') : $t('subject', ['title' => $title]),
            $t('title'),
            [$t($reported ? 'reported_line' : 'line')],
            $reported ? [] : [SaleEmail::table($t('table'), array_values(array_filter([[$t('rows.tune'), $title], $idea->note !== null ? [$t('rows.note'), $idea->note] : null])))],
            ['label' => $t('open'), 'url' => Hosts::appUrl().'/admin/ideas'],
        ));
    }
}
