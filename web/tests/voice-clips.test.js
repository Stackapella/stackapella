// A human voice in the lessons (js/voice-clips.js): each clip an extra that decides for itself, and speech only in its language.
import { courseVoices, offeredVoices, voiceGone, voiceGroup, voiceSpeaks } from '/js/voice-clips.js';
import { assert, test } from './harness.js';

const clip = (slot, more = {}) => ({ slot, url: `/${slot}.m4a`, language: 'any', say: null, ...more });
const hold = clip('stackapella-course.hold');
const unit2 = clip('stackapella-course.unit-2', { language: 'en', say: 'Let\'s hold one note.' });
const lists = { 'stackapella-course': [hold, unit2], vibrato: [clip('vibrato.bloom')] };
const slots = (list) => list.map((c) => c.slot.split('.')[1]).join(' ');

test('voice clips: each decides for itself, in the step\'s order, and a missing one hides no other', () => {
    const offered = (named, more = {}) => slots(offeredVoices(named, { lists, lang: 'en', online: true, ...more }));
    assert(offered(['stackapella-course.unit-2', 'stackapella-course.hold']) === 'unit-2 hold', 'both');
    assert(offered(['stackapella-course.vowels', 'stackapella-course.hold', 'vibrato.bloom']) === 'hold bloom', 'the recorded ones');
    assert(offered(undefined) === '' && offered(['pop.slide']) === '', 'none named, none listed');
    assert(offered(['stackapella-course.hold'], { online: false }) === '', 'offline: as none');
    assert(offered(['stackapella-course.hold'], { lists: { 'stackapella-course': 'broken' } }) === '', 'a kept list that isn\'t one');
});

test('voice clips: speech only in its own language, singing in every one', () => {
    assert(voiceSpeaks(unit2, 'en') && !voiceSpeaks(unit2, 'es') && !voiceSpeaks(unit2, 'de'), 'English speech');
    assert(voiceSpeaks(hold, 'es') && voiceSpeaks(hold, 'en'), 'sung');
    assert(!voiceSpeaks({ say: 'Hi' }, 'en') && voiceSpeaks({}, 'es'), 'no language said: speech never, singing always');
    assert(slots(offeredVoices(['stackapella-course.unit-2', 'stackapella-course.hold'], { lists, lang: 'es', online: true })) === 'hold', 'Spanish hears the singing alone');
});

test('voice clips: one taken down goes only once this visit\'s list says so', () => {
    const without = { 'stackapella-course': [unit2] };
    assert(!voiceGone(hold, { lists: without, fresh: {} }), 'not asked yet');
    assert(voiceGone(hold, { lists: without, fresh: { 'stackapella-course': true } }), 'taken down');
    assert(!voiceGone(hold, { lists, fresh: { 'stackapella-course': true } }), 'still there');
});

test('voice clips: what they count as, and every slot a course names', () => {
    assert(['stackapella-course.hello', 'stackapella-course.song-low', 'stackapella-course.unit-8', 'vibrato.bloom'].map(voiceGroup).join(' ') === 'hello song unit demo', 'the groups');
    assert(courseVoices({ units: [{ lessons: [{ steps: [{ voice: ['a.b', 'a.c'] }, {}] }] }] }).join(' ') === 'a.b a.c' && !courseVoices(null).length, 'the slots');
});
