// Tomorrow's two phrases (js/two-phrases.js; docs/next-features-2026-11-29.md item 4): the pick, its words, and its day.
import { calendarLine, dayOf, keepTomorrow, phraseAddress, phrasesWords, pickPhrases, tomorrowFor } from '/js/two-phrases.js';
import { t } from '/js/i18n.js';
import { assert, test } from './harness.js';

// Four phrases of 16 beats at 60 bpm (16 seconds each).
const PHRASES = [0, 16, 32, 48].map((b) => ({ startBeat: b, endBeat: b + 16, startSeconds: b, endSeconds: b + 16 }));
const review = (percents) => percents.map((percent, index) => ({ index, percent, troubles: percent < 90 ? [{ note: 0, kind: 'flat' }] : [] }));

test('two phrases: the two weakest with trouble, in the song\'s order, with their minutes; none when it went well', () => {
    const pick = pickPhrases(review([95, 70, 92, 60]), PHRASES);
    assert(JSON.stringify(pick.phrases) === '[1,3]', JSON.stringify(pick.phrases));
    assert(pick.minutes === 3, `32 seconds sung about six times is about 3 minutes, got ${pick.minutes}`);
    assert(pickPhrases(review([95, 92, 98, 91]), PHRASES) === null, 'a take that went well');
    assert(JSON.stringify(pickPhrases(review([95, 92, 80, 91]), PHRASES).phrases) === '[2]', 'one weak phrase, one picked');
});

test('two phrases: kept for the next day on this device, gone after 7 days or once the part goes well', () => {
    localStorage.removeItem('stackapella.tomorrowPhrases');
    const day = Date.parse('2026-11-29T15:00:00');
    const pick = pickPhrases(review([95, 70, 92, 60]), PHRASES);
    keepTomorrow({ projectId: 'p1', title: 'Amazing Grace', partKey: 'alto', pick, at: day });
    assert(tomorrowFor('p1', day) === null, 'not the same day');
    assert(tomorrowFor('p1', day + 86400000)?.partKey === 'alto', 'the next day');
    assert(tomorrowFor('p1', day + 8 * 86400000) === null, 'gone after 7 days');
    assert(phraseAddress('p1', tomorrowFor('p1', day + 86400000)) === '/p/p1/sing?part=alto&phrase=1', 'Sing on the first of them');
    assert(calendarLine(day) === t('twoPhrases.calendar', { phrases: t('twoPhrases.phrases', { a: 2, b: 4 }), song: 'Amazing Grace' }), calendarLine(day));
    assert(calendarLine(day + 86400000) === '', 'the calendar names only today\'s');
    keepTomorrow({ projectId: 'p1', title: 'Amazing Grace', partKey: 'alto', pick: null, at: day + 3600000 });
    assert(tomorrowFor('p1', day + 86400000) === null, 'dropped once the part went well');
    assert(dayOf(day) === '2026-11-29');
    localStorage.removeItem('stackapella.tomorrowPhrases');
});

test('two phrases: named as Sing numbers them, "phrase 3" or "phrases 2 and 4"', () => {
    assert(phrasesWords([2]) === t('twoPhrases.phrase', { n: 3 }), phrasesWords([2]));
    assert(phrasesWords([1, 3]) === t('twoPhrases.phrases', { a: 2, b: 4 }), phrasesWords([1, 3]));
});
