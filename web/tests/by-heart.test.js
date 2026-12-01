// Learn it by heart (docs/by-heart-plan.md): the ladder's By heart step, each pass's guide, and its second pass's first
// notes set on the audio clock (engine.gainWindows), cleared when the play stops.
import { Engine } from '/engine/engine.js';
import { guideId, HEART_QUIET, PRACTICE_DEFAULTS, voiceLevels } from '/js/practice.js';
import { heartDone, HEART_PASSES, nextStep, STEPS, toStep } from '/js/sing.js';
import { assert, close, test } from './harness.js';

const slot = (id) => ({ id, templatePartKey: id, order: 0, volume: 1, pan: 0, muted: false, solo: false, frames: 0, useGuide: false });

test('by heart: the ladder is Listen, Sing along, On your own, By heart, Record; the passes are kept across steps', () => {
    assert(STEPS.join(' ') === 'listen singAlong own heart record', STEPS.join(' '));
    assert(nextStep('own') === 'heart' && nextStep('heart') === 'record', 'By heart between On your own and Record');
    const progress = { step: 'heart', phrases: { 0: 1 }, heart: { pass: 2 } };
    assert(heartDone(toStep(progress, 'record')) === 2, 'passes kept');
    assert(heartDone(toStep({ step: 'own', phrases: {} }, 'heart')) === 0 && HEART_PASSES === 3, 'none yet');
});

test('by heart: pass 1 has your guide at a third of Sing along level, pass 2 at it, pass 3 off; the others sing', () => {
    const slots = [slot('a'), slot('b')];
    const at = (heartPass) => voiceLevels(slots, { ...PRACTICE_DEFAULTS, focus: 'a', mode: 'singAlong', withOthers: true, heartPass });
    const along = at(0).get(guideId('a'));
    close(at(1).get(guideId('a')).volume, along.volume * HEART_QUIET, 1e-9, 'pass 1 quieter');
    assert(at(1).get(guideId('a')).audible, 'pass 1 heard');
    close(at(2).get(guideId('a')).volume, along.volume, 1e-9, 'pass 2 at Sing along level (heard in windows)');
    assert(!at(3).get(guideId('a')).audible, 'pass 3 off');
    for (const pass of [1, 2, 3]) assert(at(pass).get(guideId('b')).audible, `the other part sings on pass ${pass}`);
});

test('by heart: pass 2 sets the guide on each first note on the audio clock, and stopping puts it back', async () => {
    const engine = new Engine();
    await engine.unlock();
    engine.setLoopback(true);
    const sr = engine.sampleRate;
    engine.setPart('g', new Float32Array(sr * 4).fill(0.1), sr, { volume: 0.35, pan: 0, audible: true, offsetSeconds: 0 });
    const playing = engine.play({ fromSeconds: 0 });
    const placed = engine.gainWindows('g', [{ from: 0.5, to: 1 }, { from: 2, to: 2.5 }]);
    assert(placed.length === 2, `two windows: ${JSON.stringify(placed)}`);
    close(placed[0].from - playing.startTime, 0.5, 1e-6, 'the first window at its project time');
    close(placed[1].to - playing.startTime, 2.5, 1e-6, 'the second window ends at its project time');
    const part = engine.parts.get('g');
    assert(part.windowed, 'windowed');
    engine.updatePart('g', { volume: 0.35, pan: 0, audible: true, offsetSeconds: 0 });
    assert(part.windowed, 'a mix change leaves the windows');
    await engine.stop();
    assert(!part.windowed, 'stopping puts its own level back');
    engine.setLoopback(false);
});
