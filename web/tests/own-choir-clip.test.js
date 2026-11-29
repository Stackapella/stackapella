// The slow tune offered once for a voice made from a quick one (js/own-choir.js betterClip): only a listed clip tune
// the server doesn't mark slow; never held notes, a slow tune, or a song's own tune.
import { betterClip, ownChoir } from '/js/own-choir.js';
import { assert, test } from './harness.js';

const TUNES = [
    { templateId: 'amazing-grace', stopBeat: 36, songId: 'amazing-grace', slow: true, recommended: true },
    { templateId: 'voice-capture', stopBeat: null, songId: 'happy-birthday', slow: false, recommended: false },
    { templateId: 'joy-to-the-world', stopBeat: 63, songId: 'joy-to-the-world', slow: false, recommended: false },
];
const voice = (templateId) => ({ savedAt: '2026-11-28T10:00:00Z', clipListen: { templateId } });

test('own choir: a quick tune\'s voice is offered the recommended slow one; held notes and slow tunes never', () => {
    const kept = ownChoir.data;
    try {
        ownChoir.data = { clipSongs: TUNES, voice: null };
        const offer = betterClip(voice('voice-capture'));
        assert(offer?.made === 'voice-capture' && offer.better === 'amazing-grace', JSON.stringify(offer));
        assert(betterClip(voice('joy-to-the-world'))?.better === 'amazing-grace', 'Joy to the World is quick too');
        assert(betterClip(voice('amazing-grace')) === null, 'a slow tune: nothing to offer');
        assert(betterClip(voice('voice-capture-guided')) === null, 'held notes: nothing to offer');
        assert(betterClip(voice('silent-night-own-song')) === null, 'a song not listed: nothing to offer');
        assert(betterClip(null) === null, 'no voice');
        ownChoir.data = { clipSongs: TUNES.map((t) => ({ ...t, recommended: false })), voice: null };
        assert(betterClip(voice('voice-capture')) === null, 'no recommended tune: nothing to offer');
    } finally {
        ownChoir.data = kept;
    }
});
