// Which headphones, told by the names an open mic gives (js/flight-take.js, headphonesNamed): only where one says it for certain, else the singer is asked.

import { assert, test } from './harness.js';
import { headphonesNamed } from '/js/flight-take.js';

const SAID = [
    // What the sound comes out of, as Chrome and Edge name it.
    ['bluetooth', { output: 'Default - Dana\u2019s AirPods Pro (Bluetooth)', mic: 'Default - MacBook Pro Microphone (Built-in)' }],
    ['bluetooth', { output: 'Default - WH-1000XM4 (Bluetooth)' }],
    ['bluetooth', { output: 'Default - Headset (WH-1000XM4 Hands-Free AG Audio)' }],
    ['wired', { output: 'Default - External Headphones (Built-in)', mic: 'Default - MacBook Pro Microphone (Built-in)' }],
    ['wired', { output: 'Default - Headphones (Realtek(R) Audio)' }],
    ['wired', { output: 'Default - Scarlett 2i2 USB (1235:8210)' }],
    ['wired', { output: 'External Headphones (Built-in)', mic: 'AirPods Pro' }], // the ears, before the mic
    // Where the way out is hidden (Safari, Firefox): the mic, when it's on the headphones.
    ['bluetooth', { mic: 'Dana\u2019s AirPods Pro' }],
    ['wired', { mic: 'Headset Microphone' }],
    // Android: every way in that's connected now.
    ['bluetooth', { mic: 'Default', android: ['Default', 'Speakerphone', 'Headset earpiece', 'Bluetooth headset'] }],
    ['wired', { mic: 'Default', android: ['Default', 'Speakerphone', 'Wired headset'] }],
    // Nothing says it for certain: asked.
    [null, {}],
    [null, { output: null, mic: '' }],
    [null, { mic: 'iPhone Microphone' }],
    [null, { mic: 'Micr\u00f3fono del iPhone' }],
    [null, { mic: 'WH-1000XM4' }],
    [null, { output: 'Default - Headphones (WH-1000XM4 Stereo)' }],
    [null, { output: 'Default - MacBook Pro Speakers (Built-in)', mic: 'AirPods Pro' }],
    [null, { output: 'Default - Speakers (Realtek(R) Audio)' }],
    [null, { output: 'Altavoces del MacBook Pro (Built-in)' }],
    [null, { mic: 'Blue Yeti USB (046d:0ab7)' }], // a wired mic, whatever is in their ears
    [null, { output: 'Default', mic: 'Default', android: ['Default', 'Speakerphone', 'Headset earpiece'] }],
];

test('Fly the Song: the kind of headphones is told only by a name that says it for certain', () => {
    for (const [kind, names] of SAID) {
        const told = headphonesNamed(names);
        assert(told === kind, `${JSON.stringify(names)}: ${told}, not ${kind}`);
    }
});
