// Song pieces, phase 2 (js/song-offer.js; docs/song-snippets-plan.md sections 2 and 3): when the offer shows, and where
// the detour lands.
import { detourTarget, songOfferFor } from '/js/song-offer.js';
import { assert, test } from './harness.js';

const lesson = { id: '2-vowels', steps: [{ kind: 'play' }, { kind: 'play', songPiece: true, exercise: { song: { template: 'michael-row', part: 'soprano', phrases: [0] } } }] };
const songs = [{ id: 'song-michael-row', template: 'michael-row', status: 'live' }];
const base = { lesson, results: { 1: { percent: 82 } }, progress: { courses: {} }, config: { songOffer: true }, songs, me: { id: 1 }, online: true, shownDay: null, now: Date.UTC(2026, 10, 29, 12) };

test('song offer: a song piece sung at 70% or better offers its song course, once a day, never on lesson 1', () => {
    const offer = songOfferFor(base);
    assert(offer && offer.courseId === 'song-michael-row' && offer.part === 'soprano' && !offer.guest, JSON.stringify(offer));
    assert(!songOfferFor({ ...base, results: { 1: { percent: 69 } } }), 'under 70%');
    assert(!songOfferFor({ ...base, results: {} }), 'skipped');
    assert(!songOfferFor({ ...base, config: { songOffer: false } }), 'the switch off');
    assert(!songOfferFor({ ...base, online: false }), 'offline');
    assert(!songOfferFor({ ...base, lesson: { ...lesson, id: '1-comfortable' } }), 'lesson 1');
    const today = new Date(base.now).toDateString();
    assert(!songOfferFor({ ...base, shownDay: today }), 'one a day');
    assert(songOfferFor({ ...base, shownDay: today, here: true }), 'but it stays on the lesson end that showed it');
    assert(!songOfferFor({ ...base, progress: { courses: { 'song-michael-row': { lessons: { 'song-michael-row-soprano-1': { stars: 2 } } } } } }), 'started there already');
    assert(!songOfferFor({ ...base, config: { songOffer: true, withheldSongs: ['michael-row'] } }), 'withheld here');
    assert(!songOfferFor({ ...base, songs: [{ ...songs[0], status: 'staff' }] }), "a staff-only course for a singer");
    assert(songOfferFor({ ...base, me: null }).guest, 'a guest: the account ask');
});

test('song offer: the detour lands on the step after the lesson that sings the same line, else the part first lesson', () => {
    const course = { id: 'song-michael-row', units: [
        { id: 'song-michael-row-alto', lessons: [{ id: 'song-michael-row-alto-1', steps: [{ kind: 'play', exercise: { song: { template: 'michael-row', part: 'alto', phrases: [0] } } }] }] },
        { id: 'song-michael-row-soprano', lessons: [
            { id: 'song-michael-row-soprano-1', steps: [{ kind: 'learn' }, { kind: 'try' }] },
            { id: 'song-michael-row-soprano-2', steps: [{ kind: 'play', exercise: { song: { template: 'michael-row', part: 'soprano', phrases: [0] } } }, { kind: 'play', exercise: { song: { template: 'michael-row', part: 'soprano', phrases: [1] } } }, { kind: 'play' }] },
        ] },
    ] };
    const at = detourTarget(course, { template: 'michael-row', part: 'soprano', phrases: [0] });
    assert(at.lessonId === 'song-michael-row-soprano-2' && at.step === 1 && at.line, JSON.stringify(at));
    const none = detourTarget(course, { template: 'michael-row', part: 'soprano', phrases: [0, 1] });
    assert(none.lessonId === 'song-michael-row-soprano-1' && none.step === 0 && !none.line, JSON.stringify(none));
    const last = detourTarget({ id: 'c', units: [{ id: 'c-soprano', lessons: [{ id: 'c-soprano-1', steps: [{ kind: 'play', exercise: { song: { template: 'x', part: 'soprano', phrases: [2] } } }] }] }] }, { template: 'x', part: 'soprano', phrases: [2] });
    assert(last.step === 0, 'a line on the lesson last step: that step');
});
