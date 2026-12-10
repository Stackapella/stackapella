// Sheet music in pages (js/score-pages.js): whole systems a page, broken where a phrase ends, turning as the last note before
// the next page sounds.
import { pageForNote, pageOfSystem, pagesOf, phraseBreaks, phraseEnds, spansOf } from '/js/score-pages.js';
import { assert, test } from './harness.js';

// Eight systems of two bars (8 beats) each, 100 px tall; phrases end every 16 beats (every two systems).
const spans = Array.from({ length: 8 }, (_, i) => ({ from: i * 8, to: i * 8 + 8 }));
const heights = spans.map(() => 100);
const ends = [16, 32, 48, 64];

test('score pages: as many whole systems as fit, ending where a phrase ends', () => {
    assert(JSON.stringify(pagesOf({ heights, room: 450, spans, ends })) === '[[0,3],[4,7]]', 'four fit, and a phrase ends after the fourth');
    // Three fit, but a phrase ends after the second: the page ends there, never mid-phrase.
    assert(JSON.stringify(pagesOf({ heights, room: 320, spans, ends })) === '[[0,1],[2,3],[4,5],[6,7]]', JSON.stringify(pagesOf({ heights, room: 320, spans, ends })));
    // No phrase ends in the room: as full as it can be.
    assert(JSON.stringify(pagesOf({ heights, room: 320, spans, ends: [64] })) === '[[0,2],[3,5],[6,7]]', JSON.stringify(pagesOf({ heights, room: 320, spans, ends: [64] })));
    // A system taller than the room is a page of its own; everything fits: one page.
    assert(JSON.stringify(pagesOf({ heights: [500, 100], room: 300, spans: spans.slice(0, 2), ends })) === '[[0,0],[1,1]]', 'too tall: alone');
    assert(JSON.stringify(pagesOf({ heights, room: 2000, spans, ends })) === '[[0,7]]', 'all on one');
    assert(JSON.stringify(pagesOf({ heights: [], room: 300 })) === '[]', 'nothing');
});

test("score pages: a phrase's end needn't meet the system's last note exactly (a rest, a pickup)", () => {
    const loose = [{ from: 0, to: 7 }, { from: 8.5, to: 16 }, { from: 16, to: 24 }];
    assert(JSON.stringify(pagesOf({ heights: [100, 100, 100], room: 250, spans: loose, ends: [8] })) === '[[0,0],[1,2]]', 'the end at 8, between 7 and 8.5');
});

test('score pages: the page turns as its last note before the next page sounds, not before', () => {
    const pages = [[0, 3], [4, 7]];
    assert(pageOfSystem(pages, 5) === 1 && pageOfSystem(pages, 0) === 0, 'by system');
    assert(pageForNote(pages, spans, 2, { beat: 20, length: 2 }) === 0, 'mid-page');
    assert(pageForNote(pages, spans, 3, { beat: 28, length: 2 }) === 0, "the last system, not its last note");
    assert(pageForNote(pages, spans, 3, { beat: 30, length: 2 }) === 1, 'its last note: the next page');
    assert(pageForNote(pages, spans, 7, { beat: 62, length: 2 }) === 1, 'the last page stays');
});

test("score pages: phrase ends from a song's sections", () => {
    const t = { sections: [{ phrases: [[0, 12], [12, 24]] }, { phrases: [[24, 36]] }] };
    assert(JSON.stringify(phraseEnds(t)) === '[12,24,36]' && phraseEnds(null).length === 0, JSON.stringify(phraseEnds(t)));
    // No sections (a song page's score): the tune's breaths, each before its note, the one before the first note aside.
    const notes = [{ beat: 0, length: 1, br: true }, { beat: 1, length: 11 }, { beat: 12, length: 1, br: true }, { beat: 13, length: 2 }];
    const song = { parts: [{ key: 'alto', guide: { notes: [{ beat: 3, length: 1, br: true }] } }, { key: 'soprano', melody: true, guide: { notes } }] };
    assert(JSON.stringify(phraseEnds(song)) === '[12]', JSON.stringify(phraseEnds(song)));
});

test("score pages: how many systems end on a phrase's end (a phone's card picks its bars a system by it)", () => {
    assert(phraseBreaks(spans, ends) === 3, 'every second system, the last aside');
    // Three bars of 4 beats a system against four-bar phrases: only bar 12 meets.
    const threes = Array.from({ length: 5 }, (_, i) => ({ from: i * 12, to: i * 12 + 12 }));
    assert(phraseBreaks(threes, [16, 32, 48, 64]) === 1, String(phraseBreaks(threes, [16, 32, 48, 64])));
    assert(phraseBreaks([{ from: 0, to: 8 }], ends) === 0, 'one system: none');
});

test("score pages: a system's span, a tie carried over from the one before aside, ending where the next begins", () => {
    const system = (beats) => {
        const el = document.createElement('div');
        el.innerHTML = beats.map(([beat, length]) => `<i data-beat="${beat}" data-length="${length}"></i>`).join('');
        return el;
    };
    // The note at 6 (four beats) is tied over into the second system, where it's drawn again with its first beat.
    const spans = spansOf([system([[0, 2], [2, 4], [6, 4]]), system([[6, 4], [10, 2], [12, 4]]), system([[16, 4]]), system([])]);
    assert(JSON.stringify(spans) === '[{"from":0,"to":10},{"from":10,"to":16},{"from":16,"to":20},null]', JSON.stringify(spans));
});
