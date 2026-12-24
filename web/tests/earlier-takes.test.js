// A beta singer's part asked for in another key, and their own earlier parts heard while they record the next
// (js/beta.js, js/earlier-takes.js, js/stores/session.js): the project is in the key asked for and stays there, the
// earlier take plays where that part's guide would, and it's never in what's sent.
import { api, useTransport } from '/js/api.js';
import { mockFetch } from '/js/api-mock.js';
import { engine } from '/js/audio.js';
import { startBetaRecording } from '/js/beta.js';
import { alignedTake } from '/js/beta-outbox.js';
import { betaStatus } from '/js/beta-status.js';
import { useDatabase } from '/js/db.js';
import { earlierParts, othersWith } from '/js/earlier-takes.js';
import { loadProjects, projects, deleteProject } from '/js/stores/projects.js';
import { changeKey, closeSession, openSession, ready, session, setSpeed, storeTake, takeOf } from '/js/stores/session.js';
import { loadTemplate } from '/js/templates.js';
import { encodeWav } from '/js/wav.js';
import { keyChoices } from '/js/admin/singers.js';
import { assert, close, test } from './harness.js';

const RATE = 48000;
const VERSION = (await loadTemplate('amazing-grace')).version;

/** beta.parts.list's item, as far as the app reads it. */
const part = (id, partKey, transpose = 0, more = {}) => ({ id, partKey, transpose, key: transpose ? 'E' : 'G', kind: 'part', template: { id: 'amazing-grace', version: VERSION, key: 'G' }, latestSubmission: null, guides: [], ...more });

const tone = (hz, seconds = 2, level = 0.3) => Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => level * Math.sin((2 * Math.PI * hz * i) / RATE));

/** A tone's frequency, by its zero crossings (from 0.5 s in, for a second). */
function hzOf(samples, rate) {
    let crossings = 0;
    for (let i = Math.round(rate / 2); i < Math.round(rate * 1.5); i++) if (samples[i - 1] < 0 && samples[i] >= 0) crossings++;
    return crossings;
}

/** A database of its own, empty, and the address bar put back after (startBetaRecording opens the studio). */
async function beta(name, body) {
    const here = location.pathname + location.search;
    useDatabase(`stackapella-test-${name}`);
    await loadProjects();
    for (const p of [...projects.all]) await deleteProject(p.id);
    useTransport(mockFetch);
    try {
        await body();
    } finally {
        await closeSession();
        useTransport(mockFetch);
        useDatabase('stackapella-test');
        history.replaceState(null, '', here);
    }
}

const slot = (key) => session.parts.find((p) => p.templatePartKey === key);
const kindOf = (key) => session.guideVoices[slot(key).id]?.kind;
const heardIn = (key) => engine.parts.get(`${slot(key).id}:guide`).buffer;

/** Records `samples` as `asked`'s take, as the studio keeps one, and closes the project. */
async function sung(asked, parts, samples) {
    const project = await startBetaRecording(asked, { parts });
    await openSession(project.id);
    const mine = slot(asked.partKey);
    await storeTake(mine, { frames: samples.length, sampleRate: RATE, offsetSeconds: 0, nudgeSeconds: 0, peaks: [], takeId: `take-${asked.id}` }, samples);
    await closeSession();
}

test('beta keys: earlier parts are the same song, version and key, never this part itself', () => {
    const alto = part('a', 'alto', -3);
    const list = [alto, part('s', 'soprano', -3), part('own', 'soprano', 0), part('again', 'alto', 0), { ...part('old', 'bass', -3), template: { id: 'amazing-grace', version: VERSION - 1 } }, { ...part('x', 'tenor', -3), template: { id: 'ode-to-joy', version: VERSION } }, { id: 'clip', kind: 'clip', template: null, partKey: null }];
    assert(JSON.stringify(earlierParts(alto, list)) === JSON.stringify([{ assignmentId: 's', partKey: 'soprano' }]), JSON.stringify(earlierParts(alto, list)));
    assert(earlierParts(alto, undefined).length === 0, 'no list, no earlier parts');

    // F sharp asked for six half steps up and six down is one key: the one in the same octave comes first.
    const high = part('h', 'alto', 6);
    const sopranos = earlierParts(high, [high, part('low', 'soprano', -6), part('e', 'soprano', -3), part('up', 'soprano', 6)]).map((p) => p.assignmentId);
    assert(sopranos.join() === 'up,low', sopranos.join());
});

test('beta keys: a part asked for in E opens in E, and nothing moves it', () => beta('beta-key', async () => {
    const project = await startBetaRecording(part('a', 'alto', -3));
    assert(project.transpose === -3 && project.key === 'E' && project.beta.key === 'E', `${project.transpose}, ${project.key}`);
    await openSession(project.id);
    session.project.transpose = 2;
    await changeKey();
    assert(session.project.transpose === -3 && session.project.key === 'E', `moved to ${session.project.key}`);
}));

test('beta keys: the same part in the song\'s own key has a project of its own', () => beta('beta-both', async () => {
    const inE = await startBetaRecording(part('a', 'alto', -3));
    const inG = await startBetaRecording(part('b', 'alto', 0));
    assert(inE.id !== inG.id && inG.transpose === 0 && inG.key === 'G', `${inG.transpose}, ${inG.key}`);
}));

test('beta keys: the take just recorded plays as that part\'s guide in the next one, and only there', () => beta('beta-earlier', async () => {
    const parts = [part('a', 'alto', -3), part('s', 'soprano', -3), part('g', 'soprano', 0)];
    const take = tone(330);
    const before = take.slice();
    await sung(parts[0], parts, take);

    const project = await startBetaRecording(parts[1], { parts });
    await openSession(project.id);
    assert(await ready(), 'ready to play');
    assert(kindOf('alto') === 'own', `the alto is ${kindOf('alto')}`);
    assert(['soprano', 'tenor', 'bass'].every((key) => kindOf(key) !== 'own'), 'another part has the take');
    const heard = heardIn('alto');
    close(hzOf(heard.getChannelData(0), heard.sampleRate), 330, 2, 'what is heard as the alto');
    assert(take.every((s, i) => s === before[i]), 'the take itself was changed');

    // Recorded beside it, the soprano's take holds only the soprano: what's checked and sent is this.
    const own = tone(494);
    await storeTake(slot('soprano'), { frames: own.length, sampleRate: RATE, offsetSeconds: 0, nudgeSeconds: 0, peaks: [], takeId: 'take-s' }, own);
    const sent = alignedTake(takeOf(slot('soprano')), slot('soprano'));
    assert(sent.length === own.length && sent.every((s, i) => s === own[i]), 'the take to send is not the soprano alone');

    // Slowed down it would sing at another pitch: the guide plays, and the take is back at full speed.
    await setSpeed(0.7);
    await ready();
    assert(kindOf('alto') !== 'own', 'the take played slowed down');
    await setSpeed(1);
    await ready();
    assert(kindOf('alto') === 'own', 'the take did not come back at full speed');
    await closeSession();

    // The soprano in the song's own key hears no alto sung in E.
    const inG = await startBetaRecording(parts[2], { parts });
    await openSession(inG.id);
    await ready();
    assert(kindOf('alto') !== 'own', 'a take in E played in G');
}));

test('beta keys: a take sent from another device plays too, and one that fails leaves the guide', () => beta('beta-sent', async () => {
    const wav = await encodeWav([tone(330)], RATE).arrayBuffer();
    const sent = { id: 'sub1', status: 'submitted', templateVersion: VERSION, url: `${location.origin}/tests/earlier-take.wav` };
    const parts = [part('a', 'alto', -3, { latestSubmission: sent }), part('s', 'soprano', -3)];
    useTransport(async (input, init) => (init?.operation === 'beta.parts.list'
        ? new Response(JSON.stringify({ data: parts }), { headers: { 'Content-Type': 'application/json' } })
        : mockFetch(input, init)));
    const realFetch = window.fetch;
    let answer = () => new Response(wav.slice(0));
    window.fetch = (input, init) => (String(input?.url ?? input) === sent.url ? Promise.resolve(answer()) : realFetch.call(window, input, init));
    try {
        const project = await startBetaRecording(parts[1], { parts });
        await openSession(project.id);
        await ready();
        assert(kindOf('alto') === 'own', `the alto is ${kindOf('alto')}`);
        const heard = heardIn('alto');
        close(hzOf(heard.getChannelData(0), heard.sampleRate), 330, 2, 'what is heard as the alto');
        await closeSession();

        answer = () => new Response('', { status: 403 }); // a link past its 15 minutes
        await openSession(project.id);
        await ready();
        assert(kindOf('alto') && kindOf('alto') !== 'own', `the alto is ${kindOf('alto')}`);
    } finally {
        window.fetch = realFetch;
    }
}));

/** beta.parts.list answering `parts()` as they are now, and each link its take: `{ url: { samples, rate } }`. */
async function answering(parts, takes, body) {
    const files = new Map();
    for (const [url, { samples, rate }] of Object.entries(takes)) files.set(url, await encodeWav([samples], rate).arrayBuffer());
    useTransport(async (input, init) => (init?.operation === 'beta.parts.list'
        ? new Response(JSON.stringify({ data: parts() }), { headers: { 'Content-Type': 'application/json' } })
        : mockFetch(input, init)));
    const realFetch = window.fetch;
    window.fetch = (input, init) => {
        const file = files.get(String(input?.url ?? input));
        return file ? Promise.resolve(new Response(file.slice(0))) : realFetch.call(window, input, init);
    };
    try {
        await body();
    } finally {
        window.fetch = realFetch;
    }
}

const link = (name) => `${location.origin}/tests/${name}.wav`;
const other = (partKey, name = partKey) => ({ partKey, id: `t-${name}`, url: link(name) });
const toneAt = (hz, rate) => Float32Array.from({ length: rate * 2 }, (_, i) => 0.3 * Math.sin((2 * Math.PI * hz * i) / rate));

test('beta keys: another singer\'s take is offered only where they have none of their own', () => {
    const tenor = part('t', 'tenor', -3, { others: [other('soprano'), other('alto')] });
    assert(othersWith(tenor).map((o) => o.partKey).join() === 'soprano,alto', 'both');
    assert(othersWith(tenor, ['alto']).map((o) => o.partKey).join() === 'soprano', 'their own alto comes first');
    assert(othersWith(part('t', 'tenor')).length === 0 && othersWith(undefined).length === 0, 'none said');
});

test('beta keys: another singer\'s accepted take is heard, at any sample rate, and never in what is sent', () => beta('beta-other', async () => {
    const tenor = part('t', 'tenor', -3);
    const takes = { [link('alto')]: { samples: toneAt(330, 44100), rate: 44100 }, [link('soprano')]: { samples: toneAt(494, 48000), rate: 48000 } };
    await answering(() => [tenor], takes, async () => {
        const project = await startBetaRecording(tenor, { parts: [tenor] });
        await openSession(project.id);
        await ready();
        assert(!['other', 'own'].includes(kindOf('alto')), 'nothing accepted yet: the guide');
        await closeSession();

        // Accepted since: there the next time the part is opened, from wherever it's opened.
        tenor.others = [other('alto'), other('soprano')];
        await openSession(project.id);
        await ready();
        assert(kindOf('alto') === 'other' && kindOf('soprano') === 'other', `${kindOf('alto')}, ${kindOf('soprano')}`);
        assert(!['other', 'own'].includes(kindOf('tenor')) && kindOf('bass') !== 'other', 'a part nobody sang');
        assert(session.guideVoices[slot('alto').id].credit === null, 'a name with it');
        close(hzOf(heardIn('alto').getChannelData(0), heardIn('alto').sampleRate), 330, 2, 'the alto, recorded at 44.1 kHz');
        close(hzOf(heardIn('soprano').getChannelData(0), heardIn('soprano').sampleRate), 494, 2, 'the soprano, at 48 kHz');

        const mic = tone(220);
        await storeTake(slot('tenor'), { frames: mic.length, sampleRate: RATE, offsetSeconds: 0, nudgeSeconds: 0, peaks: [], takeId: 'take-t' }, mic);
        const sent = alignedTake(takeOf(slot('tenor')), slot('tenor'));
        assert(sent.length === mic.length && sent.every((s, i) => s === mic[i]), 'the take to send is not the mic alone');
    });
}));

test('beta keys: their own take of a part is heard before another singer\'s', () => beta('beta-own-first', async () => {
    const parts = [part('a', 'alto', -3), part('t', 'tenor', -3, { others: [other('alto'), other('soprano')] })];
    const takes = { [link('alto')]: { samples: toneAt(262, RATE), rate: RATE }, [link('soprano')]: { samples: toneAt(494, RATE), rate: RATE } };
    await answering(() => parts, takes, async () => {
        await sung(parts[0], parts, tone(330));
        const project = await startBetaRecording(parts[1], { parts });
        await openSession(project.id);
        await ready();
        assert(kindOf('alto') === 'own' && kindOf('soprano') === 'other', `${kindOf('alto')}, ${kindOf('soprano')}`);
        close(hzOf(heardIn('alto').getChannelData(0), heardIn('alto').sampleRate), 330, 2, 'their own alto');
    });
}));

test('beta keys: in the song\'s own key no other singer\'s take is asked about', () => beta('beta-own-key', async () => {
    const tenor = part('t', 'tenor', 0, { others: [other('alto')] });
    let asked = 0;
    await answering(() => { asked++; return [tenor]; }, {}, async () => {
        const project = await startBetaRecording(tenor, { parts: [tenor] });
        await openSession(project.id);
        await ready();
        assert(asked === 0 && kindOf('alto') !== 'other', `asked ${asked} times, the alto is ${kindOf('alto')}`);
    });
}));

test('beta keys: Admin offers the song\'s own key first, then 7 half steps either way, by name', () => {
    const keys = keyChoices('G');
    assert(keys.length === 15 && keys[0].value === 0 && keys[0].label.startsWith('G'), JSON.stringify(keys[0]));
    const e = keys.find((k) => k.value === -3);
    assert(e.label === 'E, 3 half steps lower', e.label);
    assert(keys.find((k) => k.value === 1).label.endsWith('1 half step higher'), keys.find((k) => k.value === 1).label);
    assert(Math.max(...keys.map((k) => Math.abs(k.value))) === 7, 'further than 7');
    assert(keyChoices(undefined).length === 0, 'no song, no keys');
});

test('beta keys: the key chosen in Admin is sent, for a part and for an invite', async () => {
    const sent = [];
    useTransport(async (input, init) => {
        sent.push(JSON.parse(init.body));
        return new Response(JSON.stringify({ data: {} }), { status: 201, headers: { 'Content-Type': 'application/json' } });
    });
    try {
        const alto = { templateId: 'amazing-grace', partKey: 'alto', transpose: -3, minutes: 30 };
        await api.admin.beta.assignments.create('abc', alto);
        await api.admin.beta.singers.create({ name: 'Ada Example', parts: [alto] });
        assert(sent[0].transpose === -3, `a part: ${JSON.stringify(sent[0])}`);
        assert(sent[1].parts[0].transpose === -3, `an invite: ${JSON.stringify(sent[1])}`);
    } finally {
        useTransport(mockFetch);
    }
});

test('beta keys: accepted in another key says accepted, never an alternate voice', () => {
    assert(betaStatus({ status: 'accepted', transpose: -3 }).label === 'beta.status.kept', 'in E');
    assert(betaStatus({ status: 'accepted', transpose: 0 }).label === 'beta.status.accepted', 'in its own key');
    assert(betaStatus({ status: 'retake', transpose: -3 }).label === 'beta.status.retake', 'a retake');
});
