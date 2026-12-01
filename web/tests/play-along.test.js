// Play along (js/play-along.js): the capo that makes a song's chords easiest, Easy key, I play kept and counted, and
// ?play= links behind the switch.
import { countDaySeven, easyKey, playerChords, playFromLink, playing, setPlay, shapeCost, suggestCapo } from '/js/play-along.js';
import { prefs } from '/js/stores/prefs.js';
import { account } from '/js/stores/account.js';
import { send } from '/js/usage.js';
import { assert, test } from './harness.js';

const c = (beat, root, quality = 'maj') => ({ beat, root, quality, bass: null });
const G_C_D = [c(0, 7), c(3, 0), c(6, 2)];

test('play along: open shapes cost nothing, F half a barre on guitar, Bb half on ukulele, the rest a barre', () => {
    assert(shapeCost(7, 'maj') === 0 && shapeCost(9, 'min') === 0 && shapeCost(11, 'dom7') === 0, 'G, Am, B7 open on guitar');
    assert(shapeCost(5, 'maj') === 1 && shapeCost(10, 'maj') === 2 && shapeCost(1, 'min') === 2, 'F half, Bb and C#m barres on guitar');
    assert(shapeCost(5, 'maj', 'ukulele') === 0 && shapeCost(10, 'maj', 'ukulele') === 1 && shapeCost(4, 'maj', 'ukulele') === 2, 'F open, Bb half, E a barre on ukulele');
    assert(shapeCost(5, 'maj', 'baritone') === 1, 'baritone takes a guitar\'s shapes');
});

test('play along: the capo follows the singer\'s key, the lowest all-open capo up to 5, else fewest barres; ukulele none unless asked', () => {
    assert(suggestCapo(G_C_D).capo === 0, 'G C D: capo 0');
    // Sung a semitone up (Ab Db Eb): capo 1 plays G C D shapes. Two up (A D E) is open already: capo 0.
    const up = suggestCapo(G_C_D, { transpose: 1 });
    assert(up.capo === 1 && up.cost === 0 && up.shapes.map((s) => s.root).sort((a, b) => a - b).join() === '0,2,7', JSON.stringify(up));
    assert(suggestCapo(G_C_D, { transpose: 2 }).capo === 0, 'A D E: no capo needed');
    // In Ab (Ab Db Eb): capo 1 gives G C D.
    assert(suggestCapo([c(0, 8), c(1, 1), c(2, 3)]).capo === 1, 'Ab: capo 1');
    assert(suggestCapo(G_C_D, { transpose: 1, instrument: 'ukulele' }).capo === 0, 'ukulele: no capo by default');
    assert(suggestCapo([c(0, 8), c(1, 1), c(2, 3)], { instrument: 'ukulele', ukuleleCapo: true }).capo === 1, 'ukulele, asked: Ab Db Eb at capo 1 is G C D');
    assert(suggestCapo([]).capo === 0, 'no chords: capo 0');
    // Beginners first: F is a barre, so C F G G7 goes to capo 3 (A D E E7, all open), and with Dm to capo 5 (G C D D7 Am).
    assert(suggestCapo([c(0, 0), c(1, 5), c(2, 7), c(3, 7, 'dom7')]).capo === 3, 'C F G G7: capo 3');
    assert(suggestCapo([c(0, 0), c(1, 5), c(2, 7), c(3, 7, 'dom7'), c(4, 2, 'min')]).capo === 5, 'C F G G7 Dm: capo 5');
    // None all open up to 5 (F#m Bm C#m D#dim...): the fewest barres, the lower capo on a tie; never past 5.
    const hard = suggestCapo([c(0, 6, 'min'), c(1, 11, 'min'), c(2, 1, 'min'), c(3, 3, 'dim')]);
    assert(hard.capo <= 5 && hard.cost > 0, JSON.stringify(hard));
    assert(suggestCapo([c(0, 4), c(1, 9), c(2, 11, 'dom7')]).capo === 0, 'E A B7: open already, capo 0');
    assert(suggestCapo([c(0, 0), c(1, 5), c(2, 7)], { instrument: 'baritone' }).capo === 3, 'baritone follows the guitar');
});

test('play along: Easy key picks the easiest allowed move with no capo, the nearest on a tie', () => {
    const inAb = [c(0, 8), c(1, 1), c(2, 3)];
    assert(easyKey(inAb, { allowed: [-1, 0, 1, 2] }).shift === -1, 'Ab to G');
    assert(easyKey(inAb, { allowed: [0, 2] }).shift === 2, 'only Ab or Bb fit: Bb Eb F (F half a barre) beats three barres');
    assert(easyKey(G_C_D, { allowed: [-2, 0, 3] }).shift === 0, 'already easy: stays');
    assert(easyKey(G_C_D, { allowed: [] }) === null, 'nothing fits: null');
});

test('play along: As written, a checked playChords, else Easy chords made', () => {
    const template = { key: 'G', timeSignature: '3/4', chords: [c(0, 7), c(1, 2), c(3, 0)] };
    assert(playerChords(template, false) === template.chords, 'As written');
    assert(playerChords(template).map((x) => x.root).join() === '7,0', 'made: the passing D goes');
    const checked = [c(0, 7), c(3, 2)];
    assert(playerChords({ ...template, playChords: checked }) === checked, 'a musician\'s playChords first');
});

test('play along: I play kept and counted, offered only with the switch, and a ?play= link with its address cleaned', async () => {
    const had = { config: account.config, me: account.me, play: prefs.play, href: location.href };
    const sent = [];
    const beacon = navigator.sendBeacon;
    navigator.sendBeacon = (url, blob) => (sent.push(blob), true);
    try {
        account.me = null;
        account.config = { usageCounts: true, playAlong: false };
        prefs.play = null;
        send();
        sent.length = 0;
        setPlay('guitar');
        assert(prefs.play?.instrument === 'guitar' && playing() === null, 'kept, but not shown with the switch off');
        account.config = { usageCounts: true, playAlong: true };
        assert(playing() === 'guitar', 'shown with the switch on');
        setPlay('guitar', { leftHanded: true });
        setPlay(null);
        send();
        const kinds = (await Promise.all(sent.map((b) => b.text()))).flatMap((body) => JSON.parse(body).events.map((e) => e.kind));
        assert(kinds.includes('pa_on:guitar') && kinds.includes('pa_off') && kinds.filter((k) => k.startsWith('pa_on')).length === 1, `counted on a change only: ${kinds}`);
        // A link: on, with what was there before for Undo, and the address loses ?play=.
        // pa_d7: on day 7 after turning it on, once.
        setPlay('guitar');
        prefs.play = { ...prefs.play, since: '2026-11-01' };
        assert(!countDaySeven(Date.parse('2026-11-07T12:00:00')) && countDaySeven(Date.parse('2026-11-08T12:00:00')) && !countDaySeven(Date.parse('2026-11-08T13:00:00')), 'day 7, once');
        setPlay(null);
        history.replaceState(null, '', '/tests/?x=1&play=ukulele');
        const got = playFromLink();
        assert(got?.set?.instrument === 'ukulele' && got.before === null && location.search === '?x=1', `${JSON.stringify(got)} ${location.search}`);
        history.replaceState(null, '', '/tests/?play=banjo');
        assert(playFromLink() === null && prefs.play.instrument === 'ukulele', 'an unknown instrument changes nothing');
        account.config = { usageCounts: true, playAlong: false };
        prefs.play = null;
        history.replaceState(null, '', '/tests/?play=guitar');
        assert(playFromLink() === null && prefs.play === null && location.search === '', 'switch off: nothing set, the address cleaned');
    } finally {
        navigator.sendBeacon = beacon;
        account.config = had.config;
        account.me = had.me;
        prefs.play = had.play;
        history.replaceState(null, '', had.href);
    }
});
