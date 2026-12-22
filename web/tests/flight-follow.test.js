// A shared flight's page (js/public/flight-follow.js): a smooth clock from an <audio> element's coarse one, and rings as they were kept.
import { asKept, follow } from '/js/public/flight-follow.js';
import { assert, close, test } from './harness.js';

/** The element's clock, new every `grain` seconds, read 60 times a second. */
function run({ grain, seconds, from = 0 }) {
    const clock = follow();
    const out = [];
    for (let t = 0; t < seconds; t += 1 / 60) out.push({ t, at: clock.at(100 + t, from + Math.floor(t / grain) * grain) });
    return out;
}

test('flight page: the plane\'s clock runs evenly between an audio element\'s answers', () => {
    const shown = run({ grain: 0.2, seconds: 6 });
    const late = shown.slice(120);
    late.slice(1).forEach(({ at }, i) => {
        const moved = at - late[i].at;
        assert(moved >= 0 && moved < 0.03, `an even step: ${moved}`);
    });
    late.forEach(({ t, at }) => close(at, t, 0.05, 'with the sound'));
});

test('flight page: the clock stands still when the sound does, and goes on from there', () => {
    const clock = follow();
    let at = 0;
    for (let t = 0; t < 1; t += 1 / 60) at = clock.at(t, t);
    for (let t = 1; t < 3; t += 1 / 60) at = clock.at(t, 1);
    assert(at < 1.4, `no flying on in silence: ${at}`);
    for (let t = 3; t < 4; t += 1 / 60) at = clock.at(t, t - 2);
    close(at, 2, 0.05, 'the sound went on');
});

test('flight page: started over, the clock starts over', () => {
    const clock = follow();
    for (let t = 0; t < 2; t += 1 / 60) clock.at(t, t);
    clock.forget();
    close(clock.at(5, 0), 0, 0.001, 'from the top');
});

test('flight page: a ring flown past is as the share says, one ahead is still ahead', () => {
    const state = { rings: [{ state: 'missed' }, { state: 'through' }, { state: 'ahead' }], forks: [{ state: 'missed' }] };
    asKept(state, { rings: 'cmc', forks: null });
    assert(state.rings.map((r) => r.state).join() === 'through,missed,ahead' && state.forks[0].state === 'missed', JSON.stringify(state));
});
