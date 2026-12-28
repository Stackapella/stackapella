// The way into Fly the Song (docs/kite-game-plan.md, "The way in"): whether the game is open to this singer, and where the
// app offers it. The fly_song switch (auth.config `flySong`, read for the account; Admin, Switches): on, anyone plays, guests
// too, with one card on Home (components/fly-card.js) and a row on the song sheet; off, the game is staff only and nothing
// links to it, for staff as well. Which songs fly is one rule: `flies` here, read by the game's own list (flight-songs.js)
// and matched on the site's song pages by the server (App\Support\Templates\FlySong; its test reads this file).

import { local } from './storage.js';
import { account, loadAuthConfig } from './stores/account.js';
import { partsFor } from './templates.js';

const KEPT = 'stackapella.flySong'; // the last answer, for a singer who opens the app offline

export const MIN_NOTES = 12; // a part with fewer notes is no flight (Auld Lang Syne's bass)

/** Whether the switch is on for this singer: what auth.config says, or offline what it said last. */
export function flySongOn() {
    const kept = local.get(KEPT) === '1';
    if (!account.config) return kept;
    const on = account.config.flySong === true;
    if (on !== kept) local.set(KEPT, on ? '1' : '');
    return on;
}

const WAITS = 'stackapella.flyWaits'; // the same, for the song's waiting

/** Whether the song may wait for a new singer on a speaker (the fly_waits switch, auth.config `flyWaits`; flight-waits.js), or offline what it said last. */
export function flyWaitsOn() {
    const kept = local.get(WAITS) === '1';
    if (!account.config) return kept;
    const on = account.config.flyWaits === true;
    if (on !== kept) local.set(WAITS, on ? '1' : '');
    return on;
}

const KEY = 'stackapella.flyKey'; // and for its key's coming to them

/** Whether the song comes to a new singer on a speaker who has lost its key (the fly_key switch, auth.config `flyKey`; flight-key.js), or offline what it said last. */
export function flyKeyOn() {
    const kept = local.get(KEY) === '1';
    if (!account.config) return kept;
    const on = account.config.flyKey === true;
    if (on !== kept) local.set(KEY, on ? '1' : '');
    return on;
}

/**
 * Home's card (components/fly-card.js): there while the switch is on, and on a device's first visit until the server has said, so the
 * card is part of Home's first picture and never pushes the songs down as it arrives. Should the switch be off, it goes again.
 */
export const flyCardShown = () => flySongOn() || (!account.config && local.get(KEPT) === null);

/** The game may be opened: by staff always, by anyone while the switch is on, once it's known who's here. */
export const mayFly = () => !!account.me?.staff || ((account.loaded || !!account.me) && flySongOn());

const ASK_AGAIN = [1, 2, 4]; // seconds before each next try

/**
 * Whether the server has said if the game is open, asked again a few times when it's refused or can't be reached (a busy day, a
 * dropped connection): false once the tries are up. That's never "closed", which only the server's own answer says. A singer it was
 * open to last time doesn't wait for it. Each wait varies a little, so a crowd turned away together doesn't come back together.
 */
export async function knowIfOpen({ ask = loadAuthConfig, pause = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000)), waits = ASK_AGAIN } = {}) {
    for (let tried = 0; ; tried++) {
        try {
            await ask();
            return true;
        } catch (error) {
            console.info('Whether the game is open could not be asked', error?.message ?? error);
            // Sent and never answered (15 seconds of silence): the next would be the same, with someone watching, so Try again is theirs at once.
            if (error?.noAnswer || mayFly() || tried >= waits.length) return false;
            await pause(waits[tried] * (1 + Math.random() / 4)); // never as long as a Retry-After may say, with someone watching: Try again is theirs
        }
    }
}

/** A singer's part (never an instrument's) long enough to fly. */
export const flies = (part) => part.kind !== 'instrument' && (part.guide?.notes ?? []).filter((note) => Number.isFinite(note.pitch)).length >= MIN_NOTES;

/** The song sheet's way in: an open library song whose notes are here, with a part to fly. */
export const songFlies = (template) => !!template.reviewed && !template.summary && partsFor(template).some(flies);
