// The mics Fly the Song tells of (Hillel, 2026-12-23: "There's only one microphone ... just one device to drop doesn't make sense ... just show which microphone we're
// using"): the real ones, each once. A choice only when there are two. Pure: no page, no mic.
//
//   micsHere(micChoices(), { chosen, device })    { mics, using }

// An Android phone lists its own mic by what it's used for ("Speakerphone", "Headset earpiece", "Default"), and never by a name of its own: only what's plainly plugged in or paired counts beside it.
const PLUGGED = /bluetooth|\bbt\b|wired|usb|airpods|buds|headset(?! earpiece)|headphones|external/i;
// An iPhone or iPad says so in its own mic's name, in every language; it may list more than one for one phone.
const APPLE = /iphone|ipad/i;

/** Whether the browser gave its name: the engine says "Microphone" of one it doesn't (web/engine/engine.js, listMics), and a name like that tells nobody anything. */
export const isNamed = ({ label }) => !!label && label !== 'Microphone'; // i18n-ignore: the engine's word

/** Whether it's the phone's own, however it's called. When in doubt it is: a second mic that isn't there is never offered. */
const isOwn = (mic, device) => (device === 'android' ? !PLUGGED.test(mic.label) : device === 'apple' && APPLE.test(mic.label));

/**
 * `choices`: the browser's mics without its copies (micChoices, audio.js). `chosen`: the ones to go by, the likeliest first, by their ids (the open one, the last one, the one kept).
 * `device`: 'apple' or 'android' on a phone or tablet, else null. `mics`: the ones to choose from. `using`: the one a flight is sung into, or null while the browser gives no
 * names, before it's been allowed. `plain`: a phone's own mic whose name says nothing to anyone.
 */
export function micsHere(choices, { chosen = [], device = null } = {}) {
    const first = chosen.find((id) => id && choices.some((mic) => mic.deviceId === id)) ?? null;
    const named = choices.filter(isNamed);
    const best = (some) => some.find((mic) => mic.deviceId === first) ?? some.find((mic) => mic.systemDefault) ?? some[0];
    const same = (a, b) => a === b || (isOwn(a, device) && isOwn(b, device)) || (a.label === b.label && !!a.groupId && a.groupId === b.groupId);
    const mics = named
        .filter((mic) => mic === best(named.filter((other) => same(mic, other))))
        .map((mic) => ({ ...mic, plain: device === 'android' && isOwn(mic, device) }));
    return { mics, using: best(mics) ?? null };
}
