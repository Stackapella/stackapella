// Easy chords for Play along (js/play-chords.js): strong beats, a change that stays where it comes, no slash basses, triads with V7 kept,
// repeats merged.
import { easyChord, simplifyChords, strongBeats } from '/js/play-chords.js';
import { assert, test } from './harness.js';

const c = (beat, root, quality = 'maj', bass = null) => ({ beat, root, quality, bass });
const names = (list) => list.map((x) => `${x.beat}:${x.root}${x.quality === 'maj' ? '' : x.quality}${x.bass === null ? '' : '/' + x.bass}`).join(' ');

test('play chords: a 4/4 bar\'s strong beats are 1 and 3, 3/4 and 6/8 bars on their first, after a pickup', () => {
    assert(strongBeats({ timeSignature: '4/4' }, 8).join() === '0,2,4,6', strongBeats({ timeSignature: '4/4' }, 8).join());
    assert(strongBeats({ timeSignature: '3/4' }, 9).join() === '0,3,6', strongBeats({ timeSignature: '3/4' }, 9).join());
    assert(strongBeats({ timeSignature: '6/8' }, 6).join() === '0,2,4', 'six-eight counts dotted quarters, one strong beat a bar');
    assert(strongBeats({ timeSignature: '12/8' }, 8).join() === '0,2,4,6', 'twelve-eight is a bar of four');
    assert(strongBeats({ timeSignature: '3/4', pickupBeats: 1 }, 7).join() === '0,1,4', 'the pickup is its own short bar');
});

test('play chords: passing chords go, repeats merge, a change that stays is played where it comes', () => {
    const song = { key: 'G', timeSignature: '4/4' };
    // G, a passing D on beat 2, C on beat 3 and Am on beat 4 (passing), then G again.
    const easy = simplifyChords(song, { chords: [c(0, 7), c(1, 2), c(2, 0), c(3, 9, 'min'), c(4, 7), c(6, 7)] });
    assert(names(easy) === '0:7 2:0 4:7', names(easy));
    // A change on beat 2 that's still there on beat 3 is played on beat 2: held back, the old chord would sit under a tune that moved.
    const stays = simplifyChords(song, { chords: [c(0, 7), c(1, 0)] });
    assert(names(stays) === '0:7 1:0', names(stays));
    // Between two beats, it's played on the next whole one.
    assert(names(simplifyChords(song, { chords: [c(0, 7), c(0.5, 0), c(4, 7)] })) === '0:7 1:0 4:7', 'a hand changes on the beat');
    assert(names(simplifyChords(song, { chords: [c(0, 7), c(1.5, 0), c(4, 7)] })) === '0:7 2:0 4:7', 'or on the strong beat, when that comes first');
    // In a quick song a one-beat chord goes by too fast, so the change waits for the strong beat.
    assert(names(simplifyChords({ ...song, tempo: 92 }, { chords: [c(0, 7), c(1, 0)] })) === '0:7 1:0', 'at 92');
    assert(names(simplifyChords({ ...song, tempo: 96 }, { chords: [c(0, 7), c(1, 0), c(4, 7)] })) === '0:7 2:0 4:7', 'at 96');
    // But not for the last chord: the song would end on the one before it.
    assert(names(simplifyChords({ ...song, tempo: 96 }, { chords: [c(0, 7), c(2, 2, 'dom7'), c(3, 7)] })) === '0:7 2:2dom7 3:7', 'home, on beat 4');
    assert(simplifyChords(song, { chords: [] }).length === 0 && simplifyChords({ key: 'G' }).length === 0, 'no chords, no Easy chords');
});

test('play chords: a chord that lasts half a bar or more is played, though the next strong beat has another', () => {
    const waltz = { key: 'G', timeSignature: '3/4' };
    assert(names(simplifyChords(waltz, { chords: [c(0, 2), c(1, 7), c(3, 2)] })) === '0:2 1:7 3:2', 'two beats of three');
    assert(names(simplifyChords(waltz, { chords: [c(0, 2), c(2, 7), c(3, 2)] })) === '0:2', 'one beat of three goes by');
    assert(names(simplifyChords({ key: 'G', timeSignature: '6/8' }, { chords: [c(0, 7), c(1, 2), c(2, 7)] })) === '0:7 1:2 2:7', 'half of six-eight');
    assert(names(simplifyChords({ ...waltz, tempo: 120 }, { chords: [c(0, 2), c(1, 7), c(3, 2)] })) === '0:2', 'not in a quick waltz');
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
