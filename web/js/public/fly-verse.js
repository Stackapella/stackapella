// "Play the verse" on Fly the Song's page (server/resources/views/site/fly-the-song.blade.php): the song's own notes (App\Support\Pages\FlyTune),
// the tune over the parts under it, in the site's own synth voices, never a singer's recording. It starts from a tap alone, everything on the
// audio clock at once, and the plane flies along the drawn tune by that same clock. With less motion the plane stays, and the line being
// sung is lit.

import { audio, hz, reducedMotion, voice } from './voices.js';

const RUN_UP = 0.4; // seconds from the tap to the first note: as long as the plane takes from where it waits to the first ring
const TUNE = 0.15; // how loud, and each part under it
const UNDER = 0.045;
const BREATH = 0.05; // seconds a note ends before the next, so one pitch sung twice is heard twice
const AHEAD = 0.38; // of a phone's width: where the plane is kept as the pictures scroll by

/** Which line of words is sung at `beat`: `lines` are the beats they begin on. */
export const lineAt = (lines, beat) => Math.max(0, lines.findLastIndex((from) => beat >= from));

/** Every note of the verse in seconds from its first beat: `{ at, long, midi, level }`. */
export const notesOf = ({ tempo, parts }) => parts.flatMap((notes, part) => notes.map(([beat, long, midi]) => ({
    at: beat * 60 / tempo, long: long * 60 / tempo - BREATH, midi, level: part ? UNDER : TUNE,
})));

/** The height and the lean of a drawn path at any place across it: read off it once, for a path that only goes to the right. */
export function heights(path, width, step = 4) {
    const long = path.getTotalLength();
    const read = [];
    for (let at = 0; at <= long; at += step) read.push(path.getPointAtLength(at));
    read.push(path.getPointAtLength(long));
    let i = 0;
    return (x) => {
        const to = Math.min(Math.max(x, 0), width);
        while (i > 0 && read[i].x > to) i -= 1;
        while (i < read.length - 2 && read[i + 1].x < to) i += 1;
        const [a, b] = [read[i], read[i + 1]];
        const run = b.x - a.x || 1;
        return { y: a.y + (b.y - a.y) * Math.min(1, Math.max(0, (to - a.x) / run)), lean: Math.atan2(b.y - a.y, run) * 180 / Math.PI };
    };
}

/** The verse of `section`: `stop()` ends it, `onStart` is called as it begins (the film then stops). */
export function mountVerse(section, { onStart = () => {} } = {}) {
    const verse = JSON.parse(section.dataset.flyVerse);
    const find = (name) => section.querySelector(`[data-verse-${name}]`);
    const [button, word, scroll, path, plane, flown] = ['play', 'word', 'scroll', 'path', 'plane', 'flown'].map(find);
    const lines = [...section.querySelectorAll('[data-verse-line]')];
    const width = path.ownerSVGElement.viewBox.baseVal.width;
    const first = { said: word.textContent, plane: plane.getAttribute('transform') };
    const seconds = verse.beats * 60 / verse.tempo;
    let playing = null;
    let height = null;

    function light(now) {
        section.toggleAttribute('data-now', now !== null);
        lines.forEach((line, i) => line.toggleAttribute('data-now', i === now));
    }

    function stop(said = first.said) {
        if (!playing) return;
        const { voices, frame } = playing;
        playing = null;
        cancelAnimationFrame(frame);
        for (const sung of voices) sung.stop();
        button.removeAttribute('data-on');
        word.textContent = said;
        light(null);
        plane.setAttribute('transform', first.plane);
        flown.setAttribute('width', 0);
    }

    function fly() {
        const at = playing.clock.currentTime - playing.from;
        if (at >= seconds) return stop(button.dataset.again);
        const beat = at * verse.tempo / 60;
        const now = lineAt(verse.lines, beat);
        if (now !== playing.now) light(playing.now = now);
        if (!playing.still) {
            const x = Math.min(width, verse.in + beat * verse.beat);
            const { y, lean } = height(x);
            plane.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(lean * 0.7).toFixed(1)})`);
            flown.setAttribute('width', x.toFixed(1));
        }
        follow(beat, now);
        playing.frame = requestAnimationFrame(fly);
    }

    /** Where the pictures run past the screen: with the plane, or a line at a time with less motion. A hand on them has them to itself. */
    function follow(beat, now) {
        const room = scroll.scrollWidth - scroll.clientWidth;
        if (room < 2 || playing.held) return;
        const share = playing.still ? now / lines.length : (verse.in + beat * verse.beat) / width;
        const to = Math.min(room, Math.max(0, share * scroll.scrollWidth - (playing.still ? 0 : scroll.clientWidth * AHEAD)));
        // From wherever it was left, it catches up smoothly.
        const from = scroll.scrollLeft;
        scroll.scrollLeft = playing.still || Math.abs(to - from) < 2 ? to : from + (to - from) * 0.12;
    }

    function play() {
        onStart();
        height ??= heights(path, width);
        const clock = audio();
        const from = clock.currentTime + RUN_UP;
        const voices = notesOf(verse).map(({ at, long, midi, level }) => {
            const sung = voice(hz(midi), { at: from + at, level, attack: 0.035, release: 0.06, timbre: 'oo' });
            sung.stop(from + at + long - clock.currentTime);
            return sung;
        });
        playing = { clock, from, voices, still: reducedMotion(), now: null, held: false, frame: 0 };
        button.setAttribute('data-on', '');
        word.textContent = button.dataset.stop;
        fly();
    }

    button.addEventListener('click', () => (playing ? stop() : play()));
    for (const touch of ['pointerdown', 'wheel', 'keydown']) scroll.addEventListener(touch, () => { if (playing) playing.held = true; }, { passive: true });
    // The voices stop with the page out of sight (voices.js), and so does the picture of them.
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
    button.hidden = false;
    return { stop };
}
