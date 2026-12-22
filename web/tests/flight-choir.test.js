// The AI choir behind a flight (js/flight-choir.js): which choir fits it, and what's offered when none does.
import { behindThem, choirAskedFrom, choirKey, choirOffer, flightOfChoir } from '/js/flight-choir.js';
import { assert, test } from './harness.js';

const template = { id: 'amazing-grace', version: 6 };
const request = (more) => ({ id: 'r1', templateId: 'amazing-grace', version: 6, status: 'ready', parts: [{ partKey: 'alto' }], keyShift: 0, ...more });
const offer = (data, shift = 0) => choirOffer({ requests: [], voice: null, checkNeeded: false, quota: { unit: 'minutes', minutesLeft: 41.6 }, ...data }, { template, shift, minutes: 2.4 });

test('flight choir: a key is asked for in the octave nearest the written one', () => {
    assert([-14, -12, -7, -6, 0, 5, 6, 12].map(choirKey).join() === '-2,0,5,-6,0,5,-6,0', [-14, -12, -7, -6, 0, 5, 6, 12].map(choirKey).join());
});

test('flight choir: one choir does for the same key in every octave, and for no other key, version or song', () => {
    assert(offer({ requests: [request()] }).state === 'ready' && offer({ requests: [request()] }, -12).state === 'ready', 'an octave down');
    assert(offer({ requests: [request({ keyShift: -2 })] }, 10).state === 'ready', 'two down is ten up');
    for (const other of [{ keyShift: 1 }, { version: 5 }, { templateId: 'silent-night' }, { parts: [] }]) assert(offer({ requests: [request(other)] }).state === 'start', JSON.stringify(other));
});

test('flight choir: what is offered when there is none', () => {
    assert(offer({ requests: [request({ status: 'rendering', parts: [] })] }).state === 'making', 'its own on the way');
    assert(offer({ requests: [request({ status: 'queued', templateId: 'silent-night', parts: [] })] }).state === 'busy', 'one at a time');
    const voice = {};
    const make = offer({ voice });
    assert(make.state === 'make' && make.minutes === 2 && make.left === 41, JSON.stringify(make));
    for (const no of [{}, { voice, checkNeeded: true }, { voice, quota: { unit: 'minutes', minutesLeft: 2 } }, { voice, quota: { unit: 'songs', freeLeft: 0 } }]) assert(offer(no).state === 'start', JSON.stringify(no));
    assert(choirOffer(null, { template, shift: 0, minutes: 2.4 }).state === 'start', 'nothing known');
});

test('flight choir: every part but the one they sang, and its notice opens the flight', () => {
    const voices = ['soprano', 'alto', 'bass'].map((partKey) => ({ partKey, samples: [partKey], sampleRate: 48000, offsetSeconds: 0.5 }));
    const behind = behindThem(voices, 'alto');
    assert(behind.map(({ samples }) => samples[0]).join() === 'soprano,bass' && behind.every(({ at, choir }) => at === 0.5 && choir), JSON.stringify(behind));
    choirAskedFrom('test-request', 'a part');
    assert(flightOfChoir({ id: 'test-request', templateId: 'amazing-grace' }) === '/fly-the-song?flown=a%20part&choir=amazing-grace', flightOfChoir({ id: 'test-request', templateId: 'amazing-grace' }));
    assert(flightOfChoir({ id: 'another', templateId: 'amazing-grace' }) === null, 'made elsewhere: its own page');
});
