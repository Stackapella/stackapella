// Where a flight goes through the Light Tube (docs/fly-other-worlds-plan.md; Hillel, 2026-12-23: "i like the light tube and canyons, both could be worked into the game i think after launch"): by night the
// northern lights come down, close round the way, rise and fall with the tune, and open again onto the stars. They're gone, and the sky is plain, before the lights and the fireworks of the flight's own end:
// a song too short for both has none. Pure, unit-tested (tests/flight-tube.test.js); wonders/rare-sky-tube.js draws it.
//
//   const way = tubeOf(course)         null, or { from, to, hours }: the beats they begin to come down and to open, and how the day goes by so it's night by then (worlds.js, `hourAt`)
//   way.closed(beat), way.open(beat)   how far they've come down, and how far they've opened again, 0 to 1
//   way.steady(beat)                   how level the picture is held, 0 to 1: it never leans into a bend in here
//   heightsAlong(course)(beat)         how high the way is there, between one note and the next: the song's own, never the singer's, so a voice that's lost sees where it goes
//
// Which flights have it is their number's: it's one of the rare moments (wonders/moments.js), from the tenth book of chances (books/10.js).

import { heightsOf } from '../flight-frame.js';
import { farewellFor } from './wonders/farewell.js';

const COMES = 3; // seconds to come down and close
export const OPENS = 2.8; // and to open and be gone
const [LEAST, MOST] = [9, 24]; // seconds from the first of it till it opens
const PLAIN = [3, 12]; // seconds of plain stars between it and the end's own lights, in a short song and a long one
const EARLIEST = [12, 0.3]; // seconds, and share of the song: there's an evening first
const LIGHTS = 3.5; // beats before the last note, the end's own lights begin (northern.js, `lightsAt`)
const [START, SUNSET, DUSK, NIGHT] = [0.3, 0.62, 0.76, 0.86]; // hours (light.js)
export const AHEAD = 15; // beats of it seen, at most

/** Songs it's never in, for now: spirituals, laments, sacred songs, Jewish songs and carols. The quiet ones by their farewell (wonders/farewell.js), and by their genres. */
const NEVER = ['spiritual', 'gospel', 'hymn', 'sacred', 'carol', 'christmas', 'jewish', 'yiddish', 'blues', 'lament'];
const MOURNS = ['ye-banks-and-braes', 'the-water-is-wide', 'loch-lomond', 'will-ye-no-come-back-again']; // no genre says so
export const mayTube = (song) => farewellFor(song) === 'fireworks' && !MOURNS.includes(song?.id) && ![song?.genre ?? []].flat().some((name) => NEVER.includes(String(name).trim().toLowerCase()));

const smooth = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

export function tubeOf(course) {
    if (!mayTube(course.song)) return null;
    const spb = course.secondsPerBeat;
    const last = course.calls?.last ?? course.notes.at(-1).beat;
    const plain = Math.min(PLAIN[1], Math.max(PLAIN[0], course.beats * spb * 0.08));
    const end = last - LIGHTS - (plain + OPENS) / spb;
    const first = Math.max(EARLIEST[0] / spb, EARLIEST[1] * course.beats);
    if ((end - first) * spb < LEAST) return null;
    // From the breath before a line to the end of one, the later in the night the better; in a short song, as long as there is.
    const nearest = (all, least, most) => all.filter((beat) => beat >= least && beat <= most);
    const to = Math.max(end - 4 / spb, first + LEAST / spb, ...nearest(course.phrases.map(([, stop]) => stop), first + LEAST / spb, end));
    const from = Math.min(Math.max(first, to - LEAST / spb), ...nearest(course.phrases.map(([start]) => start - 0.5), Math.max(first, to - MOST / spb), to - LEAST / spb));
    const gone = to + OPENS / spb;
    return {
        from, to,
        hours: [[0, START], [from * 0.5, SUNSET], [from * 0.8, DUSK], [from, NIGHT], [course.beats, 1]].map(([beat, hour]) => [beat / course.beats, hour]),
        gone,
        closed: (beat) => smooth(((beat - from) * spb) / COMES),
        open: (beat) => smooth(((beat - to) * spb) / OPENS),
        steady: (beat) => smooth((beat - from + 4) / 4) * (1 - smooth((beat - gone) / 4)),
    };
}

/** `calm`: with reduced motion the way is nearly level, and only tells which way the tune goes. */
export function heightsAlong(course, calm = false) {
    const yOf = heightsOf(course);
    const notes = course.notes.map(({ beat, length, midi }) => ({ beat, end: beat + length, much: Math.min(2, length), y: yOf(midi) }));
    const mean = notes.reduce((sum, { much, y }) => sum + much * y, 0) / notes.reduce((sum, { much }) => sum + much, 0);
    return (beat) => {
        let [sum, all] = [mean * 1e-6, 1e-6];
        for (const { beat: from, end, much, y } of notes) {
            const off = Math.max(from - beat, beat - end, 0);
            const weight = much * Math.exp((-off * off) / 1.6);
            sum += weight * y;
            all += weight;
        }
        return calm ? mean + (sum / all - mean) * 0.35 : sum / all;
    };
}
