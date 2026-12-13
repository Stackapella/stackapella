// Your chord again (docs/first-week-plan.md, change 2): the merge, the days it's offered, and the in-tune measure.
import { assert, test } from './harness.js';
import { centsFrom, chordAgainDue, compare, dayOne, measure, mergeChordAgain, resultOf } from '/js/chord-again.js';

test('chord again: two devices keep every date, the better result on the same date, the newest 14', () => {
    const a = [{ date: '2026-12-01', inTuneSeconds: 2.6, centsOff: 40 }, { date: '2026-12-02', inTuneSeconds: 3.1, centsOff: 30 }];
    const b = [{ date: '2026-12-02', inTuneSeconds: 3.8, centsOff: 22 }, { date: '2026-12-03', inTuneSeconds: 4.1, centsOff: 18 }];
    const merged = mergeChordAgain(a, b);
    assert(JSON.stringify(merged.map((e) => [e.date, e.inTuneSeconds])) === '[["2026-12-01",2.6],["2026-12-02",3.8],["2026-12-03",4.1]]', JSON.stringify(merged));
    const many = Array.from({ length: 20 }, (_, i) => ({ date: `2026-12-${String(i + 1).padStart(2, '0')}`, inTuneSeconds: 1, centsOff: 0 }));
    assert(mergeChordAgain(many, []).length === 14 && mergeChordAgain(many, [])[0].date === '2026-12-07', 'not the newest 14');
    assert(dayOne(merged).date === '2026-12-01', 'day one');
});

test('chord again: offered on days 2 to 7 only, with a found note, once a day', () => {
    const start = new Date(2026, 11, 1, 10).getTime();
    const on = (day) => new Date(2026, 11, day, 18).getTime();
    const progress = { startedAt: start, home: 57, chordAgain: [] };
    assert(!chordAgainDue(progress, on(1)), 'offered on day one');
    assert(chordAgainDue(progress, on(2)) && chordAgainDue(progress, on(7)), 'not offered on days 2 and 7');
    assert(!chordAgainDue(progress, on(8)), 'offered past day 7');
    assert(!chordAgainDue({ ...progress, home: null }, on(3)), 'offered without a found note');
    assert(!chordAgainDue({ ...progress, chordAgain: [{ date: '2026-12-03', inTuneSeconds: 2, centsOff: 0 }] }, on(3)), 'offered twice in a day');
});

test('chord again: in tune within 50 cents of your note in any octave; today against day one, never worse', () => {
    assert(centsFrom(69, 57) === 0 && Math.round(centsFrom(57.3, 57)) === 30 && Math.round(centsFrom(56.6, 57)) === 40, 'octave-folded cents');
    let state;
    for (let i = 0; i < 100; i++) state = measure(state, i < 70 ? 57.2 : 58, 0.05, 57); // 3.5 s in tune, 1.5 s a semitone off
    const result = resultOf(state, new Date(2026, 11, 3, 18).getTime());
    assert(result.inTuneSeconds === 3.5 && result.date === '2026-12-03', JSON.stringify(result));
    assert(measure(state, null, 0.05, 57) === state, 'a frame with no pitch changed the measure');
    assert(compare(result, { date: '2026-12-01', inTuneSeconds: 2.6 }) === 'up', 'up by 0.9');
    assert(compare(result, { date: '2026-12-01', inTuneSeconds: 3.3 }) === 'same', 'up by 0.2 is the same');
    assert(compare(result, { date: '2026-12-01', inTuneSeconds: 4.5 }) === 'same', 'worse said as worse');
    assert(compare(result, null) === 'first', 'no day one');
});

test('chord again: the skill line says the change in week one, against day one, and nothing outside it', async () => {
    const { chordChange } = await import('/js/components/skill-line.js');
    const list = [{ date: '2026-12-01', inTuneSeconds: 2.6, centsOff: 40 }, { date: '2026-12-03', inTuneSeconds: 4.1, centsOff: 18 }];
    assert(JSON.stringify(chordChange(list, true)) === '{"seconds":4.1,"first":2.6,"up":true}', JSON.stringify(chordChange(list, true)));
    assert(chordChange(list, false) === null, 'said outside week one');
    assert(chordChange(list.slice(0, 1), true) === null, 'day one alone compared with itself');
    assert(chordChange([list[0], { date: '2026-12-02', inTuneSeconds: 2.8, centsOff: 30 }], true).up === false, 'a small change said as up');
});

test('first harmony line: offered at one place a day, never once sung, only with the tune kept for Home', async () => {
    const { lineSung, offerAllowed, tuneKept } = await import('/js/harmony-line.js');
    const song = (parts) => ({ template: { id: 'michael-row' }, yourParts: parts });
    assert(tuneKept(song(['soprano'])) && !lineSung(song(['soprano'])), 'the tune kept, the line not sung');
    assert(lineSung(song(['soprano', 'alto'])), 'the line sung');
    assert(!tuneKept({ template: { id: 'amazing-grace' }, yourParts: ['soprano'] }), 'another song counted');
    assert(offerAllowed('home', { record: null, day: 'd', quiet: false }), 'no offer yet today');
    assert(offerAllowed('home', { record: { day: 'd', place: 'home' }, day: 'd', quiet: false }), 'its own place again today');
    assert(!offerAllowed('chord', { record: { day: 'd', place: 'home' }, day: 'd', quiet: false }), 'two places in a day');
    assert(offerAllowed('chord', { record: { day: 'yesterday', place: 'home' }, day: 'd', quiet: false }), 'yesterday\'s place kept today');
    assert(!offerAllowed('home', { sung: true, quiet: false }), 'offered once sung');
    assert(!offerAllowed('home', { quiet: true }), 'offered with the first song on');
});
