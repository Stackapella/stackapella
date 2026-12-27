// Printable parts (js/print-score.js; docs/sheet-music-plan.md, slice 2): every free song laid out as
// a printed score has every bar once and in order, every note inside its bar and the page, the same
// notes as the MusicXML export, each tie drawn, the key signature on every staff, and one part's
// sheet the tune above it only when asked.
import { barsOf, measuresOf } from '/js/musicxml.js';
import { pagesTaken, takesMorePages } from '/js/paper-fit.js';
import { barsPerSystem, PAGE, printLayout, signaturePositions } from '/js/print-score.js';
import { assert, test } from './harness.js';

async function freeSongs() {
    const index = await (await fetch('/templates/index.json')).json();
    const ids = (index.templates ?? index).map((e) => (typeof e === 'string' ? e : e.id));
    return Promise.all(ids.map(async (id) => (await fetch(`/templates/${id}.json`)).json()));
}

test('print: every free song, every bar once and in order, every note inside its bar and the page, as the export writes them', async () => {
    for (const song of await freeSongs()) {
        const layout = printLayout(song);
        const bars = barsOf(song);
        const order = layout.systems.flatMap((s) => s.bars.map((b) => b.index));
        assert(order.join() === bars.map((_, i) => i).join(), `${song.id}: bars ${order}`);
        const written = song.parts.filter((p) => p.guide?.notes?.length);
        written.forEach((part, k) => {
            const items = layout.systems.flatMap((s) => s.staves[k].items);
            const exported = measuresOf(part, song, bars).flatMap((m) => m.items);
            assert(items.length === exported.length, `${song.id} ${part.key}: ${items.length} printed of ${exported.length}`);
            assert(items.filter((i) => i.kind === 'note').length === exported.filter((i) => !i.rest).length, `${song.id} ${part.key}: the notes`);
        });
        for (const sys of layout.systems) {
            assert(sys.right <= PAGE && sys.left > 0, `${song.id}: a system ${sys.left} to ${sys.right}`);
            for (const st of sys.staves) {
                for (const it of st.items) {
                    const bar = sys.bars.find((b) => b.index === it.bar);
                    assert(it.x >= bar.x && it.x <= bar.x + bar.width, `${song.id} ${st.key}: an item outside its bar`);
                }
                const tiesOut = st.items.filter((i) => i.tieOut).length;
                assert(st.ties.length >= tiesOut, `${song.id} ${st.key}: ${st.ties.length} ties for ${tiesOut}`);
            }
            const ys = sys.staves.map((s) => s.y);
            assert(ys.every((y, i) => i === 0 || y > ys[i - 1] + 40) && sys.height > ys.at(-1) + 40, `${song.id}: staves stacked apart`);
        }
        assert(layout.systems.filter((s) => s.barNumber === null).length === 1, `${song.id}: a bar number on every system but the first`);
    }
});

test('print: one part has the tune greyed above only when asked, and only when it isn\'t the tune', async () => {
    const song = (await freeSongs()).find((s) => s.id === 'amazing-grace');
    const alto = printLayout(song, { partKeys: ['alto'], cue: true });
    assert(alto.systems[0].staves.map((s) => `${s.key}${s.cue ? '*' : ''}`).join() === 'soprano*,alto', 'the tune above the alto');
    assert(printLayout(song, { partKeys: ['alto'] }).systems[0].staves.length === 1, 'not unless asked');
    assert(printLayout(song, { partKeys: ['soprano'], cue: true }).systems[0].staves.length === 1, 'the tune needs no tune above it');
    assert(alto.systems.every((s) => s.staves.every((st) => !st.chords.length)), 'no chords over a greyed tune or the alto');
    assert(printLayout(song).systems[0].staves[0].chords.length > 0, 'the chords over the tune in the score');
});

test('print: systems hold about sixteen beats, and the key signature sits where each clef has it', () => {
    assert(barsPerSystem('4/4') === 4 && barsPerSystem('3/4') === 5 && barsPerSystem('2/4') === 8 && barsPerSystem('6/8') === 5, 'bars a system');
    assert(signaturePositions('A', 'treble').join() === '8,5,9' && signaturePositions('A', 'bass').join() === '6,3,7', 'three sharps: F, C, G');
    assert(signaturePositions('Bb', 'treble').join() === '4,7' && signaturePositions('C', 'treble').length === 0, 'two flats; none');
});

/** A one-part song in `timeSignature`: its notes `[length, pitch]`, one after another, a pitch of null a rest. */
function oneLine(timeSignature, lengths, more = {}) {
    let beat = 0;
    const notes = [];
    for (const [length, pitch = 67] of lengths) {
        if (pitch !== null) notes.push({ beat, length, pitch, lyric: 'la' });
        beat += length;
    }
    return { key: 'C', timeSignature, pickupBeats: 0, tempo: 60, chords: [], ...more, parts: [{ key: 'soprano', name: 'Soprano', melody: true, range: { low: 60, high: 72 }, guide: { type: 'notes', notes } }] };
}
const T = 1 / 3;
/** What's printed, in short: q 8 16, `.` dotted, `3` a triplet's, `r` a rest, `~` tied on; and each "3" as the items it's over. */
function printed(song) {
    const NAMES = { whole: 'w', half: 'h', quarter: 'q', eighth: '8', '16th': '16', '32nd': '32' };
    const written = measuresOf(song.parts[0], song, barsOf(song)).flatMap((m) => m.items)
        .map((i) => `${i.rest ? 'r' : ''}${NAMES[i.type]}${i.dot ? '.' : ''}${i.triplet ? '3' : ''}${i.tieOut ? '~' : ''}`).join(' ');
    let before = 0;
    const threes = printLayout(song).systems.flatMap((s) => {
        const { triplets, items } = s.staves[0];
        const over = triplets.map((tr) => `${before + tr.first}-${before + tr.last}`);
        for (const tr of triplets) assert(Math.abs(tr.x - (items[tr.first].x + items[tr.last].x) / 2) < 1e-6, 'the 3 in the middle of its notes');
        before += items.length;
        return over;
    });
    return `${written} | ${threes.join(' ')}`;
}

test('print: a triplet is a beat whatever notes are in it, and its "3" is over those notes', () => {
    const rows = [
        // Blessed Assurance as it was first written, in 3/4: "fore-taste of glo-ry di-", then "all the day".
        ['3/4', [[1], [2 * T], [T], [T], [T], [T]], 'q q3 83 83 83 83 | 1-2 3-5', 'a quarter and an eighth, then three eighths'],
        ['3/4', [[1], [1], [T * 1.5], [T / 2], [T]], 'q q 8.3 163 83 | 2-4', 'a dotted eighth, a sixteenth and an eighth'],
        ['2/4', [[T], [T * 1.5], [T / 2], [0.5], [0.5]], '83 8.3 163 8 8 | 0-2', 'the dotted one second (La paloma, Shoshanat Yaakov)'],
        ['2/4', [[T, null], [T], [T], [1]], 'r83 83 83 q | 0-2', 'a rest in it'],
        ['4/4', [[2 * T], [2 * T], [2 * T], [2]], 'q3 q3 q3 h | 0-2', 'three quarters over two beats (Steal Away)'],
        ['4/4', [[4 * T], [4 * T], [4 * T]], 'h3 h3 h3 | 0-2', 'three halves over four'],
        ['2/4', [[T / 2], [T / 2], [T / 2], [0.5], [1]], '163 163 163 8 q | 0-2', 'three sixteenths in half a beat (Haul on the Bowline)'],
        ['3/4', [[2 * T], [1 + T], [1]], 'q3 83~ q q | 0-1', 'a note held on out of it is tied'],
        ['3/4', [[2 * T], [2 + T]], 'q3 83~ h | 0-1', 'and over two beats more'],
        ['4/4', [[0.75], [0.25], [1], [2]], '8. 16 q h | ', 'none in plain time'],
        ['6/8', [[T], [T], [T], [2 * T], [T]], '8 8 8 q 8 | ', 'nor in 6/8, whose thirds are its eighths'],
        ['6/8', [[T / 3], [T / 3], [T / 3], [2 * T], [1]], '163 163 163 q q. | 0-2', 'but three in an eighth there are'],
    ];
    for (const [timeSignature, lengths, want, what] of rows) {
        const got = printed(oneLine(timeSignature, lengths));
        assert(got === want, `${what}: ${got}, not ${want}`);
    }
    assert(printed(oneLine('2/4', [[T], [1], [1]], { pickupBeats: T })) === '83 q q | 0-0', `a pickup of a triplet's last eighth: ${printed(oneLine('2/4', [[T], [1], [1]], { pickupBeats: T }))}`);
});

test('print: in every song in the library a triplet has a "3" over all of its notes, and every note in it is a triplet\'s', async () => {
    let count = 0;
    const ids = await (await fetch('/tests/templates.json')).json();
    for (const id of ids) {
        const song = await (await fetch(`/tests/templates/${id}.json`)).json();
        const parts = (song.parts ?? []).filter((p) => p.guide?.notes?.length);
        if (!parts.length) continue;
        const layout = printLayout(song);
        parts.forEach((part, k) => {
            for (const { staves } of layout.systems) {
                const { items, triplets } = staves[k];
                const inside = new Set(triplets.flatMap(({ first, last }) => items.slice(first, last + 1)));
                count += triplets.length;
                for (const it of items) assert(!!it.triplet === inside.has(it), `${id} ${part.key}, bar ${it.bar}: ${it.triplet ? 'a triplet with no 3' : 'a 3 over a plain note'}`);
                for (const { first, last } of triplets) {
                    const long = items.slice(first, last + 1).reduce((sum, it) => sum + it.d, 0);
                    assert([12, 24, 48, 96].includes(long), `${id} ${part.key}, bar ${items[first].bar}: a triplet ${long} long`);
                }
            }
        });
    }
    assert(count > 100, `${count} triplets in the library`);
});

test('print: a word\'s own hyphen ("a--" in a song: "a-laying") is written once, as a syllable\'s is', () => {
    const notes = ['six', 'geese', 'a--', 'lay-', 'ing'].map((lyric, i) => ({ beat: i, length: 1, pitch: 67, lyric }));
    const song = { key: 'G', timeSignature: '4/4', pickupBeats: 0, tempo: 100, chords: [], parts: [{ key: 'soprano', name: 'Soprano', melody: true, range: { low: 67, high: 67 }, guide: { type: 'notes', notes } }] };
    const words = printLayout(song).systems.flatMap((s) => s.staves[0].items).filter((i) => i.kind === 'note').map((i) => i.word);
    assert(words.join(' ') === 'six geese a- lay- ing', words.join(' '));
    const sung = measuresOf(song.parts[0], song, barsOf(song)).flatMap((m) => m.items).filter((i) => !i.rest).map((i) => `${i.word.text}:${i.word.syllabic}`);
    assert(sung.slice(2).join(' ') === 'a:begin lay:middle ing:end', sung.join(' '));
});

test('print: a last bar is never alone on its line where the line before has three or more: one comes down to join it', async () => {
    const lines = (song, options) => printLayout(song, options).systems.map((sys) => sys.bars.length).join('+');
    const four = (count) => Array.from({ length: count * 4 }, () => [1]);
    const pickup = { pickupBeats: 1 };
    const rows = [
        [oneLine('4/4', four(8)), {}, '3+3+2', 'four a line, three with the time signature: the last two lines were four and one'],
        [oneLine('4/4', four(9)), {}, '3+4+2', 'two bars over stay two'],
        [oneLine('4/4', four(7)), {}, '3+4', 'a full last line'],
        [oneLine('4/4', four(5)), { fullFirst: true }, '3+2', 'the first line gives one too'],
        [oneLine('4/4', [[1], ...four(5)], pickup), { fullFirst: true }, '4+2', 'its pickup stays with it'],
        [oneLine('4/4', [[1], ...four(3)], pickup), { fullFirst: true, perSystem: 2 }, '3+1', 'a pickup is no bar: a line of two keeps both'],
    ];
    for (const [song, options, want, what] of rows) assert(lines(song, options) === want, `${what}: ${lines(song, options)}, not ${want}`);
    // Two bars that can't share a line without crowding stay on two.
    const wide = oneLine('4/4', four(8));
    wide.parts[0].guide.notes.slice(28).forEach((n) => (n.lyric = 'counterrevolutionaries'));
    assert(lines(wide, {}) === '3+4+1', `a last bar too wide to share its line: ${lines(wide, {})}`);

    const ids = await (await fetch('/tests/templates.json')).json();
    let [sheets, two] = [0, 0];
    for (const id of ids) {
        const song = await (await fetch(`/tests/templates/${id}.json`)).json();
        if (!(song.parts ?? []).some((p) => p.guide?.notes?.length)) continue;
        for (const options of [{}, { page: 820, perSystem: 4, names: false }, { page: 1150, perSystem: 6 }]) {
            const { systems } = printLayout(song, options);
            const [before, last] = [systems.at(-2), systems.at(-1)];
            sheets++;
            if (!before) continue;
            const whole = before.bars.length - (systems.length === 2 && (song.pickupBeats ?? 0) > 0 ? 1 : 0);
            assert(last.bars.length > 1 || whole < 3, `${id}: ${whole} bars, then one alone`);
            assert(last.right <= (options.page ?? PAGE) - 1.5, `${id}: the last line ends at ${last.right}`);
            if (last.bars.length === 2) two++;
        }
    }
    assert(sheets > 100 && two > 20, `${two} of ${sheets} sheets end with two bars`);
});

test('print: a sheet whose last bar is joined is known to take another page on a paper, whatever stands over its lines', () => {
    const of = (gap, ...heights) => heights.map((height, i) => ({ gap: i ? gap : 0, height }));
    assert(pagesTaken(of(10, 100, 100, 80), 300) === 1 && pagesTaken(of(10, 100, 100, 81), 300) === 2, 'the gaps between lines count');
    assert(pagesTaken(of(10, 200, 100, 200), 300) === 3 && pagesTaken(of(10, 300, 290, 0), 300) === 2, 'a line is never split; nothing is no page');

    // Eight lines, the last one 60 taller where the bar joins it; a heading `over` px tall above them.
    const line = { width: 1000, height: 340 };
    const was = Array.from({ length: 8 }, () => line);
    const next = [...was.slice(0, -1), { width: 1000, height: 400 }];
    const said = [];
    for (let over = 0; over < 500; over += 10) {
        const article = document.createElement('article');
        article.style.width = '320px'; // a phone's page: the paper's width is what counts
        article.innerHTML = `<h1 style="height:${over}px;margin:0"></h1>${'<div data-print-system style="height:90px;margin-top:10px"></div>'.repeat(8)}<p style="height:20px;margin:0"></p>`;
        document.body.append(article);
        const before = document.body.childElementCount;
        said.push(takesMorePages(article, was, next, 10));
        assert(!takesMorePages(article, was, was, 10) && !takesMorePages(article, next, was, 10), `${over}: never for the same lines, or shorter ones`);
        assert(document.body.childElementCount === before && article.querySelectorAll('[data-print-system]').length === 8, 'the page is left as it was');
        article.remove();
        // The same, counted by hand.
        const mm = 96 / 25.4;
        const hand = [[210, 297], [215.9, 279.4], [215.9, 355.6]].some(([w, h]) => {
            const [scale, room] = [((w - 24) * mm) / 1000, (h - 24) * mm];
            const pages = (lines) => pagesTaken([{ gap: 0, height: over }, ...lines.map((l) => ({ gap: 10, height: l.height * scale })), { gap: 0, height: 20 }], room);
            return pages(next) > pages(was);
        });
        assert(said.at(-1) === hand, `under ${over} px: ${said.at(-1)}, counted ${hand}`);
    }
    assert(said.includes(true) && said.includes(false), 'both, as the heading grows');
});
