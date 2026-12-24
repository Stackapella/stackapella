// "Play the verse" on Fly the Song's page (js/public/fly-verse.js): the notes in time, the line of words being sung, the place of the plane on
// the drawn tune, and the button that starts and stops it all.
import { heights, lineAt, mountVerse, notesOf } from '/js/public/fly-verse.js';
import { assert, test } from './harness.js';

const VERSE = { tempo: 60, beats: 8, lines: [0, 4], in: 10, beat: 10, parts: [[[0, 1, 60], [1, 3, 62], [4, 4, 60]], [[1, 3, 55]]] };

function drawn() {
    const box = document.createElement('div');
    box.innerHTML = `<section data-fly-verse='${JSON.stringify(VERSE)}'><button data-verse-play data-stop="Stop" data-again="Again" hidden><span data-verse-word>Play</span></button>
        <div data-verse-scroll style="width:50px;overflow-x:auto"><div style="width:100px"><ol><li data-verse-line>one</li><li data-verse-line>two</li></ol>
        <svg viewBox="0 0 100 40" width="100" height="40"><rect width="0" height="40" data-verse-flown /><path d="M0 30H10C15 30 15 10 20 10H100" data-verse-path /><g data-verse-plane transform="translate(5 30)"></g></svg></div></div></section>`;
    document.body.append(box);
    const find = (name) => box.querySelector(`[data-verse-${name}]`);
    return { box, section: box.firstElementChild, button: find('play'), word: find('word'), plane: find('plane'), path: find('path'), flown: find('flown'), scroll: find('scroll'), lines: [...box.querySelectorAll('[data-verse-line]')] };
}

test('the verse: every note is at its own time, the tune over the parts under it', () => {
    const notes = notesOf({ ...VERSE, tempo: 120 });
    assert(notes.length === 4, 'every note of every part');
    assert(notes[1].at === 0.5 && notes[2].at === 2, 'beats become seconds by the song\'s own tempo');
    assert(notes[1].long > 1.3 && notes[1].long < 1.5, 'and a note ends just before the next');
    assert(notes[0].level > 2 * notes[3].level, 'the tune is what\'s heard first');
});

test('the verse: the line of words is the one its beat is in', () => {
    assert(lineAt([0, 12, 24], 0) === 0 && lineAt([0, 12, 24], 11.9) === 0, 'the first until the second begins');
    assert(lineAt([0, 12, 24], 12) === 1 && lineAt([0, 12, 24], 40) === 2, 'then the next, and the last to the end');
    assert(lineAt([0, 12, 24], -1) === 0, 'and the first while the plane comes to it');
});

test('the verse: the plane is on the drawn line at every place across it, back again too', () => {
    const { box, path } = drawn();
    try {
        const at = heights(path, 100, 1);
        assert(Math.abs(at(0).y - 30) < 0.01 && Math.abs(at(9).y - 30) < 0.01 && Math.abs(at(9).lean) < 0.01, 'level through a held note');
        assert(Math.abs(at(15).y - 20) < 0.7 && at(15).lean < -30, 'nose up as it climbs');
        assert(Math.abs(at(60).y - 10) < 0.01 && Math.abs(at(5).y - 30) < 0.01, 'and found again from the start');
        assert(Math.abs(at(400).y - 10) < 0.01, 'never past its end');
    } finally {
        box.remove();
    }
});

test('the verse: a tap starts it, a second stops it, and all is as it was', () => {
    const { box, section, button, word, plane, flown, lines } = drawn();
    let started = 0;
    try {
        mountVerse(section, { onStart: () => { started += 1; } });
        assert(!button.hidden && word.textContent === 'Play' && started === 0, 'offered, and silent until asked');
        button.click();
        assert(started === 1 && word.textContent === 'Stop' && button.hasAttribute('data-on'), 'started, and whatever else plays is told');
        assert(section.hasAttribute('data-now') && lines[0].hasAttribute('data-now') && !lines[1].hasAttribute('data-now'), 'the first line is lit');
        button.click();
        assert(word.textContent === 'Play' && !button.hasAttribute('data-on') && !section.hasAttribute('data-now') && !lines[0].hasAttribute('data-now'), 'stopped');
        assert(plane.getAttribute('transform') === 'translate(5 30)' && flown.getAttribute('width') === '0', 'the plane is back at the start');
    } finally {
        box.remove();
    }
});

test('the verse: the film starting stops it', () => {
    const { box, section, word } = drawn();
    try {
        const verse = mountVerse(section);
        verse.stop(); // nothing is playing: nothing happens
        section.querySelector('button').click();
        verse.stop();
        assert(word.textContent === 'Play', 'silent again');
    } finally {
        box.remove();
    }
});
