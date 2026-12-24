// A new flight starts on the note they hum; nothing that's kept or shared ever moves with it (Hillel's starting note, 2026-12-23). fixtures/flights/keys.json is
// what the release before it made of each flight's kept shift and octave.
import { choirKey } from '/js/flight-choir.js';
import { keysOf } from './flight-keys.js';
import { assert, test } from './harness.js';

const read = (name) => fetch(`/tests/fixtures/flights/${name}.json`).then((r) => r.json());

test('flight keys: a kept take, a shared flight, a friend\'s part beside it and its choir have the notes they had', async () => {
    const [flown, kept] = await Promise.all([read('flown'), read('keys')]);
    const now = keysOf(flown, choirKey);
    assert(Object.keys(kept).length === 90 && Object.keys(now).length === 90, 'six flights, five keys, three octaves');
    for (const [name, was] of Object.entries(kept)) assert(JSON.stringify(now[name]) === JSON.stringify(was), `${name}: ${JSON.stringify(now[name])} for ${JSON.stringify(was)}`);
});
