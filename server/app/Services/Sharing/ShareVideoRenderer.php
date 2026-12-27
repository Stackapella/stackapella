<?php

declare(strict_types=1);

namespace App\Services\Sharing;

use App\Services\Audio\Ffmpeg;
use App\Support\AiVoices\AiMark;
use App\Support\Sharing\Karaoke;
use App\Support\Sharing\PartShades;
use Closure;
use GdImage;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Process;
use RuntimeException;

/**
 * Share as a video (docs/more-features-plan.md, feature 4): a 1080 x 1920 MP4 of a section of the
 * published mix. GD draws every layer in our font (the background with the title and singers, one
 * long strip of the parts' waveforms, each line of words as it's sung, the end card), and ffmpeg
 * only moves and encodes them: the strip scrolls past a now line, the words change at each
 * syllable. So the look is the same from every browser, and ffmpeg needs no text support (no
 * libass or drawtext), only overlay and H.264.
 *
 * Two layouts share all of it: `strip`, the parts' waveforms side by side in one strip, and `grid`
 * (docs/plus-value-plan.md, feature 4), a tile a part with its waveform and pitch line (VideoGrid), 720 x 1280 with a
 * small corner mark, or 1080 x 1920 without it.
 */
final class ShareVideoRenderer
{
    public const WIDTH = 1080;

    public const HEIGHT = 1920;

    /** How fast the waveforms scroll, in pixels a second (8 per 50 ms outline byte). */
    private const PIXELS_PER_SECOND = 160;

    private const WAVE_TOP = 600;

    private const WAVE_HEIGHT = 620;

    // Above the bottom fifth, where TikTok and Reels put their own captions and buttons.
    private const WORDS_TOP = 1270;

    private const WORDS_HEIGHT = 340;

    /** How low the grid goes without words: still above that bottom fifth. */
    private const GRID_FOOT = 1536;

    public function __construct(private readonly VideoGrid $grid) {}

    /**
     * @param  array{audio: string, ai?: bool, out: string, start: float, end: float, look: string, title: string, singers: string, song: string, link: string, tracks: list<array{name: string, color: string, peaks: string, contour?: string|null, note?: string|null}>, lines: list<list<array{text: string, start: float, end: float, joins: bool}>>, layout?: string, quality?: string, mark?: bool, aiNote?: string}  $job  `lines` already relative to `start`; `layout`, `quality`, `mark` and `aiNote` (its line when no tile can say it) are the grid's
     * @param  Closure(float): void  $progress  called with 0 to 1 as it goes
     */
    public function render(array $job, Closure $progress): void
    {
        $dir = sys_get_temp_dir().'/share-video-'.bin2hex(random_bytes(8));
        File::ensureDirectoryExists($dir);

        try {
            $grid = ($job['layout'] ?? 'strip') === 'grid';
            // A standard grid is drawn at its own size from the start: nothing is ever made big to be made small.
            $scale = $grid && ($job['quality'] ?? 'standard') !== 'hd' ? 2 / 3 : 1.0;
            [$width, $height] = [$this->px(self::WIDTH, $scale), $this->px(self::HEIGHT, $scale)];
            // The grid may end without our card (`mark` false, Plus): the video is the section alone.
            $card = ! $grid || ($job['mark'] ?? true);
            $section = round($job['end'] - $job['start'], 3);
            $total = $section + ($card ? (float) config('sharing.videos.end_card_seconds') : 0.0);
            $fps = (int) config('sharing.videos.fps');
            $look = Drawing::LOOKS[$job['look']] ?? Drawing::LOOKS['dark'];
            $job['tracks'] = PartShades::on($job['tracks'], light: $job['look'] === 'light');

            // Each still read once and repeated in memory (`loop`): an image input looped by the reader is decoded again
            // for every frame, the full-size background most of all.
            $inputs = [];
            $count = 0;
            $still = function (GdImage $image, string $name) use ($dir, &$inputs, &$count): int {
                $this->png($image, "{$dir}/{$name}.png");
                array_push($inputs, '-i', "{$dir}/{$name}.png");

                return $count++;
            };
            $repeat = "loop=loop=-1:size=1:start=0,setpts=N/{$fps}/TB";
            // Each still converted to the video's colour format once, before it's repeated, not on every frame.
            [$background, $top] = $this->background($job, $look, $scale, $grid, $grid && $card && $scale < 1);
            $filters = ['['.$still($background, 'background').":v]format=yuv420p,{$repeat},trim=duration={$total}[bg]"];

            if ($grid) {
                $bottom = $job['lines'] !== [] ? self::WORDS_TOP - 30 : self::GRID_FOOT;
                array_push($filters, ...$this->grid->filters($job['tracks'], $look, 'bg', $width, $height, $top, $this->px($bottom, $scale), $scale, (float) $job['start'], $section, $still));
                $last = 'grid';
            } else {
                $speed = self::PIXELS_PER_SECOND;
                array_push(
                    $filters,
                    '['.$still($this->strip($job, $look, $section), 'strip').":v]format=yuva420p,{$repeat}[strip]",
                    '['.$still($this->front($look), 'front').":v]format=yuva420p,{$repeat}[front]",
                    "[bg][strip]overlay=x='-t*{$speed}':y=".self::WAVE_TOP.':format=yuv420:shortest=0:eof_action=repeat[a]',
                    '[a][front]overlay=x=0:y='.self::WAVE_TOP.':format=yuv420[b]',
                );
                $last = 'b';
            }

            if ($job['lines'] !== []) {
                array_push($inputs, '-f', 'concat', '-safe', '0', '-i', $this->words($job['lines'], $look, $section, $dir, $scale));
                $filters[] = '['.$count++.":v]format=yuva420p,fps={$fps}[words]";
                $filters[] = "[{$last}][words]overlay=x=0:y=".$this->px(self::WORDS_TOP, $scale).":format=yuv420:eof_action=pass:enable='lt(t,{$section})'[c]";
                $last = 'c';
            }

            if ($card) {
                $filters[] = '['.$still($this->endCard($job, $look, $scale), 'end').":v]format=yuva420p,{$repeat}[end]";
                $filters[] = "[{$last}][end]overlay=x=0:y=0:format=yuv420:enable='gte(t,{$section})'[video]";
            } else {
                $filters[] = "[{$last}]null[video]";
            }

            $progress(0.1);
            $fadeOut = round(max(0, $section - 0.6), 3);
            $filters[] = "[{$count}:a]afade=t=in:d=0.05,afade=t=out:st={$fadeOut}:d=0.6,apad=whole_dur={$total}[audio]";

            // One thread on the one-vCPU worker (config sharing.videos.threads; 0 is ffmpeg's own choice).
            $threads = (int) config('sharing.videos.threads', 1);
            $command = [
                'ffmpeg', '-hide_banner', '-nostats', '-loglevel', 'error', '-y',
                ...($threads > 0 ? ['-filter_complex_threads', (string) $threads, '-filter_threads', (string) $threads] : []),
                ...$inputs,
                '-ss', (string) $job['start'], '-t', (string) $section, '-i', $job['audio'],
                '-filter_complex', implode(';', $filters),
                '-map', '[video]', '-map', '[audio]', '-t', (string) $total,
                ...($threads > 0 ? ['-threads', (string) $threads] : []),
                '-c:v', 'libx264', '-preset', 'superfast', '-crf', '23', '-maxrate', '1600k', '-bufsize', '3200k', '-pix_fmt', 'yuv420p', '-r', (string) $fps,
                '-c:a', 'aac', '-b:a', '128k', '-ac', '2', ...(($job['ai'] ?? false) ? AiMark::mp4Metadata() : []), '-movflags', '+faststart',
                '-progress', 'pipe:1',
                $job['out'],
            ];

            $result = Process::timeout(280)->run($command, static function (string $type, string $output) use ($progress, $total): void {
                if ($type === 'out' && preg_match_all('/out_time_us=(\d+)/', $output, $matches) > 0) {
                    $seconds = (int) end($matches[1]) / 1_000_000;
                    $progress(0.1 + 0.88 * min(1, $seconds / max(0.1, $total)));
                }
            });

            if (! $result->successful() || ! is_file($job['out']) || filesize($job['out']) === 0) {
                throw new RuntimeException('ffmpeg could not make the video: '.mb_strimwidth($result->errorOutput(), 0, 500, '...'));
            }

            if ($job['ai'] ?? false) {
                app(Ffmpeg::class)->assertMarked($job['out']);
            }
        } finally {
            File::deleteDirectory($dir);
        }
    }

    /**
     * The still frame, and where its words end (the grid starts under them; the strip keeps its own place).
     *
     * @param  array{title: string, singers: string, song: string, aiNote?: string}  $job
     * @param  array{background: string, text: string, muted: string, line: string}  $look
     * @return array{0: GdImage, 1: int}
     */
    private function background(array $job, array $look, float $scale, bool $grid, bool $corner): array
    {
        $px = fn (float $value): int => $this->px($value, $scale);
        $image = Drawing::canvas($px(self::WIDTH), $px(self::HEIGHT), $look['background']);
        $bold = Drawing::font('bold');
        $medium = Drawing::font('medium');
        // The grid's words start where its tiles do.
        $left = $grid ? VideoGrid::MARGIN : 80;
        $room = $px(self::WIDTH - 2 * $left);

        $y = 250;
        foreach (Drawing::wrap($job['title'], 66 * $scale, $bold, $room, 2) as $line) {
            Drawing::text($image, $line, 66 * $scale, $px($left), $px($y), Drawing::color($image, $look['text']), $bold);
            $y += 88;
        }

        Drawing::text($image, Drawing::wrap($job['singers'], 38 * $scale, $medium, $room, 1)[0] ?? '', 38 * $scale, $px($left), $px($y + 10), Drawing::color($image, $look['text']), $medium);

        foreach (array_filter([$job['song'], $grid ? ($job['aiNote'] ?? '') : '']) as $line) {
            Drawing::text($image, Drawing::wrap($line, 32 * $scale, $medium, $room, 1)[0] ?? '', 32 * $scale, $px($left), $px($y + 64), Drawing::color($image, $look['muted']), $medium);
            $y += 48;
        }

        if (! $grid) {
            Drawing::text($image, 'Stackapella', 34, 80, self::HEIGHT - 70, Drawing::color($image, $look['muted']), $bold);
        } elseif ($corner) {
            // The free grid's mark: small, in the top corner, where no app puts its own buttons over it.
            $wide = Drawing::width('Stackapella', 28 * $scale, $bold);
            Drawing::text($image, 'Stackapella', 28 * $scale, $px(self::WIDTH - $left) - $wide, $px(150), Drawing::color($image, $look['muted']), $bold);
        }

        return [$image, $px($y + 60)];
    }

    /**
     * Every part's waveform for the section, side by side in lanes, starting half a screen in so
     * the section's first moment sits on the now line at the start.
     *
     * @param  array{start: float, tracks: list<array{name: string, color: string, peaks: string}>}  $job
     * @param  array{background: string, text: string, muted: string, line: string}  $look
     */
    private function strip(array $job, array $look, float $section): GdImage
    {
        $half = intdiv(self::WIDTH, 2);
        $width = $half * 2 + (int) ceil($section * self::PIXELS_PER_SECOND);
        $image = Drawing::canvas($width, self::WAVE_HEIGHT);
        $tracks = $job['tracks'];
        $lane = intdiv(self::WAVE_HEIGHT, max(1, count($tracks)));
        $from = (int) floor($job['start'] * 20);
        $count = (int) ceil($section * 20);
        $step = intdiv(self::PIXELS_PER_SECOND, 20);

        foreach ($tracks as $i => $track) {
            $outline = (string) base64_decode($track['peaks'], true);
            Drawing::bars($image, $outline, $half, $i * $lane + intdiv($lane, 2), (int) round($lane * 0.42), $step, $step - 3, Drawing::color($image, $track['color']), $from, $count);
        }

        return $image;
    }

    /**
     * What sits over the moving waveforms: the now line, and the part already sung faded back.
     *
     * @param  array{background: string, text: string, muted: string, line: string}  $look
     */
    private function front(array $look): GdImage
    {
        $image = Drawing::canvas(self::WIDTH, self::WAVE_HEIGHT);
        $half = intdiv(self::WIDTH, 2);
        imagefilledrectangle($image, 0, 0, $half - 1, self::WAVE_HEIGHT, Drawing::color($image, $look['background'], 50));
        imagefilledrectangle($image, $half - 2, 0, $half + 1, self::WAVE_HEIGHT, Drawing::color($image, $look['line'], 20));

        return $image;
    }

    /**
     * @param  array{title: string, link: string}  $job
     * @param  array{background: string, text: string, muted: string, line: string}  $look
     */
    private function endCard(array $job, array $look, float $scale): GdImage
    {
        $width = $this->px(self::WIDTH, $scale);
        $image = Drawing::canvas($width, $this->px(self::HEIGHT, $scale), $look['background']);
        $bold = Drawing::font('bold');
        $medium = Drawing::font('medium');
        $made = __('sharing.video.made_with');
        Drawing::text($image, $made, 58 * $scale, intdiv($width - Drawing::width($made, 58 * $scale, $bold), 2), $this->px(880, $scale), Drawing::color($image, $look['text']), $bold);
        $link = Drawing::wrap($job['link'], 40 * $scale, $medium, $this->px(self::WIDTH - 120, $scale), 1)[0] ?? '';
        Drawing::text($image, $link, 40 * $scale, intdiv($width - Drawing::width($link, 40 * $scale, $medium), 2), $this->px(980, $scale), Drawing::color($image, $look['muted']), $medium);

        return $image;
    }

    /**
     * One picture for each moment the words change (each syllable as it's sung), and ffmpeg's
     * concat list that shows each until the next.
     *
     * @param  list<list<array{text: string, start: float, end: float, joins: bool}>>  $lines
     * @param  array{background: string, text: string, muted: string, line: string}  $look
     */
    private function words(array $lines, array $look, float $section, string $dir, float $scale): string
    {
        // [when, line, the last syllable sung (-1 before the first)]
        $states = [[0.0, 0, -1]];
        foreach ($lines as $l => $line) {
            foreach ($line as $s => $syllable) {
                $states[] = [$syllable['start'], $l, $s];
            }
        }

        $list = "ffconcat version 1.0\n";
        $file = '';
        $count = count($states);

        for ($i = 0; $i < $count; $i++) {
            [$at, $l, $s] = $states[$i];
            $next = $states[$i + 1][0] ?? $section;
            $duration = round($next - $at, 3);

            if ($duration <= 0) {
                continue;
            }

            $file = sprintf('%s/words-%04d.png', $dir, $i);
            $this->png($this->wordsFrame($lines[$l], $lines[$l + 1] ?? null, $s, $look, $scale), $file);
            $list .= "file '".basename($file)."'\nduration {$duration}\n";
        }

        // The concat format shows the last file's duration only when it's listed once more.
        $list .= "file '".basename($file)."'\n";
        File::put("{$dir}/words.txt", $list);

        return "{$dir}/words.txt";
    }

    /**
     * @param  list<array{text: string, start: float, end: float, joins: bool}>  $line
     * @param  list<array{text: string, start: float, end: float, joins: bool}>|null  $next
     * @param  array{background: string, text: string, muted: string, line: string}  $look
     */
    private function wordsFrame(array $line, ?array $next, int $through, array $look, float $scale): GdImage
    {
        $width = $this->px(self::WIDTH, $scale);
        $image = Drawing::canvas($width, $this->px(self::WORDS_HEIGHT, $scale));
        $bold = Drawing::font('bold');
        $full = Karaoke::text($line);
        $size = 60.0;

        while ($size > 30 && Drawing::width($full, $size * $scale, $bold) > (self::WIDTH - 120) * $scale) {
            $size -= 2;
        }

        $size *= $scale;
        $x = intdiv($width - Drawing::width($full, $size, $bold), 2);
        $y = $this->px(120, $scale);
        // The line in the muted colour, then what's been sung over it in the text colour.
        Drawing::text($image, $full, $size, $x, $y, Drawing::color($image, $look['muted']), $bold);

        if ($through >= 0) {
            Drawing::text($image, Karaoke::text($line, $through), $size, $x, $y, Drawing::color($image, $look['text']), $bold);
        }

        if ($next !== null) {
            $upcoming = Karaoke::text($next);
            $small = 40.0;
            while ($small > 24 && Drawing::width($upcoming, $small * $scale, $bold) > (self::WIDTH - 160) * $scale) {
                $small -= 2;
            }
            $small *= $scale;
            Drawing::text($image, $upcoming, $small, intdiv($width - Drawing::width($upcoming, $small, $bold), 2), $this->px(230, $scale), Drawing::color($image, $look['muted'], 40), $bold);
        }

        return $image;
    }

    /** A measure at 1080 wide, in this video's pixels: even, as its colour is kept at half size. */
    private function px(float $value, float $scale): int
    {
        return $scale === 1.0 ? (int) round($value) : 2 * (int) round($value * $scale / 2);
    }

    private function png(GdImage $image, string $path): void
    {
        imagealphablending($image, false);
        imagesavealpha($image, true);

        if (! imagepng($image, $path, 1)) {
            throw new RuntimeException("GD could not write {$path}.");
        }
    }
}
