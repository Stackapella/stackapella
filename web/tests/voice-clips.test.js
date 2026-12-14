// A human voice in the lessons (js/voice-clips.js): each clip an extra that decides for itself, and speech only in its language.
import { chooseVoices, clipInTime, courseVoices, firstLine, keepPlayed, linePlayed, offeredVoices, voiceFits, voiceGone, voiceGroup, voiceSpeaks } from '/js/voice-clips.js';
import { local } from '/js/storage.js';
import { prefs } from '/js/stores/prefs.js';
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
    assert(['stackapella-course.hello', 'stackapella-course.song-low', 'stackapella-course.back-2', 'stackapella-course.unit-8', 'vibrato.bloom'].map(voiceGroup).join(' ') === 'hello song back unit demo', 'the groups');
    assert(voiceGroup('stackapella-course.lesson1-end') === 'unit', 'lesson 1\'s end line counts as a lesson\'s line, not a demo');
    assert(courseVoices({ units: [{ lessons: [{ steps: [{ voice: ['a.b', 'a.c'] }, {}] }] }] }).join(' ') === 'a.b a.c' && !courseVoices(null).length, 'the slots');
});

test('voice clips: a line about the parts you have sung is only for someone who has', () => {
    const fits = (name, ...sung) => voiceFits(`stackapella-course.${name}`, sung);
    assert(fits('song-harmony', 'held') && !fits('song-harmony') && !voiceFits('stackapella-course.song-harmony', null), 'harmony: the note held');
    assert(fits('song-tune', 'held') && !fits('song-tune', 'low'), 'the tune: over your own note');
    assert(fits('song-high', 'held', 'tune', 'low') && !fits('song-high', 'held', 'tune'), 'the high part: the last of four');
    assert(fits('song-done', 'held', 'tune', 'low', 'high') && !fits('song-done', 'held', 'tune', 'low'), 'all four: only once they are');
    assert(fits('song-low') && fits('unit-2') && fits('hold'), 'any other: everyone');
});

test('voice clips: a line plays by itself once ever on a device, and a demonstration with words in it never does', () => {
    const kept = local.get('stackapella.linesPlayed');
    try {
        local.remove('stackapella.linesPlayed');
        const demo = clip('stackapella-course.hold', { language: 'en', say: 'Sliding up: ooo.' });
        const line = clip('stackapella-course.unit-2', { language: 'en', say: 'A steady note.' });
        assert(firstLine([demo, line])?.slot === line.slot && firstLine([demo, hold]) === null, 'the line, not the demonstration');
        keepPlayed(line.slot);
        keepPlayed(line.slot);
        assert(linePlayed(line.slot) && firstLine([demo, line]) === null, 'played: it waits for a tap');
        assert(JSON.parse(local.get('stackapella.linesPlayed')).length === 1, 'kept once');
        local.set('stackapella.linesPlayed', 'broken');
        assert(firstLine([line])?.slot === line.slot, 'nothing readable: as never played');
    } finally {
        if (kept) local.set('stackapella.linesPlayed', kept);
        else local.remove('stackapella.linesPlayed');
    }
});

test('voice clips: spoken lines are on unless turned off, from Settings or a line itself', () => {
    const was = prefs.voices;
    try {
        assert(prefs.voices !== false, 'on by default');
        chooseVoices(false, 'row');
        assert(prefs.voices === false, 'Turn off voices');
        chooseVoices(true, 'settings');
        assert(prefs.voices === true, 'on again in Settings');
    } finally {
        prefs.voices = was;
    }
});

test('voice clips: a round\'s clip that won\'t load gives way to its notes at once, with nothing thrown', async () => {
    // A file that isn't sound (one that's there, so no 404 is logged): its notes play instead.
    assert((await clipInTime('/tests/harness.js', 'round')) === null, 'a clip that won\'t play gives way to its notes');
});
