// Whether a part's recorded voice may play, apart from what fetches and softens it (recorded-guides.js): lesson 1 asks only this
// (real-key.js) as it opens. Pure.

/**
 * When a part plays its recorded guide: the template's own key, full speed, the version the
 * recording belongs to (`version`, its catalogue entry's), and the singer hasn't chosen the synth.
 */
export function recordingApplies({ recording, version, template, transpose = 0, speed = 1, voice = 'real' }) {
    return !!recording && transpose === 0 && speed === 1 && voice !== 'synth' && version === template.version;
}
