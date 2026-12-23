// The AI choir behind a flight (js/flight-choir.js): which choir fits it, and what the end card says of one.
import { askedFrom, behindThem, choirAskedFrom, choirKey, choirOffer, choirReady, choirRow, choirWait, flightOfChoir } from '/js/flight-choir.js';
import { assert, test } from './harness.js';

const template = { id: 'amazing-grace', version: 6 };
const request = (more) => ({ id: 'r1', templateId: 'amazing-grace', version: 6, status: 'ready', parts: [{ partKey: 'alto' }], keyShift: 0, seen: false, ...more });
const FREE = { plus: false, unit: 'songs', freeLeft: 1, monthLeft: 0, todayLeft: 5, minutesLeft: null };
const PLUS = { plus: true, unit: 'minutes', freeLeft: 0, monthLeft: 0, todayLeft: 5, minutesLeft: 41.6 };
const flight = { id: 'a part', template, shift: 0, minutes: 2.4, usable: true, able: true };
const row = (data, more = {}) => choirRow({ requests: [], voice: null, quota: FREE, ...data }, { ...flight, ...more });

test('flight choir: a key is asked for in the octave nearest the written one', () => {
    assert([-14, -12, -7, -6, 0, 5, 6, 12].map(choirKey).join() === '-2,0,5,-6,0,5,-6,0', [-14, -12, -7, -6, 0, 5, 6, 12].map(choirKey).join());
});

test('flight choir: one choir does for the same key in every octave, and for no other key, version or song', () => {
    const ready = (more, shift = 0) => choirReady({ requests: [request(more)] }, { template, shift });
    assert(ready({}) && ready({}, -12) && ready({ keyShift: -2 }, 10), 'an octave down, and two down is ten up');
    for (const other of [{ keyShift: 1 }, { version: 5 }, { templateId: 'silent-night' }, { parts: [] }, { status: 'rendering' }]) assert(!ready(other), JSON.stringify(other));
    assert(choirReady(null, { template, shift: 0 }) === null, 'nothing known');
});

test('flight choir: only what the server would make is offered', () => {
    const offer = (data, more = {}) => choirOffer({ requests: [], voice: null, quota: FREE, ...data }, { ...flight, ...more });
    const free = offer({});
    assert(free.from === 'flight' && free.free && free.left === 1, JSON.stringify(free));
    // The free one is the song just sung: never from a voice kept from another.
    assert(offer({ voice: {} }, { usable: false }) === null && offer({ voice: {} }).from === 'flight', 'free, with a voice');
    const plus = offer({ quota: PLUS, voice: {} }, { usable: false });
    assert(plus.from === 'voice' && !plus.free && plus.minutes === 2 && plus.left === 41, JSON.stringify(plus));
    assert(offer({ quota: PLUS }).from === 'flight' && offer({ quota: { ...PLUS, unit: 'songs', minutesLeft: null, monthLeft: 3 } }).left === 3, 'plus, no voice yet; plus by songs');
    for (const [data, more] of [[{}, { usable: false }], [{}, { able: false }], [{ quota: { ...FREE, freeLeft: 0 } }], [{ quota: { ...FREE, todayLeft: 0 } }], [{ quota: { ...PLUS, minutesLeft: 2.3 } }], [{ quota: { ...PLUS, unit: 'songs', monthLeft: 0 } }], [{ quota: null }]]) {
        assert(offer(data, more) === null, `offered: ${JSON.stringify([data, more])}`);
    }
});

test('flight choir: the end card offers one, says how it is coming on, and says a ready one until it is heard', () => {
    choirAskedFrom('mine', 'a part');
    choirAskedFrom('other', 'another part');
    assert(row({}).state === 'offer' && row({}, { usable: false }).state === 'none', 'an offer, or nothing at all');
    assert(choirRow(null, flight).state === 'none', 'nothing known');
    assert(row({ requests: [request({ status: 'rendering', parts: [] })] }).state === 'making', 'its own on the way');
    assert(row({ requests: [request({ id: 'other', status: 'queued', templateId: 'silent-night', parts: [] })] }).state === 'making', 'another flight\'s');
    assert(row({ requests: [request({ id: 'x', status: 'queued', templateId: 'silent-night', parts: [] })] }).state === 'none', 'one begun elsewhere: one at a time, and that page says so');
    const ready = row({ requests: [request()] });
    assert(ready.state === 'ready' && ready.here, JSON.stringify(ready));
    assert(row({ requests: [request({ seen: true })] }).state === 'none', 'heard: Watch has it');
    const elsewhere = row({ requests: [request({ id: 'other', keyShift: 3 })] });
    assert(elsewhere.state === 'ready' && !elsewhere.here, 'made for a flight in another key');
    assert(row({ requests: [request({ id: 'x', keyShift: 3 })] }).state === 'offer', 'made elsewhere, in another key: not this one\'s news');
});

test('flight choir: one that failed is said once, and the same recording is not sent again', () => {
    const failed = (more, flying) => row({ requests: [request({ id: 'mine', status: 'failed', parts: [], failure: 'clip_unusable', ...more })] }, flying);
    assert(failed().state === 'failed' && failed().offer === null, 'this flight, again');
    assert(failed({}, { id: 'a new flight' }).offer?.from === 'flight', 'a new flight may');
    assert(failed({ failure: 'render_failed' }).offer?.from === 'flight', 'not the recording\'s fault');
    assert(failed({ seen: true }).state === 'offer', 'said once');
});

test('flight choir: the wait is never promised short', () => {
    assert([2.4, 4.2, 8, 20].map(choirWait).join() === '3,3,5,11', [2.4, 4.2, 8, 20].map(choirWait).join());
});

test('flight choir: every part but the one they sang, and its notice opens the flight', () => {
    const voices = ['soprano', 'alto', 'bass'].map((partKey) => ({ partKey, samples: [partKey], sampleRate: 48000, offsetSeconds: 0.5 }));
    const behind = behindThem(voices, 'alto');
    assert(behind.map(({ samples }) => samples[0]).join() === 'soprano,bass' && behind.every(({ at, choir }) => at === 0.5 && choir), JSON.stringify(behind));
    choirAskedFrom('test-request', 'a part');
    assert(flightOfChoir({ id: 'test-request', templateId: 'amazing-grace' }) === '/fly-the-song?flown=a%20part&choir=amazing-grace', flightOfChoir({ id: 'test-request', templateId: 'amazing-grace' }));
    assert(flightOfChoir({ id: 'another', templateId: 'amazing-grace' }) === null, 'made elsewhere: its own page');
    assert(askedFrom('a part') && !askedFrom('no part'), 'which flight one was asked for from');
});
