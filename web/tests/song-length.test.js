// How long a song is, said the same on every page (js/bars.js, clock): the shared list the server's own rule is held to
// (server/tests/Feature/Site/SongLengthTest.php), and the part pages' player (js/embed/lane.js), which counted its last
// note's ring, and in a round only its own part.
import { mount } from '/js/embed/lane.js';
import { courseFrom } from '/js/kite-game.js';
import { clock } from '/js/bars.js';
import { lengthBeats } from '/js/templates.js';
import { formatTime } from '/js/theme.js';
import { assert, test } from './harness.js';

test('song length: the words are the shared list\'s, and the app\'s are the same ones', async () => {
    const { lengths } = await (await fetch('/tests/fixtures/song-lengths.json')).json();
    assert(lengths.length > 3, 'the list');
    for (const { song, beats, tempo, says } of lengths) {
        for (const seconds of [(beats * 60) / tempo, beats * (60 / tempo)]) assert(clock(seconds) === says && formatTime(seconds) === says, `${song}: ${clock(seconds)}, not ${says}`);
    }
    assert(clock(undefined) === '0:00' && clock(-1) === '0:00', 'nothing yet is 0:00');
});

test('song length: every part\'s player and the game say the whole song\'s, a round\'s first voice too', async () => {
    for (const slug of ['amazing-grace', 'are-you-sleeping']) {
        const template = await (await fetch(`/templates/${slug}.json`)).json();
        const seconds = (lengthBeats(template) * 60) / template.tempo;
        const course = courseFrom(template);
        assert(formatTime((course.whole ?? course.beats) * course.secondsPerBeat) === clock(seconds), `${slug}: the game`);
        for (const { key } of template.parts) {
            const el = document.createElement('div');
            document.body.append(el);
            const lane = mount(el, { song: { slug, part: key, url: `/templates/${slug}.json` }, muted: true });
            let told = null;
            lane.on('time', (at) => (told = at));
            await lane.template();
            el.remove();
            assert(clock(lane.duration()) === clock(seconds), `${slug}, ${key}: ${clock(lane.duration())}, not ${clock(seconds)}`);
            assert(told && clock(told.duration) === clock(seconds) && told.seconds <= told.duration, `${slug}, ${key}: what the page is told`);
        }
    }
});
