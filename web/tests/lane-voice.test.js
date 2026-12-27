// Your voice's dot on the note lane (js/lane-painter.js): drawn while you sing however late the headphones make the
// reading (Bluetooth), gone when you stop, bigger the louder you sing (js/livevoice.js), and never a hand in the score.
import { dotRadius, LanePainter } from '/js/lane-painter.js';
import { follow, voiceFollower } from '/js/livevoice.js';
import { assert, test } from './harness.js';

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const NOTE = { beat: 0, length: 8, pitch: 67 };

/** A lane on the page, and its painter, 60 px/s of a held G4. */
function lane() {
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:0;top:0;width:390px;height:300px;opacity:0;pointer-events:none';
    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'display:block;width:390px;height:300px';
    host.append(canvas);
    document.body.append(host);
    const painter = new LanePainter(canvas, host).set({ notes: [NOTE], beatSeconds: 1, state: 'turn' });
    return { host, painter, done: () => { painter.destroy(); host.remove(); } };
}

/** Sings the held note for `seconds`, each reading placed `delay` before the song's clock, as Sing places it; each frame's head. */
function sing({ host, painter }, { delay, seconds = 1.5, from = 1 }) {
    let voice = voiceFollower();
    const heads = [];
    for (let at = from; at < from + seconds; at += 0.02) {
        voice = follow(voice, { seconds: at - delay, hz: hz(67), loudness: -30 }, NOTE);
        painter.set({ position: at, voice: Object.freeze(voice.points.map((p) => Object.freeze({ ...p }))) }).draw(); // frozen: drawing never moves a reading
        heads.push(host.dataset.head);
    }
    return { voice, heads, end: from + seconds - 0.02 };
}

for (const delay of [0, 0.09, 0.15, 0.2, 0.28, 0.3]) {
    test(`lane voice: the dot stays while you sing with ${Math.round(delay * 1000)} ms of delay, and goes when you stop`, () => {
        const l = lane();
        const { heads, voice, end } = sing(l, { delay });
        const off = heads.slice(2).filter((h) => h !== 'live').length; // a late first reading is believed on the second
        assert(off === 0, `${off} of ${heads.length} frames without it`);
        for (let at = end; at < end + 0.16; at += 0.02) l.painter.set({ position: at, voice: voice.points }).draw();
        assert(l.host.dataset.head === 'off', `silent: ${l.host.dataset.head}`);
        l.done();
    });
}

test('lane voice: a loop back or a seek drops the dot until you sing again', () => {
    const l = lane();
    const { voice } = sing(l, { delay: 0.15 });
    l.painter.set({ position: 0.5, voice: voice.points }).draw();
    assert(l.host.dataset.head === 'off', `went back: ${l.host.dataset.head}`);
    const again = sing(l, { delay: 0.15, from: 0.6 });
    assert(again.heads.slice(2).every((h) => h === 'live'), 'sung again: live');
    l.done();
});

test('lane voice: steady singing draws bigger the louder it is, and the softest is still big', () => {
    const level = (loudness) => {
        let s = voiceFollower();
        for (let t = 0; t < 2; t += 0.02) s = follow(s, { seconds: t, hz: hz(67), loudness }, NOTE);
        return s.points.at(-1).level;
    };
    const [soft, medium, loud] = [-49, -38, -26].map(level);
    assert(soft < 0.1 && Math.abs(medium - 0.5) < 0.05 && loud > 0.95, `${soft} ${medium} ${loud}`);
    for (const bar of [14, 24, 34, 39]) {
        assert(dotRadius(bar, soft) >= 11, `22 px across at the least: ${dotRadius(bar, soft)}`);
        assert(dotRadius(bar, loud) >= dotRadius(bar, soft) * 1.3, 'loud is clearly bigger');
        assert(2 * dotRadius(bar, 1) < Math.max(bar * 1.35, 32), `never over its note's ring: ${2 * dotRadius(bar, 1)} on ${bar}`);
    }
});

test('lane voice: loudness changes the size only, never what counts as in tune', () => {
    const run = (loudness) => {
        let s = voiceFollower();
        for (let t = 0; t < 2; t += 0.02) s = follow(s, { seconds: t, hz: hz(67 + 0.5 * Math.sin(t * 5)), loudness }, NOTE);
        return JSON.stringify([[...s.lit], [...s.hits], s.points.map((p) => [p.seconds, p.midi, p.alpha])]);
    };
    assert(run(-49) === run(-12), 'the same hits and the same line');
});

test('lane voice: with no voice heard, an empty ring comes after two seconds of your notes, and goes once you are heard', () => {
    const l = lane();
    const shown = () => l.host.dataset.unheard !== undefined;
    const run = (from, to, props) => { for (let at = from; at <= to; at += 0.05) l.painter.set({ position: at, ...props }).draw(); };
    run(-2, 1.9, { listening: true, voice: [] }); // the count-in isn't counted
    assert(!shown(), 'not before two seconds of notes');
    run(1.95, 2.2, {});
    assert(shown(), 'after two seconds');
    l.painter.set({ listening: false }).draw();
    assert(!shown(), 'mic off, or not your turn: gone');
    run(2.25, 4.5, { listening: true });
    assert(shown(), 'counted again from there');
    sing(l, { delay: 0.28, from: 4.6, seconds: 0.2 });
    assert(!shown() && l.host.dataset.head === 'live', 'heard, late headphones too: gone');
    l.painter.set({ position: 1, voice: [] }).draw();
    run(1.05, 2.9, {});
    assert(!shown(), 'a seek starts the count again');
    run(2.95, 3.2, {});
    l.painter.set({ position: 8.5 }).draw();
    assert(!shown(), 'never in a rest');
    l.done();
});

test('lane voice: listening to the song, or to a take, never shows the empty ring', () => {
    const l = lane();
    for (let at = 0; at < 6; at += 0.05) l.painter.set({ position: at, voice: [] }).draw();
    assert(l.host.dataset.unheard === undefined, 'nothing asked of you');
    l.done();
});

test('lane voice: the glow swells as a voice comes in after a silence, and not after a gap in a word', () => {
    const l = lane();
    l.painter.set({ position: 0.5, voice: [] }).draw();
    const first = sing(l, { delay: 0, from: 1, seconds: 0.3 });
    const came = l.painter.cameInAt;
    assert(came >= 1 && came < 1.1, `came in: ${came}`);
    // A reading after a quarter of a second of silence: the same voice, going on.
    for (let at = first.end; at < first.end + 0.25; at += 0.02) l.painter.set({ position: at, voice: first.voice.points }).draw();
    sing(l, { delay: 0, from: first.end + 0.25, seconds: 0.2 });
    assert(l.painter.cameInAt === null, `a short gap: ${l.painter.cameInAt}`);
    const last = sing(l, { delay: 0, from: 2, seconds: 0.2 });
    for (let at = last.end; at < last.end + 0.7; at += 0.02) l.painter.set({ position: at, voice: last.voice.points }).draw();
    sing(l, { delay: 0, from: last.end + 0.7, seconds: 0.2 });
    assert(l.painter.cameInAt > 2.5, `after a breath: ${l.painter.cameInAt}`);
    l.done();
});

test('lane voice: the dot sits at its own pitch, louder or softer', () => {
    for (const level of [0, 1]) {
        const l = lane();
        const at = { position: 2, voice: [{ seconds: 2, midi: 66.4, alpha: 1, level }] };
        l.painter.set(at).draw();
        const head = l.painter.headNow({ x: () => 100, mid: (p) => 10 * (70 - p), nowX: 100, barH: 34, top: 0, bottom: 300, dt: 0, still: true });
        assert(Math.abs(head.y - 36) < 1e-6 && head.x === 100, `${level}: ${head.x}, ${head.y}`);
        l.done();
    }
});

test('lane voice: with no connection for the synth\'s worker, a part is sung on the page, and Play never waits for good', async () => {
    const real = globalThis.Worker;
    let asked = 0;
    globalThis.Worker = class { // one whose file didn't come
        constructor() {
            asked++;
            setTimeout(() => this.onerror?.(new Event('error', { cancelable: true })), 20);
        }
        postMessage() {}
    };
    try {
        const { renderOff } = await import('/js/embed/lane.js?no-worker'); // its own copy, with no worker yet
        const late = new Promise((resolve) => setTimeout(() => resolve('still waited for'), 8000));
        const sung = (pitch) => Promise.race([renderOff([{ beat: 0, length: 2, pitch }], { bpm: 90, sampleRate: 8000 }), late]);
        const both = await Promise.all([sung(60), sung(64)]);
        const after = await sung(67);
        for (const samples of [...both, after]) assert(samples instanceof Float32Array && samples.some((x) => x !== 0), `sung here: ${samples}`);
        assert(asked === 1, `one that can't start isn't asked for again: ${asked}`);
    } finally {
        globalThis.Worker = real;
    }
});
