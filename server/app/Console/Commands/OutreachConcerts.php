<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Actions\Outreach\Concerts;
use App\Actions\Outreach\ManageTargets;
use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Validator;

/**
 * Research's way in for concerts (docs/targeted-marketing-plan.md, 2.5: a person or an agent finds each concert page and
 * enters it by hand; no crawler). It reads the same research file Admin's import takes, organizations with their
 * `concert` (title, date, page, and each piece's title and composer as the program prints them, with the page that
 * says so), and shows what the matcher makes of every piece and why, so a person can check it. Nothing changes
 * unless --save, which adds them exactly as Admin's import does (a matched concert gets the approved repertoire draft).
 * Nothing is ever sent from here.
 */
final class OutreachConcerts extends Command
{
    protected $signature = 'app:outreach:concerts
        {file? : The research file (JSON): a list of rows, or { "rows": [...] }}
        {--json= : The same, base64-encoded, for a console without the file}
        {--save : Add them as Admin\'s import does; without it nothing changes}
        {--admin= : The admin it\'s done as, by email; the first admin when left out}';

    protected $description = 'Check concerts for the repertoire emails against the library, and add them with --save';

    public function handle(ManageTargets $targets): int
    {
        $rows = $this->rows();

        if ($rows === null) {
            $this->error('Give a research file, or --json with it base64-encoded: a list of rows, or { "rows": [...] }.');

            return self::FAILURE;
        }

        $matched = 0;
        $pieces = 0;

        foreach ($rows as $i => $row) {
            $this->line(sprintf('%d. %s', $i + 1, is_string($row['name'] ?? null) ? $row['name'] : '(no name)'));
            $check = Validator::make($row, ManageTargets::importRules());

            if ($check->fails()) {
                $this->warn('   Left out: '.$check->errors()->first());

                continue;
            }

            $concert = is_array($row['concert'] ?? null) ? $row['concert'] : null;

            if ($concert === null) {
                $this->line('   No concert.');

                continue;
            }

            $date = is_string($concert['date'] ?? null) ? $concert['date'] : null;
            $this->line('   '.$concert['title'].($date !== null ? ', '.$date : ', no date').' ('.$concert['url'].')');
            $this->line('   '.$this->window($date));

            foreach (array_filter((array) $concert['pieces'], 'is_array') as $given) {
                $piece = Concerts::piece($given);
                $pieces++;
                $matched += $piece['song'] !== null ? 1 : 0;
                $this->line(sprintf('   - %s%s: %s', $piece['title'], $piece['composer'] !== null ? ' ('.$piece['composer'].')' : '', $piece['song'] ?? 'no match'));
                $this->line('     '.Concerts::explain($piece['reason']));
            }
        }

        $this->info(sprintf('%d of %d pieces matched a song we can offer.', $matched, $pieces));

        if (! $this->option('save')) {
            $this->line('Nothing was changed: --save adds them.');

            return self::SUCCESS;
        }

        $admins = User::query()->where('is_admin', true)->whereNull('suspended_at');
        $admin = $this->option('admin') !== null ? $admins->where('email', strtolower((string) $this->option('admin')))->first() : $admins->orderBy('id')->first();

        if ($admin === null) {
            $this->error('No such admin.');

            return self::FAILURE;
        }

        $done = $targets->import(array_values($rows), $admin);
        $this->info(sprintf('Added %d, updated %d.', $done['added'], $done['updated']));

        foreach ($done['skipped'] as $skipped) {
            $this->warn(sprintf('Row %d (%s) left out: %s', $skipped['row'], $skipped['name'] ?? '', $skipped['reason']));
        }

        return self::SUCCESS;
    }

    /**
     * The file's rows, or null when there are none to read.
     *
     * @return list<array<string, mixed>>|null
     */
    private function rows(): ?array
    {
        $file = $this->argument('file');
        $json = $this->option('json');

        if (is_string($file) && $file !== '') {
            $text = is_file($file) ? (string) file_get_contents($file) : '';
        } else {
            $text = is_string($json) ? (string) base64_decode($json, true) : '';
        }

        $parsed = json_decode($text, true);
        $rows = is_array($parsed) && array_is_list($parsed) ? $parsed : (is_array($parsed) && is_array($parsed['rows'] ?? null) ? $parsed['rows'] : null);

        if ($rows === null || $rows === [] || ! array_is_list($rows)) {
            return null;
        }

        return array_values(array_map(static fn (mixed $row): array => is_array($row) ? $row : [], $rows));
    }

    /** When its email may go automatically: 6 to 3 weeks before the concert. */
    private function window(?string $date): string
    {
        if ($date === null) {
            return 'No date: never sent automatically (Hillel can still send it himself).';
        }

        $day = Carbon::parse($date);

        return sprintf('Sent automatically from %s to %s, at most 5 first emails a day.', $day->copy()->subWeeks(Concerts::EARLIEST_WEEKS)->toDateString(), $day->copy()->subWeeks(Concerts::LATEST_WEEKS)->toDateString());
    }
}
