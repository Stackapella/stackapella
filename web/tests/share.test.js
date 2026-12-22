// Sharing (js/share.js): each part's peaks every 50 ms from the mix's start, the pre-filled posts,
// and the video's section.
import { blueskyIntent, gridRows, trackContour, trackPart, trackPeaks, videoSection, xIntent } from '/js/share.js';
import { ShareSheet } from '/js/components/share.js';
import { partPaths, tilePlaces } from '/js/components/video-preview.js';
import { assert, test } from './harness.js';

test('share: a part\'s peaks are one byte per 50 ms of the mix, from where it starts, at its level', () => {
    const sr = 1000;
    const samples = new Float32Array(1000).fill(0.5); // a second of sound
    const bytes = Uint8Array.from(atob(trackPeaks(samples, sr, { offsetSeconds: 0.5, volume: 0.8, mixSeconds: 2 })), (c) => c.charCodeAt(0));
    assert(bytes.length === 40, `${bytes.length} bytes`);
    assert(bytes[9] === 0 && bytes[10] === 102 && bytes[29] === 102 && bytes[30] === 0, `silent before, at its level during, silent after: ${[bytes[9], bytes[10], bytes[29], bytes[30]]}`);
});

test('share: the posts are pre-filled, and the video takes the chorus, at most a minute', () => {
    assert(xIntent('Hi & bye https://x.y/h/1').startsWith('https://x.com/intent/post?text=Hi%20%26%20bye'), xIntent('Hi & bye'));
    assert(blueskyIntent('a b').endsWith('text=a%20b'), 'bluesky');
    const chorus = videoSection({ mixSeconds: 200, sections: [{ name: 'Verse', startBeat: 0, endBeat: 32 }, { name: 'Chorus', startBeat: 32, endBeat: 64 }], beatSeconds: 0.5 });
    assert(chorus.startSeconds === 16 && chorus.endSeconds === 32, JSON.stringify(chorus));
    const whole = videoSection({ mixSeconds: 95 });
    assert(whole.startSeconds === 0 && whole.endSeconds === 60, JSON.stringify(whole));
    const short = videoSection({ mixSeconds: 20 });
    assert(short.endSeconds === 20, JSON.stringify(short));
});

test('share: a part\'s pitch is one byte per 50 ms of the mix, from where it starts, silent where nothing is sung', () => {
    // A second at 100 readings a second, half a second into a two-second mix: A3, a breath, then A4 with one slip an octave up.
    const hz = Float32Array.from({ length: 100 }, (_, i) => (i < 40 ? 220 : i < 60 ? 0 : i === 71 ? 880 : 440));
    const bytes = Uint8Array.from(atob(trackContour({ rate: 100, hz }, { offsetSeconds: 0.5, mixSeconds: 2 })), (c) => c.charCodeAt(0));
    assert(bytes.length === 40, `${bytes.length} bytes`);
    assert(bytes[9] === 0 && bytes[10] === 100 && bytes[17] === 100, `A3 is 1 + (57 - 24) * 3: ${[bytes[9], bytes[10], bytes[17]]}`);
    assert(bytes[18] === 0 && bytes[21] === 0 && bytes[22] === 136 && bytes[24] === 136 && bytes[29] === 136 && bytes[30] === 0, `the breath, A4, the slip passed over, the end: ${[...bytes.slice(18, 31)]}`);
    // The take's trimmed head can start before the mix.
    const early = Uint8Array.from(atob(trackContour({ rate: 100, hz }, { offsetSeconds: -0.3, mixSeconds: 1 })), (c) => c.charCodeAt(0));
    assert(early[0] === 100 && early[2] === 0 && early[6] === 136 && early[14] === 0, `${[...early]}`);
});

test('share: a track names its part only by an id the server takes', () => {
    assert(trackPart('3f2b8c1e-0d4a-4b5c-8e6f-1a2b3c4d5e6f').partId === '3f2b8c1e-0d4a-4b5c-8e6f-1a2b3c4d5e6f', 'a device UUID');
    assert(!('partId' in trackPart('demo-alto')) && !('partId' in trackPart(undefined)), 'anything else is left out');
});

test('share: a grid video\'s tiles fill their rows, inside the frame', () => {
    const rows = [1, 2, 3, 4, 5, 6, 7, 8, 9, 12].map((n) => gridRows(n).join(''));
    assert(rows.join() === '1,11,111,22,221,222,331,332,333,333', rows.join());
    for (let n = 1; n <= 9; n++) {
        const tiles = tilePlaces(n, 420, 1240);
        assert(tiles.length === n && tiles.every((p) => p.x >= 48 && p.x + p.w <= 1032.01 && p.y >= 420 && p.y + p.h <= 1240.01), `${n} tiles: ${JSON.stringify(tiles)}`);
    }
    // A part's line breaks at a breath and is lit when it sounds at the moment shown.
    const track = { peaks: btoa('\xc8'.repeat(80)), contour: btoa('\x64'.repeat(30) + '\x00'.repeat(10) + '\x64'.repeat(40)) };
    const paths = partPaths(track, { x: 0, y: 0, w: 480, h: 200, speed: 96 }, 0, 2);
    assert(paths.sings && (paths.pitch.match(/M/g) ?? []).length === 2, paths.pitch);
    assert(!partPaths({ peaks: track.peaks }, { x: 0, y: 0, w: 480, h: 200, speed: 96 }, 0, 2).pitch, 'an older share has no line');
});

test('share: HD and leaving out our card ask for Plus, and nothing changes without it', () => {
    const { sizeChanged, endCardChanged } = ShareSheet.methods;
    const free = { plus: false, hd: false, endCard: true, videoPlus: null };
    sizeChanged.call(free, true, { target: { checked: true } });
    assert(free.hd === false && free.videoPlus === 'video_hd', JSON.stringify(free));
    const card = { checked: false };
    endCardChanged.call(free, { target: card });
    assert(free.endCard === true && card.checked === true && free.videoPlus === 'video_mark', JSON.stringify(free));
    const plus = { plus: true, hd: false, endCard: true, videoPlus: null };
    sizeChanged.call(plus, true, { target: { checked: true } });
    endCardChanged.call(plus, { target: { checked: false } });
    assert(plus.hd === true && plus.endCard === false && plus.videoPlus === null, JSON.stringify(plus));
});
