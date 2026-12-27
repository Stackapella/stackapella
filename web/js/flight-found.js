// Between the note that sets the key and the count that starts the song (Hillel, 2026-12-23, watching their child: "when he started singing the note to find his
// pitch, he began singing the song right away and then threw off his timing"). The note is a hum, which can't be the song's words; then it's said to be found, and the
// count waits until they've stopped, so nobody is singing into it. Pure: seconds in, what to say out.

const QUIET = 0.4; // with no note for this long they've stopped: more than a breath's gap inside a tune
const READ = 2; // a first flight's card is there this long, to be read. One who knows the game is never held for it
const STILL = 1.2; // still singing this long after it was found: what's said gives way to the waiting alone
const LIMIT = 8; // and the count comes all the same. A song's whole first line fits (Twinkle's is 5.3 s), sung by a child who took the note for its start; a fan's steady tone is let go
const WHOLE = 0.75; // a hum is one unbroken sound: this much of the time it was held must be voice. Claps in a ringing room, joined over their gaps, are about half
const NOTHING = 8; // seconds with nothing heard: a mic that can't hear them doesn't keep them from the song
const AT_LAST = 20; // nor does a voice that never holds still. Talking alone doesn't start the song before this
const LONG = 1.6; // voice for this long with no note held: they're singing a tune, or talking

/** How long the note being held has taken, breaks and all: `span` before this reading, `was` the seconds held then, `held` now. */
export const spanOf = (span, { was, held, dt }) => (held < was || held === 0 ? held : span + dt);
/** Whether it's a hum held long enough, and not claps or a noise that comes and goes. */
export const isHum = ({ held, note }, { needs, span }) => held >= needs && note !== null && held >= span * WHOLE;
/** Whether to start with no note: `gap`, the seconds since any was heard. */
export const startAnyway = ({ voicedFor, gap }, waited) => (voicedFor > 0 ? gap : waited) > NOTHING || waited > AT_LAST;

/** `read`: how long what's said then is there at the least, when it isn't a first flight's card. */
export const foundNote = ({ first = false, read = READ } = {}) => ({ first, read, quiet: 0, waited: 0, on: false });

/** `dt` seconds later, `voiced` when a note was heard in them: a noise with no pitch is as good as quiet. */
export function waitOn(state, { voiced, dt }) {
    state.waited += dt;
    state.quiet = voiced ? 0 : state.quiet + dt;
    state.on ||= state.waited >= STILL && state.quiet < QUIET; // and stays so: what's said never flickers back as the count comes
    return state;
}
export const mayCount = ({ first, read = READ, quiet, waited }) => waited >= LIMIT || (quiet >= QUIET && (!first || waited >= read));
/** They sing on: only what to do now is said. */
export const singsOn = ({ on }) => on;

/** What helps when no note has come: `long`, one note and not a tune; `close`, nothing clear heard; or null while it's going well. */
export function tip({ held, voicedFor = 0 }, { needs, waited, after }) {
    if (held >= needs * 0.6) return null;
    if (voicedFor >= LONG) return 'long';
    return waited > after ? 'close' : null;
}
