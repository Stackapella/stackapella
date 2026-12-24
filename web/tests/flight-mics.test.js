// Fly the Song's mics (js/flight-mics.js): one is told, never offered; two are a choice; the browser's copies of one aren't mics.
import { micsHere } from '/js/flight-mics.js';
import { assert, test } from './harness.js';

const mic = (deviceId, label, groupId = deviceId, over = {}) => ({ deviceId, groupId, label, systemDefault: false, ...over });
const names = ({ mics }) => mics.map(({ label }) => label).join(', ');

test('flight mics: before one was allowed the browser gives no names, and nothing is told', () => {
    for (const choices of [[], [mic('', '')], [mic('a', 'Microphone'), mic('b', 'Microphone')]]) {
        const here = micsHere(choices, { chosen: ['a'] });
        assert(here.mics.length === 0 && here.using === null, JSON.stringify(here));
    }
});

test('flight mics: one is no choice, two are, and the one used is the open one, else the last, the default, the first', () => {
    const one = micsHere([mic('a', 'Laptop Mic')]);
    assert(one.mics.length === 1 && one.using.label === 'Laptop Mic', JSON.stringify(one));
    const two = [mic('a', 'Laptop Mic'), mic('b', 'USB Studio Microphone', 'g2', { systemDefault: true })];
    assert(names(micsHere(two)) === 'Laptop Mic, USB Studio Microphone', names(micsHere(two)));
    assert(micsHere(two, { chosen: [null, 'a', 'b'] }).using.deviceId === 'a', 'the first of those to go by');
    assert(micsHere(two, { chosen: ['gone', 'a'] }).using.deviceId === 'a', 'one taken away is passed over');
    assert(micsHere(two, { chosen: ['gone'] }).using.deviceId === 'b', 'else the default');
    assert(micsHere([two[0], mic('c', 'Other')]).using.deviceId === 'a', 'else the first');
});

test("flight mics: Chrome's Default and Communications copies are not mics", async () => {
    const { audio, micChoices } = await import('/js/audio.js');
    const before = audio.mics;
    try {
        const laptop = { deviceId: 'mic-1', groupId: 'g1', label: 'Laptop Mic' };
        const copies = [{ deviceId: 'default', groupId: 'g1', label: 'Default - Laptop Mic' }, { deviceId: 'communications', groupId: 'g1', label: 'Communications - Laptop Mic' }];
        audio.mics = [...copies, laptop];
        assert(names(micsHere(micChoices())) === 'Laptop Mic', `one, under its own name: ${names(micsHere(micChoices()))}`);
        audio.mics = [...copies, laptop, { deviceId: 'mic-2', groupId: 'g2', label: 'USB Studio Microphone' }];
        assert(names(micsHere(micChoices())) === 'Laptop Mic, USB Studio Microphone', names(micsHere(micChoices())));
    } finally {
        audio.mics = before;
    }
});

test('flight mics: a phone that lists its own mic several times has one; a headset beside it is a second', () => {
    const iphone = [mic('a', 'iPhone Microphone'), mic('b', 'Micrófono del iPhone')];
    assert(micsHere(iphone, { device: 'apple' }).mics.length === 1, 'an iPhone');
    assert(micsHere(iphone, { device: 'apple', chosen: ['b'] }).using.deviceId === 'b', 'the open one stays the one');
    assert(names(micsHere([...iphone, mic('c', "Sam's Jabra")], { device: 'apple' })) === "iPhone Microphone, Sam's Jabra", 'and a headset, whatever its name');
    const android = [mic('default', 'Default', '', { systemDefault: true }), mic('b', 'Speakerphone'), mic('c', 'Headset earpiece')];
    const own = micsHere(android, { device: 'android', chosen: ['b'] });
    assert(own.mics.length === 1 && own.using.deviceId === 'b' && own.using.plain, `an Android: ${JSON.stringify(own)}`);
    const headset = micsHere([...android, mic('d', 'Bluetooth headset')], { device: 'android', chosen: ['d'] });
    assert(headset.mics.length === 2 && headset.using.label === 'Bluetooth headset' && !headset.using.plain, JSON.stringify(headset));
    assert(micsHere(iphone).mics.length === 2, 'on a computer two names are two mics');
    assert(micsHere([mic('a', 'Mic', 'g'), mic('b', 'Mic', 'g')]).mics.length === 1, 'but one name in one group is one');
});
