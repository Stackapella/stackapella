<?php

declare(strict_types=1);

namespace App\Actions\Requests;

use App\Actions\Billing\SaleEmail;
use App\Models\SongRequest;
use App\Notifications\Admin\OpsAlert;
use App\Support\Admin\InboxEmail;
use App\Support\Http\Hosts;

/**
 * A song someone asked for, to the admins (InboxEmail), after one sat unseen for four days: the song, its writer and why,
 * never who asked. One the word filter held says only that.
 */
final class SongRequestedEmail
{
    public function __construct(private readonly InboxEmail $inbox) {}

    public function send(SongRequest $request): void
    {
        $t = static fn (string $key, array $with = []): string => (string) __('ops.request_mail.'.$key, $with);
        $held = $request->held_at !== null;
        $rows = array_filter([
            [$t('rows.song'), $request->title],
            $request->writer !== null ? [$t('rows.writer'), $request->writer] : null,
            $request->why !== null ? [$t('rows.why'), $request->why] : null,
        ]);

        $this->inbox->send('song-request', new OpsAlert(
            $held ? $t('held_subject') : $t('subject', ['title' => $request->title]),
            $t('title'),
            [$held ? $t('held_line') : $t('line')],
            $held ? [] : [SaleEmail::table($t('table'), array_values($rows))],
            ['label' => $t('open'), 'url' => Hosts::appUrl().'/admin/requests'],
        ));
    }
}
