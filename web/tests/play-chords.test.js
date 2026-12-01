// Easy chords for Play along (js/play-chords.js): strong beats only, no slash basses, triads with V7 kept, repeats merged.
import { easyChord, simplifyChords, strongBeats } from '/js/play-chords.js';
import { assert, test } from './harness.js';

const c = (beat, root, quality = 'maj', bass = null) => ({ beat, root, quality, bass });
const names = (list) => list.map((x) => `${x.beat}:${x.root}${x.quality === 'maj' ? '' : x.quality}${x.bass === null ? '' : '/' + x.bass}`).join(' ');

test('play chords: a 4/4 bar changes on beats 1 and 3, 3/4 and 6/8 bars on their first, after a pickup', () => {
    assert(strongBeats({ timeSignature: '4/4' }, 8).join() === '0,2,4,6', strongBeats({ timeSignature: '4/4' }, 8).join());
    assert(strongBeats({ timeSignature: '3/4' }, 9).join() === '0,3,6', strongBeats({ timeSignature: '3/4' }, 9).join());
    assert(strongBeats({ timeSignature: '6/8' }, 6).join() === '0,2,4', 'six-eight counts dotted quarters, one change a bar');
    assert(strongBeats({ timeSignature: '3/4', pickupBeats: 1 }, 7).join() === '0,1,4', 'the pickup is its own short bar');
});

test('play chords: passing chords go, a weak-beat change moves to the next strong beat, repeats merge', () => {
    const song = { key: 'G', timeSignature: '4/4' };
    // G, a passing D on beat 2, C on beat 3 and Am on beat 4 (passing), then G again.
    const easy = simplifyChords(song, { chords: [c(0, 7), c(1, 2), c(2, 0), c(3, 9, 'min'), c(4, 7), c(6, 7)] });
    assert(names(easy) === '0:7 2:0 4:7', names(easy));
    // A change on beat 2 of the bar is heard from beat 3.
    const late = simplifyChords(song, { chords: [c(0, 7), c(1, 0)] });
    assert(names(late) === '0:7 2:0', names(late));
    assert(simplifyChords(song, { chords: [] }).length === 0 && simplifyChords({ key: 'G' }).length === 0, 'no chords, no Easy chords');
});

test('play chords: slash basses drop, colours become triads, and a dominant seventh stays only on the key\'s fifth', () => {
    const inG = 7;
    assert(names([easyChord(c(0, 7, 'maj', 11), inG)]) === '0:7', 'G/B is G');
    assert(easyChord(c(0, 0, 'maj7'), inG).quality === 'maj' && easyChord(c(0, 0, 'add9'), inG).quality === 'maj' && easyChord(c(0, 2, 'sus4'), inG).quality === 'maj' && easyChord(c(0, 7, 'aug'), inG).quality === 'maj', 'colours to major');
    assert(easyChord(c(0, 9, 'min7'), inG).quality === 'min' && easyChord(c(0, 4, 'min6'), inG).quality === 'min', 'minor colours to minor');
    assert(easyChord(c(0, 6, 'hdim7'), inG).quality === 'dim' && easyChord(c(0, 1, 'dim7'), inG).quality === 'dim', 'diminished stays diminished');
    assert(easyChord(c(0, 2, 'dom7'), inG).quality === 'dom7', 'D7 in G: V7 kept');
    assert(easyChord(c(0, 9, 'dom7'), inG).quality === 'maj', 'A7 in G (a secondary dominant): A');
    assert(easyChord(c(0, 4, 'dom7'), 9).quality === 'dom7', 'E7 in A minor: V7 kept');
    // Through simplifyChords: D/F# then D7 on the same strong beats merge only when the same chord.
    const easy = simplifyChords({ key: 'G', timeSignature: '3/4' }, { chords: [c(0, 7), c(3, 2, 'maj', 6), c(6, 2, 'dom7'), c(9, 7)] });
    assert(names(easy) === '0:7 3:2 6:2dom7 9:7', names(easy));
});

test('play chords: the same chords in give the same Easy chords out, and the input is left as it was', () => {
    const chords = [c(0, 0), c(1.5, 7, 'maj', 11), c(2, 9, 'min7'), c(4, 5, 'add9')];
    const before = JSON.stringify(chords);
    const a = simplifyChords({ key: 'C', timeSignature: '4/4' }, { chords });
    const b = simplifyChords({ key: 'C', timeSignature: '4/4' }, { chords });
    assert(JSON.stringify(a) === JSON.stringify(b) && JSON.stringify(chords) === before, 'pure');
    assert(names(a) === '0:0 2:9min 4:5', names(a));
});
