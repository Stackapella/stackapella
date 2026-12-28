// A song in lanes (js/public/lanes.js): its pages of bars, and each part's notes as blocks. The song below is the server's too
// (tests/Unit/Pages/SongLanesTest.php): the first page both of them write has these same numbers.
import { besideNotes, laneBlocks, laneHtml, lanePages, syllable, stripHtml } from '/js/public/lanes.js';
import { assert, test } from './harness.js';

const song = {
    timeSignature: '3/4',
    pickupBeats: 1,
    parts: [
        { key: 'soprano', guide: { notes: [{ beat: 0, length: 1, pitch: 62, lyric: 'A-' }, { beat: 1, length: 2, pitch: 67, lyric: 'maz-' }, { beat: 3, length: 0.5, pitch: 71, lyric: 'ing' }, { beat: 3.5, length: 0.5, pitch: 67 }, { beat: 4, length: 5, pitch: 71, lyric: 'grace,' }, { beat: 9, length: 1, pitch: 64, lyric: 'the' }] } },
        { key: 'bass', guide: { notes: [{ beat: 1, length: 3, pitch: 43, lyric: 'oo' }, { beat: 4, length: 6, pitch: 43 }] } },
    ],
};
const near = (a, b) => JSON.stringify(a) === JSON.stringify(b);

test('lanes: two whole bars a page, the first with its upbeat', () => {
    assert(near(lanePages(song), [{ from: 0, to: 7, first: 1, last: 2 }, { from: 7, to: 10, first: 3, last: 3 }]), JSON.stringify(lanePages(song)));
    assert(near(lanePages(song, { per: 3 }), [{ from: 0, to: 10, first: 1, last: 3 }]), 'three when asked');
    assert(lanePages({ parts: [] }).length === 0, 'no notes, no pages');
});

test('lanes: where a word of the first two bars has no room, a card shows a bar at a time', () => {
    // The server's test has the same song and the same answer (SongLanesTest).
    const short = { timeSignature: '4/4', parts: [{ key: 'a', guide: { notes: [...'abcdefgh'].map((_, i) => ({ beat: i / 2, length: 0.5, pitch: 60, lyric: 'word' })).concat({ beat: 4, length: 4, pitch: 60, lyric: 'ah' }) } }] };
    assert(lanePages(short).length === 1 && lanePages(short, { words: 290 }).length === 2, JSON.stringify(lanePages(short, { words: 290 })));
    assert(near(lanePages(song, { words: 290 }), lanePages(song)), 'two where every word has its room');
    assert(lanePages(short, { per: 2, words: 600 }).length === 1, 'and two in a computer\'s wide lane');
});

test('lanes: a part has one tint in the light and one in the dark, in the app, on a canvas and on the site', async () => {
    const [app, site, home, canvas] = await Promise.all(['/css/painted.css', '/css/paper.css', '/css/landing-paper.css', '/js/lane-painter.js'].map(async (url) => (await fetch(url)).text()));
    const [light, dark] = ['light', 'dark'].map((mode) => app.match(new RegExp(`\\[data-theme\\$='-${mode}'\\] :is\\(.+?\\) \\{ --v-tint: oklch\\(from var\\(--v\\) (.+?) h\\); \\}`))?.[1]);
    assert(light && dark && light !== dark, `the app's rule, light and dark: ${light}, ${dark}`);
    const [day, night] = [":root.pp[data-theme$='-light'] { --l1", ":root.pp:not([data-theme$='-light']) { --l1: oklch"].map((rule) => site.split('\n').find((line) => line.includes(rule)) ?? '');
    for (const n of [1, 2, 3, 4]) {
        assert(day.includes(`--l${n}: oklch(from var(--c${n}) ${light} h)`), `the site's lane ${n} by day`);
        assert(night.includes(`--l${n}: oklch(from var(--c${n}) ${dark} h)`), `the site's lane ${n} in the dark`);
        assert(home.includes(`:root:root[data-theme$='-light'] .lnf-ln.lnf-v${n} { --tint: var(--l${n}, `), `the landing's lane ${n} by day`);
    }
    assert(canvas.includes(`\${light ? '${light}' : '${dark}'} h)`), "the Sing lane's");
});

test('lanes: a song full of notes shows a bar at a time', () => {
    const busy = { timeSignature: '4/4', parts: [{ key: 'a', guide: { notes: Array.from({ length: 32 }, (_, i) => ({ beat: i / 2, length: 0.5, pitch: 60 })) } }] };
    assert(near(lanePages(busy).map((p) => [p.first, p.last]), [[1, 1], [2, 2], [3, 3], [4, 4]]), JSON.stringify(lanePages(busy)));
});

test("lanes: a note's block is as long as it's held and as high as it's sung, its word on it", () => {
    const [first, second] = lanePages(song);
    assert(near(laneBlocks(song.parts[0], first), [
        { beat: 0, length: 1, x: 0, w: 14.29, y: 1, word: 'A' },
        { beat: 1, length: 2, x: 14.29, w: 28.57, y: 0.44, word: 'maz' },
        { beat: 3, length: 0.5, x: 42.86, w: 7.14, y: 0, word: 'ing' },
        { beat: 3.5, length: 0.5, x: 50, w: 7.14, y: 0.44, word: '' },
        { beat: 4, length: 3, x: 57.14, w: 42.86, y: 0, word: 'grace,' },
    ]), JSON.stringify(laneBlocks(song.parts[0], first)));
    // Held over the page: its rest on the next one, without its word.
    assert(near(laneBlocks(song.parts[0], second)[0], { beat: 7, length: 2, x: 0, w: 66.67, y: 0, word: '' }), JSON.stringify(laneBlocks(song.parts[0], second)[0]));
});

test('lanes: the markup hides every page but the one shown, and a word is never markup', () => {
    const page = { from: 0, to: 1, first: 1, last: 1 };
    const part = { key: 'a', guide: { notes: [{ beat: 0, length: 1, pitch: 60, lyric: '<b>&' }] } };
    assert(laneHtml(part, page, 0).includes('data-system="0" hidden') && !laneHtml(part, page, 0, true).includes('hidden'), laneHtml(part, page, 0));
    assert(laneHtml(part, page, 0).includes('&lt;b&gt;&amp;'), laneHtml(part, page, 0));
    assert(syllable(' lent-') === 'lent' && syllable(undefined) === '', 'hyphens off');
});

test('lanes: a whole song in one moving lane has every note where it is sung, and a word longer than its note beside it', () => {
    const notes = [{ beat: 0, length: 2, pitch: 60, lyric: 'A-' }, { beat: 2, length: 0.5, pitch: 67, lyric: 'bide' }, { beat: 7.5, length: 0.5, pitch: 60, lyric: '<i>' }];
    const html = stripHtml({ key: 'a', notes }, 8);
    assert(html.startsWith('<i data-beat="0" data-length="2" style="--x:0%;--w:25%;--y:1">A</i>'), html);
    assert(html.includes('--x:25%;--w:6.25%;--y:0"><b>bide</b></i>'), html);
    assert(html.includes('--x:93.75%;--w:6.25%;--y:1"><b class="ln-over">&lt;i&gt;</b></i>'), html);
    assert(stripHtml({ key: 'a', notes }, 8, 76).includes('--y:0">bide</i>'), 'inside it where a beat is wider');
    assert(stripHtml(null, 8) === '', 'no part, no notes');
});

test("lanes: on a phone a word longer than its note stands beside it, or is left off where it would run into the next; never cut", () => {
    // The server's test has the same blocks and the same answers (SongLanesTest).
    const blocks = [[0, 14.29, 1, 'A'], [14.29, 28.57, 0.44, 'maz'], [42.86, 7.14, 0.25, 'ing'], [50, 7.14, 0.44, ''], [57.14, 7.14, 0.5, 'pipes'], [64.28, 7.14, 0.5, 'pipes'], [71.42, 7.14, 0, 'pipes'], [78.56, 7.14, 1, 'A']];
    const said = besideNotes(blocks.map(([x, w, y, word]) => ({ beat: 0, length: 1, x, w, y, word })));
    assert(near(said, ['', '', 'ln-r2', '', 'ln-over ln-r4', 'ln-r4', 'ln-off ln-r4', '']), JSON.stringify(said));
});
