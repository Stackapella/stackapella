// The mock API: `?api=mock`, on this machine only (localhost, or a Herd *.test site). It answers
// api.js's calls from the contract itself, so screens are built and tested against the JSON the
// backend is checked against (docs/parallel-agents-plan.md, "The mock"):
// - contract/api.md says each operation's cases (status, code, example);
// - contract/examples/<operation>.<case>.json is the answer;
// - `?scenario=` picks another case: `rate_limited` for every call, or
//   `admin.flags.update:sudo_required` for one operation (several, comma-separated). The generic
//   codes in api.md's errors table work for any operation; `csrf_mismatch` refuses once, so the
//   retry can be seen.
// - It keeps a little state where screens need it: the admin's switches, limits and blocklist
//   change when they're changed; the review queue keeps its decisions.
// - `?as=` says who's signed in: `member` (the examples' account, the default), `singer` (a beta
//   singer), `admin` (staff, for the version badge) or `signedOut`. Signing in, out and accepting a beta invite change it.
// - `?production=1` is as production: every switch as it stands on the live site (tests/fixtures/production-switches.json),
//   where the examples have most of them off. A flow says f.as_production(); every picture of the app is taken so. What a
//   flow sets for the tab (stackapella.mockFeedback2 and the like) still wins.
//
// The choice is remembered for the tab (sessionStorage), so it survives moving around the app;
// `?api=real` turns it off.

import { OPERATIONS } from './api.js';
import { local, session } from './storage.js';

export { mockWanted } from './api-mode.js';

// ---- As production ------------------------------------------------------------------------------

// The switches whose key in the tab isn't `mock` and their name in auth.config.
const KEYS = { guidedCapture: 'mockGuided', ownChoirTogether: 'mockTogether', choirEmail: 'mockChoirEmailSwitch' };

let production = null; // { switches, kept } as production, or null: the examples' own
let productionFile = null;

// What the tab has set, then, as production, what the live switch says ('1' or '0').
const tabStorage = { ...session, get: (key) => session.get(key) ?? production?.kept[key] ?? null };

const keyOf = (name) => `stackapella.${KEYS[name] ?? `mock${name[0].toUpperCase()}${name.slice(1)}`}`;

/** Each on/off switch under the key a tab would set for it: { 'stackapella.mockFeedback2': '1' }. */
export function productionKeys(switches) {
    const kept = {};
    for (const [name, value] of Object.entries(switches)) {
        const on = typeof value === 'boolean' ? value : value?.on;
        if (typeof on === 'boolean') kept[keyOf(name)] = on ? '1' : '0';
    }
    return kept;
}

/** The live site's switches while the tab asks for them (`?production=1`), read before anything is answered. */
async function readProduction() {
    if (session.get('stackapella.mockProduction') !== '1') {
        production = null;
        return;
    }
    productionFile ??= fetch('/tests/fixtures/production-switches.json').then((r) => r.json());
    const { switches } = await productionFile;
    production = { switches, kept: productionKeys(switches) };
}

function scenarios() {
    return (tabStorage.get('stackapella.scenario') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
}

/** Tests only: set the scenario directly, and start the kept state afresh. */
export function useScenario(scenario) {
    tabStorage.set('stackapella.scenario', scenario);
    refused.clear();
    for (const key of Object.keys(state)) delete state[key];
}

let contract = null;

/** The contract's cases: per operation [{ status, code, schema, example }], and the generic codes' statuses. */
export async function loadContract() {
    contract ??= fetch('/contract/api.md').then((r) => r.text()).then(parseContract);
    return contract;
}

/** Reads api.md's tables. Shared with the contract test (tests/api.test.js). */
export function parseContract(markdown) {
    const operations = {};
    const generic = {};
    let current = null;
    let inErrors = false;
    for (const line of markdown.split('\n')) {
        const heading = line.match(/^#{3,4} `([\w.]+)`/);
        if (heading) {
            current = heading[1];
            operations[current] ??= []; // a later "(changed)" section adds to the operation, never empties it
            inErrors = false;
            continue;
        }
        if (/^#{2,4} /.test(line)) {
            current = null;
            inErrors = /^### Errors/.test(line);
            continue;
        }
        const cells = line.split('|').slice(1, -1).map((c) => c.trim());
        if (current && /^\d{3}$/.test(cells[0] ?? '')) {
            const unquote = (c) => c.replace(/`/g, '') || null;
            operations[current].push({ status: Number(cells[0]), code: unquote(cells[1]), schema: unquote(cells[2]), example: unquote(cells[3]) });
        } else if (inErrors && /^\d{3}$/.test(cells[0] ?? '')) {
            const code = cells[1].match(/^`(\w+)`$/);
            if (code) generic[code[1]] = Number(cells[0]);
        }
    }
    const table = markdown.match(/## Operations\n[\s\S]*?\n\n((?:\|.*\n)+)/);
    const routes = {};
    for (const row of table ? table[1].split('\n') : []) {
        const match = row.match(/^\| `([\w.]+)` \| `(\w+) ([^`]+)` \| ([^|]*)\|/);
        // Operations only the native apps call ("An app ...") aren't the web client's.
        if (match && !/^An app\b/.test(match[4].trim())) routes[match[1]] = [match[2], match[3]]; // i18n-ignore: the contract's words
    }
    return { operations, generic, routes };
}

// ---- Answering ----------------------------------------------------------------------------------

// Codes api.md says any operation of a family may answer, without repeating them per operation.
const SPREAD = { sudo_required: 403, not_admin: 403, second_factor_required: 403, not_beta_singer: 403, singer_revoked: 403 };

const refused = new Set(); // operations already refused once with csrf_mismatch
const state = {};
const ME = { id: 'Xk3pQ9', name: 'Hillel Coren' }; // i18n-ignore: the examples' admin

/** Answers like fetch() would, from the contract. `init.operation` names the call (api.js). */
export async function mockFetch(url, init = {}) {
    const { operations, generic } = await loadContract();
    await readProduction();
    const operation = init.operation ?? 'admin.me';
    (globalThis.mockCalls ??= []).push(operation); // for the flows: which operations a screen called
    if (operation === 'upload') {
        globalThis.mockUpload = init.body; // for the flows: the sound a share sent
        // A presigned PUT: the mock has no storage, so it takes the file (or refuses it, by scenario).
        await new Promise((resolve) => setTimeout(resolve, 120));
        return new Response(null, { status: scenarios().includes('upload:upload_failed') ? 403 : 200 });
    }
    const cases = operations[operation] ?? [];
    await new Promise((resolve) => setTimeout(resolve, 120)); // like a network, so loading states show
    // Some answers later than others, for the flows that watch Home load (stackapella.mockSlow, this tab: { operation: ms }).
    const slow = (() => {
        try {
            return JSON.parse(tabStorage.get('stackapella.mockSlow') || '{}')[operation] ?? 0;
        } catch {
            return 0;
        }
    })();
    if (slow > 0) await new Promise((resolve) => setTimeout(resolve, slow));
    const wanted = scenarios().map((s) => s.split(':')).find(([op, code]) => (code ? op === operation : true));
    const code = wanted ? wanted[wanted.length - 1] : null;
    if (code) {
        if (code === 'csrf_mismatch' && refused.has(operation)) {
            // Refused once already: the retry goes through.
        } else {
            if (code === 'csrf_mismatch') refused.add(operation);
            const known = cases.find((c) => c.code === code);
            if (known?.example) return respond(known.status, await example(known.example));
            const status = known?.status ?? generic[code] ?? SPREAD[code] ?? 400;
            return respond(status, { message: code, code, ...(status === 429 ? { retryAfter: 1200 } : {}) });
        }
    }
    const address = new URL(url, location.origin);
    const params = matchPath(OPERATIONS[operation]?.[1], address.pathname);
    const query = Object.fromEntries(address.searchParams);
    const body = init.body && !(init.body instanceof FormData) ? JSON.parse(init.body) : null;
    (globalThis.mockBodies ??= []).push({ operation, body }); // for the flows: what a screen sent
    const handled = await stateful(operation, params, body, cases, query);
    if (handled) return handled;
    const success = cases.find((c) => c.status < 300);
    if (!success) return respond(404, { message: 'not_found', code: 'not_found' });
    return respond(success.status, success.example ? listed(await example(success.example), query) : null);
}

/**
 * A list example, as the server would answer the query: filtered by `type` or an `action` prefix,
 * and with no further page once a cursor has been followed (the examples have one page).
 */
function listed(json, query) {
    if (!Array.isArray(json?.data) || !json.meta) return json;
    let data = json.data;
    if (query.type) data = data.filter((item) => item.type === query.type);
    if (query.action) data = data.filter((item) => item.action?.startsWith(query.action));
    return { ...json, data: query.cursor ? [] : data, meta: { ...json.meta, nextCursor: query.cursor ? null : json.meta.nextCursor } };
}

// Choir plans in the mock (contract/api.md, "Choir plans"): the example group, `extra` singers more, and where its plan
// stands kept for the tab (stackapella.mockPlan): `state` is trial (no rehearsal set yet: its 30 days), rehearsal (the day after it: offer trial_rehearsal),
// ending (the last 3 days: offer trial_end), paused, usedWith (paused, the trial used with another group), active,
// invoiced, past_due or canceled; `plan` the paid one; `pending` polls answer as before Stripe's webhook.
const SEAT_SINGERS = ['Ari Moss', 'Bea Lund', 'Cal Reyes', 'Dee Hart', 'Eli Park', 'Fay Quinn', 'Gus Vale', 'Hana Ito', 'Ivo Brandt', 'Jo Marsh', 'Kai Doyle', 'Lea Frost', 'Max Ortiz', 'Nia Cole']; // i18n-ignore: made-up singers' names
const PLAN_KEY = 'stackapella.mockPlan';
const PLAN_PAID = ['active', 'invoiced', 'past_due', 'canceled'];
const planKept = () => ({ state: 'trial', plan: null, extra: 0, pending: 0, ...JSON.parse(tabStorage.get(PLAN_KEY) || '{}') });
const keepPlan = (state) => tabStorage.set(PLAN_KEY, JSON.stringify(state));
// Each trial state's days to its end, the rehearsal's day (or none yet), and the sheet it offers.
const PLAN_TRIALS = { trial: [30, null, null], rehearsal: [13, -1, 'trial_rehearsal'], ending: [2, -12, 'trial_end'], paused: [-1, -15, null] };
const daysOn = (days) => new Date(Date.now() + days * 86400000).toISOString().replace(/\.\d+Z$/, 'Z');

/** The plan as groups.show says it, for the director (everything) or a member ({ status } alone). */
function planOf(state, used, director = true) {
    const paid = PLAN_PAID.includes(state.state);
    const status = { invoiced: 'active', usedWith: 'paused', rehearsal: 'trial', ending: 'trial' }[state.state] ?? state.state;
    if (!director) return { status };
    const trial = PLAN_TRIALS[state.state];
    const limit = paid ? (state.plan === 'choir_60' ? 60 : 25) : 60;
    return { status, plan: paid ? state.plan ?? 'choir_25' : null, limit, used, trialEndsAt: trial ? daysOn(trial[0]) : null, rehearsalAt: trial && trial[1] !== null ? daysOn(trial[1]).slice(0, 10) : null, trialUsedWith: state.state === 'usedWith' ? 'Thursday Singers' : null, endsAt: state.state === 'canceled' ? daysOn(300) : null, invoiced: state.state === 'invoiced', offer: trial?.[2] ?? null, yearStartsAt: yearStart(state), ...renewalOf(state) }; // i18n-ignore: an example group's name
}

/**
 * When the paid year starts (contract/api.md, "Choosing a plan in the trial"): in the trial, the trial's end, or null
 * under 49 hours from it (the year then starts the day it's chosen); a plan chosen in the trial keeps that date.
 */
function yearStart(state) {
    if (PLAN_PAID.includes(state.state)) return state.yearStartsIn ? daysOn(state.yearStartsIn) : null;
    const days = state.state === 'paused' ? null : PLAN_TRIALS[state.state]?.[0];
    return days && days * 24 >= 49 ? daysOn(days) : null;
}

async function planGroup(state) {
    const json = await example('groups.show.200.json');
    const group = json.data;
    const kim = group.members.find((m) => m.role !== 'director');
    const extra = SEAT_SINGERS.slice(0, state.extra).map((name, i) => ({ ...kim, id: `mSeat${i}`, name, joinedAt: `2026-11-0${(i % 9) + 1}T12:00:00Z`, assignments: [] }));
    const members = [...group.members, ...extra];
    // The plain trial has no rehearsal set yet (its 30 days); the others keep the example's.
    json.data = { ...group, members, memberCount: members.length, ...(state.state === 'trial' ? { rehearsal: null } : {}), plan: planOf(state, members.filter((m) => m.role !== 'director').length) };
    return json;
}

/**
 * A paid plan's renewal and an invoice's due date (contract/api.md, "Renewal and the invoice's date"): a card plan renews a
 * year on unless canceled or chosen in the trial (its year not started); an invoice is due 30 days after it goes.
 */
function renewalOf(state) {
    const renews = state.state === 'active' && !state.yearStartsIn;
    const price = state.plan === 'choir_60' ? '$249' : '$149'; // i18n-ignore: the server writes the price
    return {
        renewal: renews ? { at: daysOn(365), price, taxIncluded: false } : null,
        invoiceDueAt: state.state === 'invoiced' ? daysOn((state.yearStartsIn ?? 0) + 30) : null,
    };
}

/** The days until a plan chosen now starts its paid year, kept with it: null when it starts today. */
const startsIn = (state) => (yearStart(state) ? PLAN_TRIALS[state.state][0] : null);

async function mockPlan(operation, params, body) {
    const state = planKept();
    const used = async () => (await planGroup(state)).data.plan.used;
    if (operation === 'groups.show') {
        if (state.pending > 0) {
            keepPlan({ ...state, pending: state.pending - 1 });
            return respond(200, await planGroup({ ...state, state: 'trial' }));
        }
        return respond(200, await planGroup(state));
    }
    const refuse = (status, code) => respond(status, { message: code, code });
    const choosing = operation === 'groups.plan.checkout' || operation === 'groups.plan.invoice';
    if (choosing && PLAN_PAID.includes(state.state)) return refuse(409, 'plan_active');
    if (choosing && body?.plan === 'choir_25' && (await used()) > 25) return refuse(409, 'too_many_singers');
    if (operation === 'groups.plan.checkout') {
        keepPlan({ ...state, state: 'active', plan: body.plan, pending: 1, yearStartsIn: startsIn(state) });
        return respond(201, { data: { url: `/groups/${params.id}?plan=bought` } });
    }
    if (operation === 'groups.plan.invoice') {
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(body?.billingEmail ?? '')) return respond(422, { message: 'Unprocessable Content.', code: 'validation_failed', errors: { billingEmail: ['Enter the email the invoice goes to.'] } }); // i18n-ignore: the server's words
        // The billing organisation's address (groups.plan.invoice): a country, and a postal code in the US and Canada.
        const address = body?.billingAddress ?? {};
        if (!/^[A-Z]{2}$/.test(address.country ?? '')) return respond(422, { message: 'Unprocessable Content.', code: 'validation_failed', errors: { 'billingAddress.country': ['Choose the country of the address the invoice goes to.'] } }); // i18n-ignore: the server's own message
        if (['US', 'CA'].includes(address.country) && !(address.postalCode ?? '').trim()) return respond(422, { message: 'Unprocessable Content.', code: 'validation_failed', errors: { 'billingAddress.postalCode': ['Enter the postal code: an invoice to the US or Canada needs one.'] } }); // i18n-ignore: the server's own message
        const next = { ...state, state: 'invoiced', plan: body.plan, yearStartsIn: startsIn(state) };
        keepPlan(next);
        return respond(200, await planGroup(next));
    }
    if (operation === 'groups.plan.update') {
        if (state.state !== 'active') return refuse(409, 'no_plan');
        const next = { ...state, plan: body.plan };
        keepPlan(next);
        return respond(200, await planGroup(next));
    }
    return null;
}

// The sign-up's `intended`, kept for the device as the server keeps it with the verification link's token.
const MOCK_INTENDED = 'stackapella.mockVerifyIntended';

/** The server's IntendedUrl::app, for the mock: a path in the app, else Home (never another site or a server address). */
function mockIntended(value) {
    if (typeof value !== 'string' || value === '' || value.length > 2000 || !value.startsWith('/') || value.startsWith('//') || value.includes('\\') || /[\x00-\x1f\x7f]/.test(value)) return '/';
    return /^\/(api|auth|dev)(\/|$|\?)/.test(value) ? '/' : value;
}

function respond(status, json) {
    return new Response(status === 204 || json === null ? null : JSON.stringify(json), {
        status,
        headers: { 'Content-Type': 'application/json', ...(status === 429 ? { 'Retry-After': '1200' } : {}) },
    });
}

async function example(name) {
    const response = await fetch(`/contract/examples/${name}`);
    if (!response.ok) throw new Error(`The contract has no example ${name}`);
    const json = await response.json();
    // The mock's account has given its birth date (an email sign-up asks it), so "When were you
    // born?" stays shut unless a flow takes it away.
    if (json?.data?.birthGiven === false) json.data.birthGiven = true;
    return json;
}

function matchPath(pattern, path) {
    if (!pattern) return {};
    const names = [];
    const regex = new RegExp(`^${pattern.replace(/\{(\w+)\}/g, (_, name) => (names.push(name), '([^/]+)'))}$`);
    const match = path.match(regex);
    return match ? Object.fromEntries(names.map((name, i) => [name, decodeURIComponent(match[i + 1])])) : {};
}

/** The few operations that change something keep it, so the admin's lists stay true. */
/** This tab's practice tracks owned (tracks_plus): { freeSong, songs }, nothing taken until a flow sets it. */
function mockTracks() {
    try {
        return JSON.parse(tabStorage.get('stackapella.mockTracks') ?? 'null') ?? { freeSong: null, songs: [] };
    } catch {
        return { freeSong: null, songs: [] };
    }
}

/** This tab's free flight video: { take, limit }, unused until a flow sets it (stackapella.mockFlightVideo) or one is claimed. */
function mockFlightVideo() {
    try {
        return JSON.parse(tabStorage.get('stackapella.mockFlightVideo') ?? 'null') ?? { take: null, limit: 1 };
    } catch {
        return { take: null, limit: 1 };
    }
}

/** This tab's mix downloads counted (docs/plus-sales-plan.md 7.4): { used, limit, projects }, none used until a flow sets it. */
function mockMixes() {
    try {
        return JSON.parse(tabStorage.get('stackapella.mockMixes') ?? 'null') ?? { used: 0, limit: 3, projects: [] };
    } catch {
        return { used: 0, limit: 3, projects: [] };
    }
}

async function stateful(operation, params, body, cases, query = {}) {
    // A song's mix downloaded (mixes.claim): the same song again is free, a new one takes a free place, none left is
    // 403 plus_required (mix_limit) with the count; Plus is never counted.
    if (operation === 'mixes.claim' && !scenarios().some((c) => c.startsWith('mixes.claim'))) {
        const mixes = mockMixes();
        if ((tabStorage.get('stackapella.mockAs') || 'member') === 'plus') return respond(200, { data: { ...mixes, limit: null } });
        if (mixes.projects.includes(body?.projectId)) return respond(200, { data: mixes });
        if (mixes.used >= mixes.limit) return respond(403, { message: 'plus_required', code: 'plus_required', reason: 'mix_limit', mixes }); // i18n-ignore: the server's own message
        const now = { ...mixes, used: mixes.used + 1, projects: [...mixes.projects, body?.projectId] };
        tabStorage.set('stackapella.mockMixes', JSON.stringify(now));
        return respond(200, { data: now });
    }
    // The free flight video (flightVideos.claim): the first take told of is kept, another gets it back; Plus uses none.
    if (operation === 'flightVideos.claim' && !scenarios().some((c) => c.startsWith('flightVideos.claim'))) {
        const video = mockFlightVideo();
        if ((tabStorage.get('stackapella.mockAs') || 'member') === 'plus') return respond(200, { data: { ...video, limit: null } });
        const now = { ...video, take: video.take ?? String(body?.takeId).toLowerCase() };
        tabStorage.set('stackapella.mockFlightVideo', JSON.stringify(now));
        return respond(200, { data: now });
    }
    // The free song, taken once (tracks.claim): the same song again is fine, another is free_song_used with what's owned.
    if (operation === 'tracks.claim' && !scenarios().some((c) => c.startsWith('tracks.claim'))) {
        const tracks = mockTracks();
        if (tracks.freeSong && tracks.freeSong !== body?.templateId) return respond(409, { message: 'Conflict.', code: 'free_song_used', tracks }); // i18n-ignore: the server's own message
        const now = { ...tracks, freeSong: body?.templateId ?? null };
        tabStorage.set('stackapella.mockTracks', JSON.stringify(now));
        return respond(200, { data: now });
    }
    // The server refusing a paused choir's own song (stackapella.mockSeatRefused, its template id), for a flow.
    if (operation === 'templates.show' && params?.id && tabStorage.get('stackapella.mockSeatRefused') === params.id) return respond(403, { message: 'Forbidden.', code: 'plus_required', reason: 'plan_paused' }); // i18n-ignore: the server's words
    const caseFor = async (code) => {
        const known = cases.find((c) => c.code === code);
        return respond(known?.status ?? 422, known?.example ? await example(known.example) : { message: code, code });
    };
    const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    // Today's challenge is today's (the example's date is fixed, 2026-10-30): the app counts a challenge sung only on the day
    // it was started (daily-pick.js dailyFor), so a past date would never count (daily_challenge, 2026-11-28).
    if (operation === 'boards.scores.remove') return respond(204, null); // Take it off
    if (operation === 'boards.daily.show' && !scenarios().some((s) => s.startsWith('boards.daily.show'))) {
        const { data } = await example('boards.daily.show.200.json');
        const today = new Date().toISOString().slice(0, 10);
        const tomorrow = new Date(Date.parse(today) + 86400000).toISOString().slice(0, 10);
        return respond(200, { data: { ...data, date: today, endsAt: `${tomorrow}T00:00:00Z`, days: [...(data.days ?? []).slice(0, -1), today] } });
    }
    // A library song's page: the song itself (its own template file), so what it plays matches the catalogue's
    // version and real voices; any other id, the example (Silent Night).
    // Library songs whole, as their own files are, for a flow (stackapella.mockLibrary, this tab: { id: template }); `hidden`, as in its file, never listed.
    const library = JSON.parse(tabStorage.get('stackapella.mockLibrary') || '{}');
    // A song's voices for Fly the Song: none, unless a flow gives this tab some (stackapella.mockFlightVoices: { id: [voice] }).
    if (operation === 'templates.flightVoices' && !scenarios().some((s) => s.startsWith('templates.flightVoices'))) {
        return respond(200, { data: JSON.parse(tabStorage.get('stackapella.mockFlightVoices') || '{}')[params?.id] ?? [] });
    }
    if (operation === 'templates.show' && Object.hasOwn(library, params?.id ?? '')) {
        const { data } = await example('templates.show.200.json');
        return respond(200, { data: { ...data, template: library[params.id] } });
    }
    if (operation === 'templates.show' && /^[a-z0-9-]+$/.test(params?.id ?? '')) {
        // Only a song on disk (web/templates/index.json lists the free ones): asking for any other would be a 404.
        const onDisk = (await fetch('/templates/index.json').then((r) => (r.ok ? r.json() : null)).catch(() => null))?.templates ?? [];
        const file = onDisk.includes(params.id) ? await fetch(`/templates/${params.id}.json`).catch(() => null) : null;
        // Only a real JSON answer: the local server gives a missing file the app's page, with a 200 (a library song
        // that isn't among the free ones on disk, like silent-night, then stays the example as before).
        const template = file?.ok && (file.headers.get('content-type') ?? '').includes('json') ? await file.json().catch(() => null) : null;
        if (template) {
            const { data } = await example('templates.show.200.json');
            return respond(200, { data: { ...data, template } });
        }
        // A choir clip's tune not on disk here (the hidden voice-capture song, Joy to the World): the example's notes under
        // the id asked for, so the take's project is that tune's.
        if (['voice-capture', 'joy-to-the-world'].includes(params.id)) {
            const { data } = await example('templates.show.200.json');
            // Its own name, not the example's: the id's words, capitalised as titles are (short words lower).
            const small = new Set(['to', 'the', 'a', 'of', 'and']);
            const title = params.id === 'joy-to-the-world' ? params.id.split('-').map((w, i) => (i && small.has(w) ? w : w[0].toUpperCase() + w.slice(1))).join(' ') : data.template.title;
            return respond(200, { data: { ...data, template: { ...data.template, id: params.id, title } } });
        }
        // An open library song as the server sends it (stackapella.mockOpenSong, this tab): reviewed, to a guest as well
        // (`grant: "open"`: a guest sings its first line, the app's cut, before the account's invitation).
        if (tabStorage.get('stackapella.mockOpenSong') === params.id) {
            const { data } = await example('templates.show.200.json');
            const as = tabStorage.get('stackapella.mockAs') || 'member';
            return respond(200, { data: { ...data, grant: as === 'signedOut' ? 'open' : 'account', template: { ...data.template, id: params.id, reviewed: true } } });
        }
        // With AI voices or Hear yourself as a choir on for the tab: the example song (Silent Night) at the catalogue's
        // version, as the server answers it, so its AI guides and the example choir's parts apply (each plays only on its
        // own version). Either switch alone (Track B may launch first).
        if ((tabStorage.get('stackapella.mockAiVoices') === '1' || tabStorage.get('stackapella.mockOwnChoir') === '1') && !query?.version && (tabStorage.get('stackapella.mockAs') || 'member') !== 'signedOut' && !scenarios().some((s) => s.startsWith('templates.show:'))) {
            const { data } = await example('templates.show.200.json');
            const listed = (await example('templates.catalogue.200.json')).data.find((song) => song.id === data.template.id);
            // mockSongLanguage (this tab): the song's words in another language, as a non-English song's template says.
            const language = tabStorage.get('stackapella.mockSongLanguage');
            if (params.id === data.template.id && listed) return respond(200, { data: { ...data, template: { ...data.template, version: listed.version, ...(language ? { language } : {}) } } });
        }
        // Any other library song to a guest: its first phrase (`grant: "phrase"`, as the server cuts it: templates.firstPhrase),
        // no recorded voices; a scenario (templates.show:account_required) still answers as it says.
        if ((tabStorage.get('stackapella.mockAs') || 'member') === 'signedOut' && !scenarios().some((s) => s.startsWith('templates.show:'))) {
            const { data } = await example('templates.show.200.json');
            const { firstPhrase } = await import('./first-phrase.js');
            return respond(200, { data: { ...data, grant: 'phrase', voices: [], boards: false, freeUntil: null, template: firstPhrase({ ...data.template, id: params.id }) } });
        }
    }
    // Only the example song's notes are here: any other song asked for is missing, as one the server withholds is.
    if (operation === 'templates.openings') {
        const { data } = await example('templates.show.200.json');
        const { openingFrom } = await import('./opening.js');
        return respond(200, { data: String(query?.songs ?? '').split(',').includes(data.template.id) ? [openingFrom(data.template)] : [] });
    }
    if (operation === 'templates.catalogue') {
        // The examples' real voices live on a CDN the mock can't reach: they play a local fixture
        // (3 seconds of chirps, made as the server makes a guide) instead.
        const { data } = await example('templates.catalogue.200.json');
        for (const song of Object.values(library).filter((one) => !one.hidden)) { // a hidden one opens by its address alone
            data.push({ ...data[0], ...Object.fromEntries(['id', 'version', 'title', 'description', 'difficulty', 'genre', 'key', 'tempo', 'timeSignature', 'reviewed', 'voicings'].map((name) => [name, song[name]])), access: 'account', titles: {}, songVersions: [], season: null, group: null,
                parts: song.parts.map((part) => ({ key: part.key, name: part.name, range: part.range, guide: null, versions: [], shape: [], hasRealGuide: false })) });
        }
        for (const song of data) {
            for (const part of song.parts) {
                const local = (voice) => Object.assign(voice, { url: `${location.origin}/tests/fixtures/guide-48000.m4a?part=${song.id}-${part.key}-${voice.id}`, sampleRate: 48000, frames: 144000, offsetFrames: 0 });
                if (part.guide) local(part.guide);
                (part.versions ?? []).forEach(local);
            }
        }
        return respond(200, { data });
    }
    // Ideas (its server flag, as auth.config says it): open in the mock, closed with ideas.list:not_found.
    if (operation === 'auth.config') {
        const { data } = await example('auth.config.200.json');
        if (production) {
            const { choirGallery, partLimit, ...switches } = production.switches; // partLimit: its own line below
            Object.assign(data, switches, { choirGallery: { ...data.choirGallery, ...choirGallery } });
            // Switched off by the tab: its lines below only ever switch one on.
            for (const name of Object.keys(switches)) if (typeof data[name] === 'boolean' && session.get(keyOf(name)) === '0') data[name] = false;
            if (session.get(keyOf('choirGallery')) === '0') data.choirGallery.on = false;
        }
        // Only the experiments a flow asks for (stackapella.mockExperiments, this tab): the example's running
        // one would draw an arm at random on every mock page, so no flow could know which lesson it gets.
        const experiments = JSON.parse(tabStorage.get('stackapella.mockExperiments') || '[]');
        // Lend your voice switched on for a flow (stackapella.mockLendVoice, this tab).
        const lendVoice = tabStorage.get('stackapella.mockLendVoice') === '1' || !!data.lendVoice;
        // The choir email's switch (choir_email): on here unless a flow turns it off (stackapella.mockChoirEmailSwitch '0').
        const choirEmail = tabStorage.get('stackapella.mockChoirEmailSwitch') !== '0';
        // The singing test's switches (stackapella.mockSingingTest / mockSingingTestBoards, this tab: '1' on).
        const singingTest = tabStorage.get('stackapella.mockSingingTest') === '1';
        // auth.config refused, for a flow (stackapella.mockConfigDown, this tab: the status, 429 or 500): a busy server.
        const down = Number(tabStorage.get('stackapella.mockConfigDown'));
        if (down) return respond(down, { message: 'busy', code: down === 429 ? 'rate_limited' : 'server_error' });
        const singingTestBoards = tabStorage.get('stackapella.mockSingingTestBoards') === '1';
        // A self-hosted install, for this tab (`stackapella.mockSelfHosted`): the licence's credit shows.
        const selfHosted = tabStorage.get('stackapella.mockSelfHosted') === '1' || !!data.selfHosted;
        // Songs withheld where the visitor is, for a flow (stackapella.mockWithheld, this tab): js/withheld.js swaps them.
        const withheldSongs = JSON.parse(tabStorage.get('stackapella.mockWithheld') || 'null') ?? data.withheldSongs ?? [];
        // AI guide voices switched on for a flow (stackapella.mockAiVoices, this tab): the catalogue's AI guides then play.
        const aiVoices = tabStorage.get('stackapella.mockAiVoices') === '1' || !!data.aiVoices;
        // Hear yourself as a choir, on for the tab (stackapella.mockOwnChoir): its own state below.
        const ownChoir = tabStorage.get('stackapella.mockOwnChoir') === '1' || !!data.ownChoir;
        const ownChoirSongs = tabStorage.get('stackapella.mockOwnChoirSongs') === '1' || !!data.ownChoirSongs; // their own songs too
        // Shield mode's site key, for a flow (stackapella.mockTurnstile, this tab): the flow stands in for Cloudflare's script.
        const turnstileSiteKey = tabStorage.get('stackapella.mockTurnstile') === '1' ? '1x00000000000000000000AA' : data.turnstileSiteKey ?? null;
        // A choir with friends, for a flow (stackapella.mockTogether, this tab).
        const ownChoirTogether = tabStorage.get('stackapella.mockTogether') === '1' || !!data.ownChoirTogether;
        // AI optional's release switch (docs/ai-optional-plan.md): off unless a flow turns it on for the tab.
        const aiOptional = tabStorage.get('stackapella.mockAiOptional') === '1' || !!data.aiOptional;
        // The choir gallery's switch (choir_gallery), on for a flow (stackapella.mockChoirGallery, this tab).
        // Practise the set's switch (practice_set; staff have it on), on for a flow (stackapella.mockPracticeSet, this tab).
        const staff = ['admin', 'editor'].includes(tabStorage.get('stackapella.mockAs'));
        const practiceSet = tabStorage.get('stackapella.mockPracticeSet') === '1' || !!data.practiceSet || (!!production && staff);
        // Fly the Song open to everyone (fly_song), on for a flow (stackapella.mockFlySong, this tab).
        const flySong = tabStorage.get('stackapella.mockFlySong') === '1' || !!data.flySong;
        // Its song waiting for a new singer on a speaker (fly_waits), on for a flow (stackapella.mockFlyWaits, this tab).
        const flyWaits = tabStorage.get('stackapella.mockFlyWaits') === '1' || !!data.flyWaits;
        // And coming to one who has lost its key (fly_key), on for a flow (stackapella.mockFlyKey, this tab).
        const flyKey = tabStorage.get('stackapella.mockFlyKey') === '1' || !!data.flyKey;
        // Shared flights (flight_shares), on for a flow (stackapella.mockFlightShares, this tab).
        const flightShares = tabStorage.get('stackapella.mockFlightShares') === '1' || !!data.flightShares;
        // The next part of your song (next_part), on for a flow (stackapella.mockNextPart, this tab).
        const nextPart = tabStorage.get('stackapella.mockNextPart') === '1' || !!data.nextPart;
        // Choir seats' switch (choir_seats), on for a flow (stackapella.mockChoirSeats, this tab); the seats themselves below.
        const choirSeats = tabStorage.get('stackapella.mockChoirSeats') === '1' || !!data.choirSeats;
        const choirGallery = { ...data.choirGallery, on: tabStorage.get('stackapella.mockChoirGallery') === '1' || !!data.choirGallery?.on };
        // Song pieces in lessons (song_pieces), on for a flow (stackapella.mockSongPieces, this tab).
        const songPieces = tabStorage.get('stackapella.mockSongPieces') === '1' || !!data.songPieces;
        // The new Contact us and its ways in (feedback2), on for a flow (stackapella.mockFeedback2, this tab).
        const feedback2 = tabStorage.get('stackapella.mockFeedback2') === '1' || !!data.feedback2;
        // Learning tracks sold (tracks_plus), on for a flow (stackapella.mockTracksPlus), with what this account owns
        // (mockTracks(): stackapella.mockTracks, or nothing taken yet); null for a guest or while it's off.
        const tracksPlus = tabStorage.get('stackapella.mockTracksPlus') === '1' || !!data.tracksPlus;
        const tracks = tracksPlus && (tabStorage.get('stackapella.mockAs') || 'member') !== 'signedOut' ? mockTracks() : null;
        // The song offer after a song piece (song_offer), on for a flow (stackapella.mockSongOffer, this tab).
        const songOffer = tabStorage.get('stackapella.mockSongOffer') === '1' || !!data.songOffer;
        // Mix downloads counted (3 free songs, then Plus): this tab's (mockMixes()), null for a guest.
        const mockAs = tabStorage.get('stackapella.mockAs') || 'member';
        const mixes = mockAs === 'signedOut' ? null : mockAs === 'plus' ? { ...mockMixes(), limit: null } : mockMixes();
        // The free flight video: this tab's (mockFlightVideo()), null for a guest.
        const flightVideo = mockAs === 'signedOut' ? null : mockAs === 'plus' ? { ...mockFlightVideo(), limit: null } : mockFlightVideo();
        // Parts on your own songs (part_limit), on as in production: the free plan's 2 (a guest's too), none with Plus; off
        // for a flow (stackapella.mockPartLimit '0', this tab).
        const partLimit = tabStorage.get('stackapella.mockPartLimit') === '0' ? null : { ...data.partLimit, limit: mockAs === 'plus' ? null : data.partLimit?.limit ?? 2 };
        // The features in early access (stackapella.mockEarlyAccess, this tab: their switches' names); none, as in production.
        const earlyAccess = JSON.parse(tabStorage.get('stackapella.mockEarlyAccess') || 'null') ?? data.earlyAccess ?? [];
        // Hold the notes (guided_capture), on for a flow (stackapella.mockGuided, this tab).
        const guidedCapture = tabStorage.get('stackapella.mockGuided') === '1' || !!data.guidedCapture;
        // Send it to someone (gifts), on for a flow (stackapella.mockGifts, this tab), with the songs the server would offer.
        const gifts = tabStorage.get('stackapella.mockGifts') === '1' || !!data.gifts;
        const giftSongs = gifts ? (data.giftSongs?.length ? data.giftSongs : [{ id: 'happy-birthday', kind: 'birthday' }, { id: 'silent-night', kind: 'carol' }, { id: 'maoz-tzur', kind: 'hanukkah' }]) : [];
        // Play along's switch (play_along), on for a flow (stackapella.mockPlayAlong '1', this tab).
        const playAlong = tabStorage.get('stackapella.mockPlayAlong') === '1' || !!data.playAlong;
        return respond(200, { data: { ...data, playAlong, choirGallery, songPieces, songOffer, feedback2, gifts, giftSongs, tracksPlus, tracks, mixes, flightVideo, partLimit, earlyAccess, ideas: (production ? data.ideas : true) && !scenarios().includes('ideas.list:not_found'), practiceSet, nextPart, flySong, flyWaits, flyKey, flightShares, choirSeats, experiments, aiOptional, lendVoice, choirEmail, singingTest, singingTestBoards, selfHosted, withheldSongs, aiVoices, ownChoir, ownChoirSongs, turnstileSiteKey, ownChoirTogether, guidedCapture } });
    }
    // A share's body as sent (Update that link's `replaces` among it), for the flows; the example answers as before.
    if (operation === 'harmonies.create') globalThis.mockShareBody = body;
    // Who's signed in, and what that allows.
    const as = tabStorage.get('stackapella.mockAs') || 'member';
    const accountAs = async (who) => {
        tabStorage.set('stackapella.mockAs', who);
        const { data } = await example('account.show.200.json');
        // The look this tab saved (account.update's appearance, merged as the server merges it).
        // Nothing saved and none in the example: null, as the server says before anyone chooses.
        const saved = JSON.parse(tabStorage.get('stackapella.mockAppearance') || 'null');
        const appearance = saved || data.appearance ? { ...(data.appearance ?? {}), ...(saved ?? {}) } : null;
        // Hide profile, as this tab last set it.
        // Email me when my choir is ready, as this tab last set it (on by default, as the server's).
        const choirEmail = tabStorage.get('stackapella.mockChoirEmail');
        if (choirEmail !== null) data.choirEmail = choirEmail === '1';
        // Which emails come, as this tab last set them (account.update's emails), over the example's all on.
        data.emails = { ...(data.emails ?? {}), ...JSON.parse(tabStorage.get('stackapella.mockEmails') || '{}') };
        // News by email (stackapella.mockNewsEmails, this tab): 'ask' never answered, 'none' not offered (the switch off, or under
        // 18), '1' and '0' as this tab answered; else the example's, answered with a no.
        const news = tabStorage.get('stackapella.mockNewsEmails');
        data.newsEmails = news === 'none' ? null : news === null ? data.newsEmails : { on: news === '1', asked: news !== 'ask' };
        const hidden = tabStorage.get('stackapella.mockHideProfile');
        if (hidden !== null) data.hideProfile = hidden === '1';
        // The Plus badge (on by default) and trying new features early (Plus only), as this tab last set them.
        data.showPlusBadge = tabStorage.get('stackapella.mockPlusBadge') !== '0';
        data.earlyAccess = who === 'plus' && tabStorage.get('stackapella.mockEarlyOn') === '1';
        // Initials on the boards, as this tab last set them; `young` is under 18 (initials only).
        const naming = JSON.parse(tabStorage.get('stackapella.mockInitials') || '{}');
        Object.assign(data, naming);
        if (who === 'young') Object.assign(data, { isAdult: false, boardsName: 'initials', ageBand: 'u18' });
        // AI features, as this tab last chose them (account.update `aiFeatures`); not asked: null.
        const ai = tabStorage.get('stackapella.mockAiFeatures');
        data.aiFeatures = ai === null ? (data.aiFeatures ?? null) : ai === '1';
        // Where that choice came from (stackapella.mockAiSource: card, settings, ai-singing, or existing for an older account).
        data.aiFeaturesSource = tabStorage.get('stackapella.mockAiSource') ?? (data.aiFeatures === null ? null : 'settings');
        // As production, the two switches the account says too (AccountResource): on for everyone, or for staff before.
        if (production) for (const name of ['plusCourses', 'songRequests']) data[name] = production.switches[name] || who === 'admin' || who === 'editor';
        // Fields a flow sets for this tab (`stackapella.mockAccount`, JSON: createdAt, isAdult and the like).
        Object.assign(data, JSON.parse(tabStorage.get('stackapella.mockAccount') || '{}'));
        // `plus` and `singerPlus` are on Plus; `singer` and `singerPlus` are beta singers; `editor` is
        // staff without the admin gate (`admin` is true only for `admin`, as the server says it).
        return { data: { ...data, appearance, betaSinger: who === 'singer' || who === 'singerPlus', plan: who === 'plus' || who === 'singerPlus' ? 'plus' : data.plan, staff: who === 'admin' ? 'admin' : who === 'editor' ? 'editor' : null, admin: who === 'admin' } };
    };
    const signedOut = () => respond(401, { message: 'unauthenticated', code: 'unauthenticated' });
    if (operation === 'auth.signout' || operation === 'auth.signout.everywhere') {
        tabStorage.set('stackapella.mockAs', 'signedOut');
        return respond(204, null);
    }
    if (operation === 'auth.register' && body?.invite) tabStorage.set('stackapella.mockInvite', body.invite);
    // auth.register's and auth.verification.resend's `intended`, as the server keeps it with the link's token (so another
    // tab, where the email's link opens, gets it back from auth.verify); checked as the server's IntendedUrl::app does.
    if (operation === 'auth.register' || operation === 'auth.verification.resend') {
        local.set(MOCK_INTENDED, mockIntended(body?.intended));
        globalThis.mockIntendedSent = body?.intended ?? null; // what the app sent, for the flows
        tabStorage.set('stackapella.mockCodeTries', '0');
    }
    // The sign-up email's code: 123456, or 222222 used already; five tries between them, as the server counts.
    if (operation === 'auth.verifyCode') {
        const tries = Number(tabStorage.get('stackapella.mockCodeTries') || 0) + 1;
        tabStorage.set('stackapella.mockCodeTries', String(tries));
        if (tries > 5 || (tries === 5 && !['123456', '222222'].includes(body.code))) return respond(410, { message: 'code_ended', code: 'code_ended' });
        if (body.code === '222222') return respond(410, { message: 'code_used', code: 'code_used' });
        if (body.code !== '123456') return respond(422, { message: 'code_wrong', code: 'code_wrong', triesLeft: 5 - tries });
    }
    if (['auth.signin', 'auth.verify', 'auth.verifyCode', 'auth.password.reset'].includes(operation)) {
        // A sign-up that carried an invite is a singer once verified (the server accepts it then).
        const verified = operation === 'auth.verify' || operation === 'auth.verifyCode';
        const invited = verified && tabStorage.get('stackapella.mockInvite');
        tabStorage.set('stackapella.mockInvite', '');
        if (invited) tabStorage.set('stackapella.mockFresh', '1');
        const signedInAs = await accountAs(invited || as === 'singer' ? 'singer' : 'member');
        if (!verified) return respond(200, signedInAs);
        const intended = local.get(MOCK_INTENDED) ?? '/';
        local.remove(MOCK_INTENDED);
        return respond(200, { ...signedInAs, intended });
    }
    // An invite the signed-in singer took (at the sign-up's verification) shows as accepted.
    if (operation === 'beta.invite.show' && as === 'singer') {
        const json = await example('beta.invite.show.200.json');
        return respond(200, { data: { ...json.data, status: 'accepted' } });
    }
    // The singing test (docs/singing-test-v1.md): the account's tests kept for the tab, scored by the same rule as the
    // server's (js/singing-test/score.js, pinned by contract/singing-test/scoring-v1.json); the same id again answers as it
    // is; only the first counted test may become a warm-up.
    if (operation.startsWith('singingTests.') && !operation.startsWith('singingTests.boards')) {
        if (as === 'signedOut') return signedOut();
        if (tabStorage.get('stackapella.mockSingingTest') !== '1') return respond(404, { message: 'not_found', code: 'not_found' });
        const kept = JSON.parse(tabStorage.get('stackapella.mockSingingTests') || '[]');
        const save = (list) => tabStorage.set('stackapella.mockSingingTests', JSON.stringify(list));
        const { result } = await import('./singing-test/score.js');
        if (operation === 'singingTests.list') return respond(200, { data: kept });
        if (operation === 'singingTests.create') {
            const same = kept.find((x) => x.id === body.id);
            if (same) return respond(200, { data: same });
            const { score, ...test } = body;
            const scored = { ...test, ...result(test), scoringVersion: 1 };
            save([scored, ...kept]);
            return respond(201, { data: scored });
        }
        if (operation === 'singingTests.update') {
            const test = kept.find((x) => x.id === params.id);
            if (!test) return respond(404, { message: 'not_found', code: 'not_found' });
            const first = [...kept].reverse().find((x) => x.status !== 'practice');
            if (first?.id !== test.id) return respond(422, { message: 'not_first', code: 'not_first' });
            const changed = { ...test, warmUp: !!body.warmUp, ...result({ ...test, warmUp: !!body.warmUp }) };
            save(kept.map((x) => (x.id === test.id ? changed : x)));
            return respond(200, { data: changed });
        }
    }
    if (operation === 'account.show') {
        if (as === 'signedOut') return signedOut();
        // An email not confirmed yet, for a flow (stackapella.mockUnverified, this tab).
        const me = await accountAs(as);
        if (tabStorage.get('stackapella.mockUnverified') === '1') me.data = { ...me.data, emailVerified: false };
        return respond(200, me);
    }
    if (operation === 'account.update' && typeof body?.aiFeatures === 'boolean' && as !== 'signedOut') {
        tabStorage.set('stackapella.mockAiFeatures', body.aiFeatures ? '1' : '0');
        tabStorage.set('stackapella.mockAiSource', body.aiFeaturesSource ?? 'settings');
        return respond(200, await accountAs(as));
    }
    if (operation === 'account.update' && body?.newsEmails && as !== 'signedOut') {
        if (!body.newsEmails.closed || tabStorage.get('stackapella.mockNewsEmails') !== '1') tabStorage.set('stackapella.mockNewsEmails', body.newsEmails.on ? '1' : '0');
        return respond(200, await accountAs(as));
    }
    if (operation === 'account.update' && body?.emails && as !== 'signedOut') {
        // Each kind named, on or off; the choir switch that came first follows, as on the server (MailPreferences::set).
        tabStorage.set('stackapella.mockEmails', JSON.stringify({ ...JSON.parse(tabStorage.get('stackapella.mockEmails') || '{}'), ...body.emails }));
        if (typeof body.emails.choir === 'boolean') tabStorage.set('stackapella.mockChoirEmail', body.emails.choir ? '1' : '0');
        return respond(200, await accountAs(as));
    }
    if (operation === 'account.update' && typeof body?.choirEmail === 'boolean' && as !== 'signedOut') {
        tabStorage.set('stackapella.mockChoirEmail', body.choirEmail ? '1' : '0');
        tabStorage.set('stackapella.mockEmails', JSON.stringify({ ...JSON.parse(tabStorage.get('stackapella.mockEmails') || '{}'), choir: body.choirEmail }));
        return respond(200, await accountAs(as));
    }
    if (operation === 'account.update' && typeof body?.hideProfile === 'boolean' && as !== 'signedOut') {
        tabStorage.set('stackapella.mockHideProfile', body.hideProfile ? '1' : '0');
        return respond(200, await accountAs(as));
    }
    // The Plus badge and early access (docs/plus-value-plan.md, feature 11): kept for the tab; early access on needs Plus.
    if (operation === 'account.update' && (typeof body?.showPlusBadge === 'boolean' || typeof body?.earlyAccess === 'boolean') && as !== 'signedOut') {
        if (body.earlyAccess === true && as !== 'plus') return respond(403, await example('account.update.plus_required.json'));
        if (typeof body.showPlusBadge === 'boolean') tabStorage.set('stackapella.mockPlusBadge', body.showPlusBadge ? '1' : '0');
        if (typeof body.earlyAccess === 'boolean') tabStorage.set('stackapella.mockEarlyOn', body.earlyAccess ? '1' : '0');
        return respond(200, await accountAs(as));
    }
    if (operation === 'account.update' && body?.appearance && as !== 'signedOut') {
        // The look is kept for the tab (game mode, the theme): absent fields unchanged, as on the server.
        const kept = JSON.parse(tabStorage.get('stackapella.mockAppearance') || '{}');
        tabStorage.set('stackapella.mockAppearance', JSON.stringify({ ...kept, ...body.appearance }));
        const { appearance, ...rest } = body;
        const account = await accountAs(as);
        return respond(200, { data: { ...account.data, ...rest } });
    }
    if (operation === 'account.update' && ('initials' in (body ?? {}) || 'boardsName' in (body ?? {})) && as !== 'signedOut') {
        // As the server: three letters A to Z, never one of its blocked combinations (the mock's sample: XXX).
        const naming = JSON.parse(tabStorage.get('stackapella.mockInitials') || '{}');
        const initials = 'initials' in body ? body.initials : naming.initials ?? null;
        if (initials !== null && (!/^[A-Z]{3}$/.test(initials) || initials === 'XXX')) return respond(422, { message: 'Unprocessable Content.', code: 'validation_failed', errors: { initials: ['Choose other letters.'] } }); // i18n-ignore: the server's words
        if (body.boardsName === 'initials' && !initials) return respond(422, { message: 'Unprocessable Content.', code: 'validation_failed', errors: { boardsName: ['Choose your initials first.'] } }); // i18n-ignore: the server's words
        tabStorage.set('stackapella.mockInitials', JSON.stringify({ initials, boardsName: body.boardsName ?? naming.boardsName ?? 'name' }));
        return respond(200, await accountAs(as));
    }
    // As the server's routes have it: only an invite's own page answers someone signed out.
    if (/^(account|groups)\./.test(operation) && operation !== 'groups.join.show' && as === 'signedOut') return signedOut();
    // A buyer in the EU, EEA or UK, for a flow (stackapella.mockStartNow, this tab): billing.prices asks for the consent to
    // start at once, with the server's words, and billing.checkout refuses without it.
    if (tabStorage.get('stackapella.mockStartNow') === '1' && !scenarios().some((s) => s.startsWith(operation + ':'))) {
        if (operation === 'billing.prices') {
            const json = await example('billing.prices.200.json');
            json.data = { ...json.data, startNowConsent: true, startNowWords: { version: 1, text: "I want it to start now, and I understand that I lose my 14-day right to cancel for the time I've already used." } }; // i18n-ignore: the server's words
            return respond(200, json);
        }
        if (operation === 'billing.checkout' && body?.startNowConsent !== true) return respond(422, await example('billing.checkout.validation_failed.json'));
    }
    // Choir plans for the director (`plus`), with the switch on for the tab: js/components/choir-plan.js's flow drives them.
    if (operation.startsWith('groups.') && tabStorage.get('stackapella.mockChoirSeats') === '1' && as === 'plus' && !scenarios().some((s) => s.startsWith(operation + ':'))) {
        const answer = await mockPlan(operation, params, body);
        if (answer) return answer;
    }
    // A choir group as one of its members sees it, for a tab that asks (`stackapella.mockChoirMember`, the
    // groups flow; anyone but `plus`, who directs it): the examples' Kim Ode is the signed-in account, with
    // no link to copy. Other tabs keep the example, so Home has no parts to learn for every mock account.
    if (operation === 'groups.show' && tabStorage.get('stackapella.mockChoirMember') === '1' && as !== 'plus' && as !== 'signedOut' && !scenarios().some((s) => s.startsWith(operation + ':'))) {
        const json = await example(`${operation}.200.json`);
        const me = (await example('account.show.200.json')).data.id;
        json.data = { ...json.data, role: 'member', link: null, members: json.data.members.map((m) => (m.name === 'Kim Ode' ? { ...m, id: me } : m)) };
        // Choir plans on: a member sees only the plan's status (stackapella.mockPlan's state, paused holding the own songs).
        if (tabStorage.get('stackapella.mockChoirSeats') === '1') json.data = { ...json.data, plan: planOf(planKept(), 0, false) };
        // The server's `paused` for this member: the choir's own songs while it's paused (as private ones are), never the library's.
        json.data = { ...json.data, songs: json.data.songs.map((s) => ({ ...s, paused: json.data.plan?.status === 'paused' && s.own })) };
        return respond(200, json);
    }
    if (operation.startsWith('beta.') && !['beta.invite.show', 'beta.agreement.show'].includes(operation)) {
        if (as === 'signedOut') return signedOut();
        // A singer who has just accepted an invite hasn't agreed to the agreement yet.
        const fresh = async (name) => {
            const json = await example(name);
            if (tabStorage.get('stackapella.mockFresh')) json.data.consent = { version: null, acceptedAt: null, current: json.data.consent.current };
            return json;
        };
        if (operation === 'beta.invite.accept') {
            tabStorage.set('stackapella.mockAs', 'singer');
            tabStorage.set('stackapella.mockFresh', '1');
            return respond(200, await fresh('beta.invite.accept.200.json'));
        }
        // A volunteer (Lend your voice: stackapella.mockVolunteer, set once voices.join answers) is a beta singer too.
        if (operation === 'beta.me.show' && tabStorage.get('stackapella.mockVolunteer') === '1') return respond(200, { data: { ...(await fresh('beta.me.show.200.json')).data, volunteer: true } });
        if (as !== 'singer' && as !== 'singerPlus') return respond(403, { message: 'not_beta_singer', code: 'not_beta_singer' });
        if (operation === 'beta.me.show') return respond(200, await fresh('beta.me.show.200.json'));
        if (operation === 'beta.consent.create') tabStorage.set('stackapella.mockFresh', '');
    }
    // Hear yourself as a choir (track B): its terms from a fixture, and its state kept for the tab. `stackapella.mockOwnChoir`
    // turns it on; `stackapella.mockChoirState` `fresh` starts with no consent and no songs, else the example's. A new song
    // goes uploading, queued on complete, then ready at the next look (as if the render ran in between).
    if (operation === 'beta.agreement.show' && query.for === 'own_choir') {
        // The own-choir terms themselves (server/resources/legal/en/own-choir.md, its friend clause too), as the server
        // serves them; at the version the choir's state names.
        const terms = await fetch('/tests/fixtures/own-choir-terms.json').then((r) => r.json());
        const { termsVersion } = (await example('ownChoir.show.200.json')).data;
        return respond(200, { data: { ...terms.data, version: termsVersion } });
    }
    if (operation.startsWith('ownChoir.') && !scenarios().some((s) => s.startsWith(operation + ':'))) {
        if (tabStorage.get('stackapella.mockOwnChoir') !== '1') {
            // Off for this person, nothing kept: the server answers no choir (data null), as for every signed-in person.
            if (operation === 'ownChoir.show') return respond(200, { data: null });
            return respond(404, { message: 'not_found', code: 'not_found' });
        }
        const shown = (await example('ownChoir.show.200.json')).data;
        const local = (p) => ({ ...p, url: `${location.origin}/tests/fixtures/guide-48000.m4a?choir=${p.id}`, sampleRate: 48000, frames: 144000, offsetFrames: 0 });
        // Kept in the tab (a page load keeps it), saved after each change.
        state.ownChoir ??= JSON.parse(tabStorage.get('stackapella.mockChoir') || 'null') ?? (tabStorage.get('stackapella.mockChoirState') === 'fresh'
            ? { ...shown, consent: null, voice: null, requests: [], quota: { ...shown.quota, freeLeft: 1, plus: false } }
            : { ...shown, voice: tabStorage.get('stackapella.mockNoVoice') ? null : shown.voice, requests: shown.requests.map((r) => ({ ...r, parts: r.parts.map(local) })) });
        const choir = state.ownChoir;
        // Download is Plus's (the server decides; Hillel, 2026-11-21): here, the Plus account (`as=plus`) only.
        for (const r of choir.requests) r.canDownload = as === 'plus';
        // Plus counts singing minutes (60 part-minutes a month here, 47 left); today's ceiling and the first song's check
        // are a flow's to turn on (stackapella.mockChoirBusy, stackapella.mockChoirCheck).
        const monthEnd = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() + 1, 1)).toISOString().replace(/\.\d+Z$/, 'Z');
        if (as === 'plus') choir.quota = { ...choir.quota, plus: true, freeLeft: 0, unit: 'minutes', minutesLeft: 47, minutesPerMonth: 60, resetsAt: monthEnd };
        else choir.quota = { ...choir.quota, unit: 'songs', minutesLeft: null, minutesPerMonth: null, resetsAt: monthEnd };
        // The free song already had (once per email, ever), for a flow (stackapella.mockChoirFreeUsed, this tab).
        if (as !== 'plus' && tabStorage.get('stackapella.mockChoirFreeUsed') === '1') choir.quota = { ...choir.quota, plus: false, freeLeft: 0 };
        choir.busyToday = tabStorage.get('stackapella.mockChoirBusy') === '1';
        choir.checkNeeded = tabStorage.get('stackapella.mockChoirCheck') === '1' && !choir.requests.length;
        const unverified = tabStorage.get('stackapella.mockUnverified') === '1';
        const save = (answer) => {
            tabStorage.set('stackapella.mockChoir', JSON.stringify(state.ownChoir));
            return answer;
        };
        // A choir with friends (behind mockTogether): who sings each part, the owner's friends, the invite, and the songs this
        // person sings in. stackapella.mockChoirFriend seeds a friend (Ben) on the soprano of a ready song (the part that sat high for the owner): `ready`,
        // `making` or `minutes`; stackapella.mockChoirJoined seeds a song this person sings in (Ann's), `ready` or `making`.
        const together = tabStorage.get('stackapella.mockTogether') === '1';
        choir.members ??= [];
        choir.joined ??= [];
        choir.invites ??= [];
        const seedFriend = tabStorage.get('stackapella.mockChoirFriend');
        const ready = choir.requests.find((r) => r.status === 'ready');
        if (seedFriend && ready && !choir.members.some((m) => m.requestId === ready.id) && !choir.friendSeeded) {
            choir.friendSeeded = true;
            choir.members.push({ id: 'Mb7Ben', requestId: ready.id, name: 'Ben', parts: ['soprano'], status: { ready: 'ready', making: 'on_its_way', minutes: 'waiting_minutes' }[seedFriend] ?? 'ready', showName: false, joinedAt: now, seen: false, minutesShort: seedFriend === 'minutes' ? 3 : null }); // i18n-ignore: the mock's names
        }
        const seedJoined = tabStorage.get('stackapella.mockChoirJoined');
        if (seedJoined && !choir.joined.length && !choir.joinedSeeded) {
            choir.joinedSeeded = true;
            const owners = shown.requests[0];
            choir.joined.push({ member: { id: 'Mb3You', requestId: 'RqAnn1', name: null, parts: ['soprano', 'alto'], status: seedJoined === 'making' ? 'on_its_way' : 'ready', showName: false, joinedAt: now, seen: false }, song: { ...owners, id: 'RqAnn1', owner: 'Ann', canDownload: as === 'plus', parts: owners.parts.map((p) => local({ ...p, id: `${p.id}-ann` })), voices: owners.parts.map((p) => ({ partKey: p.partKey, whose: ['soprano', 'alto'].includes(p.partKey) ? 'you' : 'owner', name: ['soprano', 'alto'].includes(p.partKey) ? null : 'Ann', memberId: null, status: ['soprano', 'alto'].includes(p.partKey) && seedJoined === 'making' ? 'on_its_way' : 'ready', fit: null })) } }); // i18n-ignore: the mock's names
        }
        // Each request's voices, friends and invite, as the server reckons them (the soprano sits high for this mock owner).
        const dress = (r) => {
            // A low voice's arrangement (mockChoirLow, this tab), else as written: the server's call, from the range.
            r.voicing = tabStorage.get('stackapella.mockChoirLow') ? 'low' : 'written';
            // Why a clip couldn't make a voice (mockFailureDetail, this tab), as the server says it, owner-only.
            if (r.status === 'failed') r.failureDetail = tabStorage.get('stackapella.mockFailureDetail') || null;
            // Another failure than the example's (mockFailure, this tab): render_failed, gates_failed, bad_clip, reference_gone...
            if (r.status === 'failed' && tabStorage.get('stackapella.mockFailure')) r.failure = tabStorage.get('stackapella.mockFailure');
            // A failure that counted after all (mockCounted, this tab): the take's own after GPU work.
            if (r.status === 'failed' && tabStorage.get('stackapella.mockCounted')) r.counted = true;
            // The server's hints on a clip that couldn't be used (mockFailureHints, this tab: a JSON list, as "near").
            if (r.status === 'failed') r.failureHints = r.failure === 'clip_unusable' ? JSON.parse(tabStorage.get('stackapella.mockFailureHints') || '[]') : null;
            // Unsaved, the server's default room is Small (2026-11-24) and it says so (`soundSaved: false`).
            if (r.settings && r.settings.soundSaved === undefined) r.settings = { ...r.settings, soundSaved: false, sound: { ...(r.settings.sound ?? {}), room: 'small' } };
            r.settings ??= { soundSaved: false, sound: { room: 'small', balance: (r.parts ?? []).map((p) => ({ partKey: p.partKey, db: 0 })) }, sung: { vibrato: 'natural', variation: 'natural', voicing: 'auto', breaths: 'legato', ensembleTiming: 'tight', pitchSpread: 'off', quality: 'standard' } };
            r.remakeMinutes ??= { standard: 2, fine: 4 };
            // The choir wait's fields (contract, 2026-11-24); mockChoirSlow (this tab) is past twice its estimate.
            r.holdUntil ??= null;
            r.claimedAt ??= ['rendering', 'ready', 'failed'].includes(r.status) ? r.createdAt ?? now : null;
            r.queuePosition ??= null;
            r.etaMinutes = r.status === 'rendering' ? 3 : r.status === 'queued' ? r.etaMinutes ?? null : null;
            r.slow = !!tabStorage.get('stackapella.mockChoirSlow') && ['queued', 'rendering'].includes(r.status);
            r.costMinutes ??= 4;
            // Their whole-song take as the lead (mockChoirLead this tab, or a song sung whole here), once it's ready.
            r.leadTake = r.status === 'ready' && (r.wholeTake || tabStorage.get('stackapella.mockChoirLead')) && r.parts?.length ? { ...r.parts[0], id: `lead-${r.id}`, url: `${location.origin}/tests/fixtures/guide-48000.m4a?lead=1` } : null;
            r.canUseRecordingAsLead = !!r.leadTake;
            r.remake ??= null;
            const friends = choir.members.filter((m) => m.requestId === r.id);
            r.left ??= [];
            // Off: no invites, but memberships still show (leaving and removing always work).
            if (!together && !friends.length) return Object.assign(r, { voices: [], members: [], invite: null });
            const keys = (r.parts ?? []).map((p) => p.partKey);
            r.members = friends;
            r.voices = keys.map((partKey) => {
                const friend = friends.find((m) => m.parts.includes(partKey));
                return friend ? { partKey, whose: 'friend', name: friend.name, memberId: friend.id, status: friend.status === 'ready' ? 'ready' : friend.status === 'waiting_minutes' ? 'waiting_minutes' : 'on_its_way', fit: null } : { partKey, whose: 'you', name: null, memberId: null, status: 'ready', fit: partKey === 'soprano' || (partKey === 'alto' && tabStorage.get('stackapella.mockChoirFit') === 'two') ? 'high' : null };
            });
            const free = as !== 'plus'; // the mock's free account: the free song's one friend
            const cap = Math.min(free ? 1 : 7, Math.max(0, keys.length - 1));
            const highs = r.voices.filter((v) => v.fit === 'high' && v.whose === 'you').map((v) => v.partKey);
            const reason = r.status !== 'ready' ? null : friends.length >= keys.length - 1 ? 'full' : free && friends.length >= 1 ? 'plus_required' : !highs.length ? 'all_fit' : null;
            r.invite = together && r.status === 'ready' ? { canInvite: !reason, parts: highs, left: Math.max(0, cap - friends.length), reason } : null;
            return r;
        };
        if (operation === 'ownChoir.invites.create') {
            const r = choir.requests.find((x) => x.id === params.id);
            if (!r) return caseFor('not_found');
            dress(r);
            if (r.status !== 'ready') return caseFor('not_ready');
            if (r.invite.reason === 'plus_required') return respond(403, { message: 'plus_required', code: 'plus_required', reason: 'choir_friends' });
            if (r.invite.reason === 'full') return caseFor('choir_full');
            const invite = { id: `Iv${choir.invites.length + 4}k`, requestId: r.id, url: `${location.origin}/choir/join/tok-${choir.invites.length + 4}`, parts: r.invite.parts, expiresAt: now };
            choir.invites.push(invite);
            globalThis.mockChoirInvite = invite; // what the flows read
            return save(respond(201, { data: invite }));
        }
        if (operation === 'ownChoir.invites.delete') {
            choir.invites = choir.invites.filter((i) => i.id !== params.id);
            return save(respond(204, null));
        }
        if (operation === 'ownChoir.invites.show' || operation === 'ownChoir.invites.accept') {
            const token = params.token;
            const status = token === 'tok-used' ? 'used' : token === 'tok-expired' ? 'expired' : token === 'tok-revoked' ? 'revoked' : 'open';
            const owners = shown.requests[0];
            // yourParts: exactly what this person's voice would sing among the named parts (a saved voice, or the part sung along to).
            // yourParts: exactly what this person's voice would sing among the named parts: their saved voice's, or the tune
            // they just sang, by the octave they sang it in (an octave down suits the alto here, an octave up the soprano).
            const byOctave = (octave) => (Number(octave) === -12 ? ['alto'] : Number(octave) === 12 ? ['soprano'] : ['soprano', 'alto']);
            const yourParts = query?.useSavedVoice ? ['soprano', 'alto'] : query?.partKey ? byOctave(query.octave) : null;
            const invite = { status, title: owners.title, templateId: owners.templateId, owner: 'Ann', parts: ['soprano', 'alto'], yourParts, listen: owners.parts.map((p) => local({ ...p, id: `${p.id}-listen` })), words: null, wordsSha: null, expiresAt: now }; // i18n-ignore: the mock's names
            if (operation === 'ownChoir.invites.show') return respond(200, { data: invite });
            if (status !== 'open') return caseFor('invite_closed');
            if (!choir.consent) return caseFor('consent_required');
            if (body?.useSavedVoice && !choir.voice) return caseFor('voice_required');
            if (choir.joined.some((j) => j.song.id === 'RqAnn1')) return caseFor('already_member');
            const exact = body?.useSavedVoice ? ['soprano', 'alto'] : byOctave(body?.octave ?? 0);
            if (JSON.stringify(body?.parts ?? null) !== JSON.stringify(exact)) return respond(409, { message: 'parts_changed', code: 'parts_changed' });
            const member = { id: `Mb${choir.joined.length + 5}J`, requestId: 'RqAnn1', name: null, parts: invite.parts, status: body?.useSavedVoice ? 'on_its_way' : 'uploading', showName: !!body?.showName, joinedAt: now, seen: false };
            globalThis.mockChoirJoin = body; // what was sent, for the flows
            choir.joined.push({ member, song: { ...owners, id: 'RqAnn1', owner: 'Ann', canDownload: as === 'plus', parts: owners.parts.map((p) => local({ ...p, id: `${p.id}-ann` })), voices: owners.parts.map((p) => ({ partKey: p.partKey, whose: invite.parts.includes(p.partKey) ? 'you' : 'owner', name: invite.parts.includes(p.partKey) ? null : 'Ann', memberId: null, status: invite.parts.includes(p.partKey) ? 'on_its_way' : 'ready', fit: null })) } }); // i18n-ignore: the mock's names
            const upload = body?.useSavedVoice ? null : { url: `${location.origin}/dev/upload/choir`, method: 'PUT', headers: { 'Content-Type': 'audio/wav' }, expiresAt: now };
            return save(respond(201, { data: member, upload }));
        }
        if (operation === 'ownChoir.members.complete' || operation === 'ownChoir.members.delete') {
            const mine = choir.members.find((m) => m.id === params.id);
            const joined = choir.joined.find((j) => j.member.id === params.id);
            if (!mine && !joined) return caseFor('not_found');
            if (operation === 'ownChoir.members.complete') {
                if (joined) joined.member.status = 'on_its_way';
                return save(respond(200, { data: joined?.member ?? mine }));
            }
            if (mine) choir.requests.find((r) => r.id === mine.requestId)?.left?.push({ name: mine.name, at: now, seen: false });
            choir.members = choir.members.filter((m) => m !== mine);
            choir.joined = choir.joined.filter((j) => j !== joined);
            return save(respond(204, null));
        }
        if (operation === 'ownChoir.show') {
            // The gallery's hiding is worked out when read, as on the server: hidden while AI features are off (a flow's
            // stackapella.mockGalleryAiOff), back as it was when they're on.
            const aiOff = tabStorage.get('stackapella.mockGalleryAiOff') === '1';
            for (const r of choir.requests) {
                if (!r.gallery || r.gallery.status === 'removed') continue;
                if (aiOff && r.gallery.status !== 'hidden') Object.assign(r.gallery, { was: r.gallery.status, status: 'hidden', hiddenBecause: 'ai_off' });
                if (!aiOff && r.gallery.hiddenBecause === 'ai_off') Object.assign(r.gallery, { status: r.gallery.was, hiddenBecause: null, was: undefined });
            }
            // A friend's parts on their way are made by the next look, as a song is.
            for (const m of choir.members) if (m.status === 'on_its_way') m.status = 'ready';
            for (const j of choir.joined) {
                if (j.member.status !== 'on_its_way' || tabStorage.get('stackapella.mockChoirJoined') === 'making') continue;
                j.member.status = 'ready';
                for (const v of j.song.voices) if (v.whose === 'you') v.status = 'ready';
            }
            for (const r of choir.requests) {
                // tomorrow's (today's ceiling) stays queued; one held "being made" (mockChoirMaking) is made once the flag goes
                if ((r.status !== 'queued' && r.status !== 'rendering') || r.startsAfter) continue;
                // The choir wait: a song the app started by itself waits out its hold (holdUntil), then the renderer takes it.
                if (r.holdUntil && Date.now() < Date.parse(r.holdUntil)) continue;
                r.holdUntil = null;
                // In line (mockChoirQueued, this tab): second, about 6 minutes, not taken yet.
                if (tabStorage.get('stackapella.mockChoirQueued')) {
                    Object.assign(r, { status: 'queued', queuePosition: 2, etaMinutes: 6, claimedAt: null });
                    continue;
                }
                r.claimedAt ??= now;
                r.queuePosition = null;
                // mockChoirMaking: it stays being made, one part ready, one making, the rest waiting (the contract's `progress`).
                if (tabStorage.get('stackapella.mockChoirMaking')) {
                    r.status = 'rendering';
                    r.progress = ['soprano', 'alto', 'tenor', 'bass'].map((partKey, i) => ({ partKey, status: i === 0 ? 'ready' : i === 1 ? 'making' : 'waiting' }));
                    continue;
                }
                Object.assign(r, { status: 'ready', progress: [], readyAt: now, parts: shown.requests[0].parts.map((p) => local({ ...p, id: `${p.id}-${r.id}` })) });
                // The first song made from a clip leaves its voice kept for the next ones (the contract's `voice`).
                choir.voice ??= { savedAt: now, lastUsedAt: now, expiresAt: now };
            }
            for (const r of choir.requests) dress(r);
            // A re-recording that ranked below the saved voice (mockVoiceKept, this tab): `held` keeps the new one for their
            // choice; a failure detail (`quiet`, `noisy`...) is a new take that couldn't be used. The newest ready song used the earlier.
            const kept = tabStorage.get('stackapella.mockVoiceKept');
            const newest = choir.requests.find((r) => r.status === 'ready');
            for (const r of choir.requests) Object.assign(r, { voiceKept: kept && r === newest ? 'earlier' : null, clipDetail: kept && kept !== 'held' && r === newest ? kept : null });
            if (choir.voice) choir.voice.held = kept === 'held' && !choir.heldUsed ? (choir.voice.held ?? { createdAt: now }) : null;
            // Their own 30 seconds, kept with the saved voice once a song made from it is ready (a short-lived link).
            // As the contract has it: the song the clip was sung to (the newest ready choir's), its rate and length.
            const sungTo = choir.requests.find((r) => r.status === 'ready');
            if (choir.voice) choir.voice.clipListen = sungTo ? { url: `${location.origin}/tests/fixtures/guide-48000.m4a?clip=1`, expiresAt: new Date(Date.now() + 36e5).toISOString().replace(/\.\d+Z$/, 'Z'), templateId: choir.requests.find((r) => r.status === 'ready' && r.clipTune)?.clipTune ?? sungTo.templateId, sampleRate: 48000, frames: 144000, offsetFrames: 0, clipTranspose: 0 } : null;
            return save(respond(200, { data: choir }));
        }
        if (operation === 'ownChoir.consent') {
            if (body?.version !== choir.termsVersion) return caseFor('agreement_changed');
            choir.consent = { version: body.version, acceptedAt: now };
            return save(respond(200, { data: choir }));
        }
        if (operation === 'ownChoir.voice.useNew') {
            if (!choir.voice?.held) return caseFor('no_held_voice');
            choir.voice = { ...choir.voice, held: null, savedAt: now };
            choir.heldUsed = true;
            return save(respond(204, null));
        }
        if (operation === 'ownChoir.voice.delete') {
            if (!choir.voice) return caseFor('not_found');
            choir.voice = null;
            return save(respond(204, null));
        }
        if (operation === 'ownChoir.delete') {
            state.ownChoir = { ...choir, consent: null, voice: null, requests: [] };
            return save(respond(204, null));
        }
        if (operation === 'ownChoir.requests.create') {
            if (!choir.consent) return caseFor('consent_required');
            if (!body?.sha256 && !choir.voice) return caseFor('voice_required');
            if (choir.requests.some((r) => ['uploading', 'queued', 'rendering'].includes(r.status))) return caseFor('request_open');
            if (unverified && !choir.quota.plus && choir.quota.freeLeft > 0) return respond(403, { message: 'email_unverified', code: 'email_unverified' });
            if (choir.checkNeeded && !body?.turnstileToken) return respond(403, { message: 'turnstile_required', code: 'turnstile_required' });
            const listed = (await example('templates.catalogue.200.json')).data.find((song) => song.id === body.templateId);
            const request = { id: `Rq${choir.requests.length + 7}x`, templateId: body.templateId, title: listed?.title ?? body.templateId, version: listed?.version ?? 1, status: 'uploading', keyShift: body.transpose ?? 0, progress: [], failure: null, createdAt: now, readyAt: null, seen: false, canDownload: as === 'plus', startsAfter: choir.busyToday ? new Date(Date.now() + 864e5).toISOString().replace(/\.\d+Z$/, 'Z') : null, parts: [] };
            choir.requests.unshift(request);
            globalThis.mockChoirClip = body; // what was sent, for the flows
            // Started by the app itself (`auto`): it waits 10 s before the renderer may take it (the choir wait).
            request.createdAt = now;
            request.holdUntil = body?.auto ? new Date(Date.now() + 10000).toISOString() : null;
            request.claimedAt = null;
            // From the saved voice ({ templateId } alone): queued at once, nothing to upload.
            if (!body?.sha256) {
                Object.assign(request, { status: 'queued', progress: shown.requests[0].parts.map((p) => ({ partKey: p.partKey, status: 'waiting' })) });
                return save(respond(201, { data: request, upload: null }));
            }
            // A whole-song take beside the clip (`lead`): a second upload, and the levelled take back once it's made.
            const put = { url: `${location.origin}/dev/upload/choir`, method: 'PUT', headers: { 'Content-Type': 'audio/wav' }, expiresAt: now };
            if (body?.lead) request.wholeTake = true;
            // The tune the clip was sung to, as the server keeps it for the voice's clipListen (clipVersion's slug).
            request.clipTune = body?.clipTemplateId ?? body?.templateId;
            globalThis.mockChoirLead = body?.lead ?? null; // what the flows read
            return save(respond(201, { data: request, upload: put, leadUpload: body?.lead ? put : null }));
        }
        const request = choir.requests.find((r) => r.id === params.id);
        if (!request) return caseFor('not_found');
        // The choir gallery (docs/choir-gallery-plan.md): an add is pending until the flow decides it (admin.choirGallery).
        if (operation === 'ownChoir.gallery.add') {
            if (scenarios().some((x) => x.startsWith('ownChoir.gallery.add:'))) return caseFor(scenarios().find((x) => x.startsWith('ownChoir.gallery.add:')).split(':')[1]);
            globalThis.mockGalleryAdd = body; // what the flows read
            request.gallery = { id: `cg_${request.id}`, harmonyId: body?.harmonyId, status: 'pending', reason: null, reasonText: null, hiddenBecause: null, addedAt: now, decidedAt: null };
            return save(respond(201, { data: request.gallery }));
        }
        if (operation === 'ownChoir.gallery.remove') {
            if (!request.gallery) return caseFor('not_found');
            request.gallery = null;
            return save(respond(204, null));
        }
        if (operation === 'ownChoir.requests.complete') {
            if (request.status === 'uploading') Object.assign(request, { status: 'queued', progress: shown.requests[0].parts.map((p) => ({ partKey: p.partKey, status: 'waiting' })) });
            return save(respond(200, { data: request }));
        }
        // Choir settings (Plus): the mix's sound, kept; and a remake, made at the next look (the old version plays meanwhile).
        if (operation === 'ownChoir.requests.sound' || operation === 'ownChoir.requests.remake') {
            if (as !== 'plus') return respond(403, { message: 'plus_required', code: 'plus_required' });
            request.settings = { ...(request.settings ?? {}) };
            if (operation === 'ownChoir.requests.sound') {
                request.settings.sound = body?.sound;
                request.settings.soundSaved = true;
                globalThis.mockChoirSound = body?.sound; // what the flows read
                return save(respond(200, { data: request }));
            }
            if (request.remake && request.remake.status !== 'failed') return respond(409, { message: 'remake_running', code: 'remake_running' });
            request.remake = { status: 'queued', progress: request.parts.map((p) => ({ partKey: p.partKey, status: 'waiting' })), settings: { sung: body?.sung } };
            globalThis.mockChoirRemake = body?.sung;
            return save(respond(202, { data: request }));
        }
        if (operation === 'ownChoir.requests.download') {
            if (!request.canDownload) return respond(403, { message: 'plus_required', code: 'plus_required' });
            globalThis.mockChoirDownloads = (globalThis.mockChoirDownloads ?? 0) + 1; // what the flows count
            return respond(200, { data: { parts: request.parts.map((p) => ({ partKey: p.partKey, url: p.url, sampleRate: p.sampleRate, frames: p.frames, offsetFrames: p.offsetFrames })) } });
        }
        if (operation === 'ownChoir.requests.seen') {
            request.seen = true;
            for (const gone of request.left ?? []) gone.seen = true;
            return save(respond(200, { data: request }));
        }
        // The choir wait: held 5 s more while they listen back (never past 2 minutes), or let go at once; refused once taken.
        if (operation === 'ownChoir.requests.hold' || operation === 'ownChoir.requests.start') {
            if (request.claimedAt) return respond(409, { message: 'claimed', code: 'claimed' });
            const cap = Date.parse(request.createdAt ?? now) + 120000;
            request.holdUntil = operation === 'ownChoir.requests.start' ? null : new Date(Math.min(Date.now() + 5000, cap)).toISOString();
            return save(respond(200, { data: request }));
        }
        if (operation === 'ownChoir.requests.delete') {
            choir.requests = choir.requests.filter((r) => r !== request);
            return save(respond(204, null));
        }
    }
    // The AI voice licence (phase 1b), kept for the tab: `stackapella.mockAiLicence` starts it `none` (offered, not
    // taken) or `off` (not offered); otherwise the example's (accepted). Its terms come from a test fixture.
    if (operation === 'beta.agreement.show' && query.for === 'ai_voice') {
        return respond(200, await fetch('/tests/fixtures/ai-voice-licence.json').then((r) => r.json()));
    }
    if (operation.startsWith('beta.aiLicence.') && !scenarios().some((s) => s.startsWith(operation + ':'))) {
        const shown = (await example('beta.aiLicence.show.200.json')).data;
        const start = tabStorage.get('stackapella.mockAiLicence');
        state.aiLicence ??= start === 'none' || start === 'off' ? { offered: start === 'none', version: shown.version, accepted: null, withdrawnAt: null, voice: null } : shown;
        const licence = state.aiLicence;
        if (operation === 'beta.aiLicence.accept') {
            if (!licence.offered) return caseFor('not_offered');
            if (body?.version !== licence.version) return caseFor('agreement_changed');
            state.aiLicence = { ...licence, accepted: { version: body.version, acceptedAt: now, credited: !!body.credited }, withdrawnAt: null, voice: licence.voice ?? shown.voice };
        } else if (operation === 'beta.aiLicence.update') {
            if (!licence.accepted) return caseFor('not_accepted');
            state.aiLicence = { ...licence, accepted: { ...licence.accepted, credited: !!body?.credited } };
        } else if (operation === 'beta.aiLicence.withdraw') {
            if (!licence.accepted) return caseFor('not_accepted');
            state.aiLicence = { ...licence, accepted: null, withdrawnAt: now, voice: null };
            return respond(200, { data: state.aiLicence, meta: { retired: licence.voice?.guides?.length ?? 0 } });
        }
        return respond(200, { data: state.aiLicence });
    }
    if (operation === 'voices.join' && !scenarios().some((s) => s.startsWith('voices.join:'))) tabStorage.set('stackapella.mockVolunteer', '1');
    // The support inbox (admin.support.*): the list filtered as the server does (?status=, ?category=, ?maybeSpam=1), and
    // each row opening as itself: the show example for its own message, else the row with a body and no replies yet
    // (a beta note's context its template, part and beat).
    if ((operation === 'admin.support.list' || operation === 'admin.support.show') && !scenarios().some((s) => s.startsWith(operation + ':'))) {
        const rows = (await example('admin.support.list.200.json')).data;
        if (operation === 'admin.support.list') {
            const status = query.status || 'open';
            const data = rows.filter((m) => (status === 'all' || m.status === status) && (!query.category || m.category === query.category) && (!query.maybeSpam || m.maybeSpam));
            return respond(200, { data: query.cursor ? [] : data, meta: { nextCursor: null } });
        }
        const full = (await example('admin.support.show.200.json')).data;
        const row = rows.find((m) => m.id === params?.id);
        if (!row || row.id === full.id) return respond(200, { data: full });
        const context = row.category === 'beta' ? { templateId: 'amazing-grace', partKey: 'alto', beat: 33.5 } : null;
        const account = row.from.account && { ...row.from.account, plan: { plus: false, source: null, until: null } };
        return respond(200, { data: { ...row, from: { ...row.from, account }, body: row.preview, context, replies: [], savedReplies: full.savedReplies } });
    }
    // A status set (Close, Undo, Reopen): the row as it was asked to be, so Undo comes back as itself.
    if (operation === 'admin.support.update' && !scenarios().some((s) => s.startsWith(operation + ':'))) {
        const rows = (await example('admin.support.list.200.json')).data;
        const row = rows.find((m) => m.id === params?.id) ?? (await example('admin.support.update.200.json')).data;
        return respond(200, { data: { ...row, status: body?.status ?? row.status } });
    }
    // The AI review (phase 1c): the example's parts, their decisions kept for the tab's state, filtered by ?status=.
    if (operation.startsWith('admin.aiGuides.') && !scenarios().some((s) => s.startsWith(operation + ':'))) {
        // Their audio is on a CDN the mock can't reach: the local 3-second fixture, as the catalogue's real voices are.
        state.aiReview ??= (await example('admin.aiGuides.list.200.json')).data.map((song) => ({ ...song, parts: song.parts.map((p) => (p.recording ? { ...p, recording: { ...p.recording, url: `${location.origin}/tests/fixtures/guide-48000.m4a?ai=${p.id}`, sampleRate: 48000, frames: 144000, offsetFrames: 0 } } : p)) }));
        const songs = state.aiReview;
        const all = songs.flatMap((song) => song.parts.map((part) => ({ song, part })));
        if (operation === 'admin.aiGuides.list') {
            const wanted = query.status || 'pending';
            const counts = { pending: 0, approved: 0, rejected: 0 };
            all.forEach(({ part }) => counts[part.status]++);
            const data = songs.map((song) => ({ ...song, parts: song.parts.filter((p) => p.status === wanted) })).filter((song) => song.parts.length);
            return respond(200, { data, meta: { counts } });
        }
        const chosen = all.filter(({ part }) => (body?.ids ?? []).includes(part.id));
        if (operation === 'admin.aiGuides.reject') {
            if (!body?.note?.trim()) return respond(422, { message: 'The note field is required.', code: 'validation_failed', errors: { note: ['The note field is required.'] } }); // i18n-ignore: the server's words
            const changed = chosen.filter(({ part }) => part.status !== 'rejected');
            changed.forEach(({ part }) => Object.assign(part, { status: 'rejected', note: body.note, recording: null, reviewedAt: now, reviewedBy: { id: ME.id, name: ME.name } }));
            return respond(200, { data: { rejected: changed.length } });
        }
        const changed = chosen.filter(({ part }) => part.status === 'pending');
        changed.forEach(({ part }) => Object.assign(part, { status: 'approved', reviewedAt: now, reviewedBy: { id: ME.id, name: ME.name } }));
        return respond(200, { data: { approved: changed.length } });
    }
    // The choir gallery's review: the example's items, their decisions kept for the tab, filtered by ?status=. The mix is on
    // a CDN the mock can't reach: the local 3-second fixture.
    if (operation.startsWith('admin.choirGallery.') && !scenarios().some((x) => x.startsWith(operation + ':'))) {
        state.choirGallery ??= (await example('admin.choirGallery.list.200.json')).data.map((item) => ({ ...item, mixUrl: `${location.origin}/tests/fixtures/guide-48000.m4a` }));
        // A song this tab's singer added (ownChoir.gallery.add, the kept choir) waits here too, first, as on the server.
        for (const r of JSON.parse(tabStorage.get('stackapella.mockChoir') || 'null')?.requests ?? []) {
            if (r.gallery?.status !== 'pending' || state.choirGallery.some((i) => i.id === r.gallery.id)) continue;
            state.choirGallery.unshift({ ...state.choirGallery[0], id: r.gallery.id, title: r.title ?? state.choirGallery[0]?.title, templateId: r.templateId, addedAt: r.gallery.addedAt, status: 'pending', reports: [], changed: false, decision: null });
        }
        if (operation === 'admin.choirGallery.list') return respond(200, { data: state.choirGallery.filter((i) => i.status === (query.status || 'pending')) });
        const item = state.choirGallery.find((i) => i.id === params.id);
        if (!item) return respond(404, { message: 'not_found', code: 'not_found' });
        const status = { approve: 'approved', release: 'approved', decline: 'declined', takedown: 'removed' }[body?.decision];
        if (!status || ((body.decision === 'decline' || body.decision === 'takedown') && !body.reason)) return respond(422, { message: 'validation_failed', code: 'validation_failed', errors: { reason: ['required'] } }); // i18n-ignore: the server's
        Object.assign(item, { status, decision: { status, reason: body.reason ?? null, reasonText: body.reasonText ?? null, at: now } });
        globalThis.mockGalleryDecision = body; // what the flows read
        return respond(200, { data: item });
    }
    // Admin's AI voices: a withdrawn voice stays withdrawn for the tab's kept state, its guides gone, as on the server.
    if (operation === 'admin.aiVoices.list' && !scenarios().some((s) => s.startsWith(operation + ':'))) {
        const { data } = await example('admin.aiVoices.list.200.json');
        state.aiWithdrawn ??= {};
        return respond(200, { data: data.map((v) => (state.aiWithdrawn[v.id] ? { ...v, status: 'withdrawn', withdrawnAt: state.aiWithdrawn[v.id], guides: [] } : v)) });
    }
    if (operation === 'admin.aiVoices.withdraw' && !scenarios().some((s) => s.startsWith(operation + ':'))) {
        const { data } = await example('admin.aiVoices.list.200.json');
        const voice = data.find((v) => v.id === params.id);
        state.aiWithdrawn ??= {};
        if (!voice) return caseFor('not_found');
        if (state.aiWithdrawn[voice.id] || voice.status === 'withdrawn') return caseFor('already_withdrawn');
        state.aiWithdrawn[voice.id] = now;
        return respond(200, { data: { ...voice, status: 'withdrawn', withdrawnAt: now, guides: [] }, meta: { retired: voice.guides.length } });
    }
    if (operation === 'beta.parts.list') {
        // As the catalogue: the parts' real voices play the local fixture.
        const parts = await example('beta.parts.list.200.json');
        for (const part of parts.data) {
            part.guides = part.guides.map((g) => ({ ...g, url: `${location.origin}/tests/fixtures/guide-48000.m4a?part=${part.template?.id}-${g.partKey}`, sampleRate: 48000, frames: 144000, offsetFrames: 0 }));
        }
        return respond(200, parts);
    }
    if (operation.startsWith('admin.beta.submissions.')) {
        // The review queue's take keeps its decisions; its audio is the local fixtures (a 3-second
        // master at 48 kHz, and the bass as a published guide at 44.1 kHz).
        if (!state.submission) {
            state.submission = (await example('admin.beta.submissions.show.200.json')).data;
            Object.assign(state.submission, { sampleRate: 48000, frames: 144000, durationSeconds: 3 });
            // Sung against the song as it ships now, as a freshly sent take is (the example's version
            // falls behind whenever the arrangement moves on, and the chart is only drawn on matching notes).
            const song = await fetch(`/templates/${state.submission.template.id}.json`).then((r) => r.json());
            Object.assign(state.submission.template, { version: song.version, currentVersion: song.version });
            // A course clip's take (no song, its brief instead), when the tab asks for one (the flows).
            if (tabStorage.get('stackapella.mockClipTake') === '1') {
                const clip = (await example('admin.beta.clips.list.200.json')).data[0];
                const { status, assignee, published, retired, ...brief } = clip;
                Object.assign(state.submission, { kind: 'clip', template: null, partKey: null, clip: brief, scores: { ...state.submission.scores, pitchPercent: null, timingPercent: null } });
            }
        }
        const take = state.submission;
        if (params.id && params.id !== take.id) return respond(404, { message: 'not_found', code: 'not_found' });
        const decidable = ['submitted', 'in_review'].includes(take.status);
        if (operation === 'admin.beta.submissions.list') {
            const shown = !query.status || (query.status === 'waiting' ? decidable : take.status === query.status);
            return respond(200, { data: shown && !query.cursor ? [take] : [], meta: { nextCursor: null } });
        }
        if (operation === 'admin.beta.submissions.show') {
            const detail = await example('admin.beta.submissions.show.200.json');
            return respond(200, {
                ...detail,
                data: take,
                master: { url: `${location.origin}/tests/fixtures/guide-48000.wav`, expiresAt: detail.master.expiresAt },
                otherParts: detail.otherParts.map((p) => ({ ...p, url: `${location.origin}/tests/fixtures/guide-44100.m4a?part=${p.partKey}`, sampleRate: 44100, frames: 132300, offsetFrames: 0 })),
            });
        }
        if (operation === 'admin.beta.submissions.open') {
            if (take.status === 'submitted') take.status = 'in_review';
            return respond(200, { data: take });
        }
        if (operation === 'admin.beta.submissions.adjust') {
            if (!decidable && take.status !== 'accepted') return caseFor('not_reviewable');
            Object.assign(take.adjust, body);
            return respond(200, { data: take });
        }
        if (operation.startsWith('admin.beta.submissions.flight.')) {
            if (take.status !== 'accepted') return caseFor('not_publishable');
            take.publish = operation.endsWith('.use') ? 'published' : 'none';
            return respond(200, { data: take });
        }
        if (operation === 'admin.beta.submissions.publish') {
            if (take.status !== 'accepted') return caseFor('not_publishable');
            take.publish = 'pending';
            return respond(200, { data: take });
        }
        if (!decidable) return caseFor('not_reviewable');
        if (operation === 'admin.beta.submissions.accept') Object.assign(take, { status: 'accepted', publish: 'pending', reviewedAt: now });
        if (operation === 'admin.beta.submissions.retake') {
            if (!body?.note?.trim()) return caseFor('validation_failed');
            Object.assign(take, { status: 'retake', adminNote: body.note, adminNoteBeat: body.beat ?? null, reviewedAt: now });
        }
        if (operation === 'admin.beta.submissions.reject') Object.assign(take, { status: 'rejected', adminNote: body?.note ?? null, reviewedAt: now });
        return respond(200, { data: take });
    }
    if (operation.startsWith('admin.flags.')) {
        state.flags ??= (await example('admin.flags.list.200.json')).data;
        if (operation === 'admin.flags.list') return respond(200, { data: state.flags });
        const flag = state.flags.find((f) => f.name === params.name);
        if (!flag) return caseFor('not_found');
        if (!flag.values.includes(body?.value) || !body?.reason?.trim()) return caseFor('validation_failed');
        Object.assign(flag, { value: body.value, reason: body.reason, changedAt: now, changedBy: ME });
        return respond(200, { data: flag });
    }
    if (operation.startsWith('admin.limits.')) {
        state.limits ??= (await example('admin.limits.list.200.json')).data;
        if (operation === 'admin.limits.list') return respond(200, { data: state.limits });
        const limit = state.limits.find((l) => l.limiter === params.limiter && l.rule === params.rule);
        if (!limit) return caseFor('not_found');
        const max = body?.max;
        if ((max !== null && !(Number.isInteger(max) && max >= 1 && max <= 100000)) || !body?.reason?.trim()) return caseFor('validation_failed');
        Object.assign(limit, { override: max, max: max ?? limit.default, reason: max === null ? null : body.reason, changedAt: max === null ? null : now, changedBy: max === null ? null : ME });
        return respond(200, { data: limit });
    }
    if (operation.startsWith('admin.blocklist.')) {
        state.blocks ??= (await example('admin.blocklist.list.200.json')).data;
        if (operation === 'admin.blocklist.list') return respond(200, { data: query.type ? state.blocks.filter((b) => b.type === query.type) : state.blocks, meta: { nextCursor: null } });
        if (operation === 'admin.blocklist.create') {
            const types = ['email', 'email_domain', 'ip', 'ip_range', 'card_fingerprint'];
            // Stored as the server stores it: trimmed, and lower-cased for emails and domains.
            const value = ['email', 'email_domain'].includes(body?.type) ? body?.value?.trim().toLowerCase() : body?.value?.trim();
            if (!types.includes(body?.type) || !value || !body?.reason?.trim() || state.blocks.some((b) => b.type === body.type && b.value === value)) {
                return caseFor('validation_failed');
            }
            const block = { id: Math.random().toString(36).slice(2, 8), type: body.type, value, reason: body.reason, expiresAt: body.expiresAt ?? null, createdAt: now, createdBy: ME };
            state.blocks.unshift(block);
            return respond(201, { data: block });
        }
        const index = state.blocks.findIndex((b) => b.id === params.id);
        if (index < 0) return caseFor('not_found');
        state.blocks.splice(index, 1);
        return respond(204, null);
    }
    return null;
}
