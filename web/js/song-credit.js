// Whose harmony a song's sheet music carries, from the song's own credits: the full score, a part, the printed sheet and
// the MusicXML and MIDI files all say it this way, as the song's page does (App\Support\Pages\SongCredit, the same rule).
// "Arranged by Stackapella" is only for parts that are ours ("Stackapella, on Petrie's harmony" too). Parts that are the
// composer's or a printed book's name them, word for word as the credit does: "Harmony: Philip P. Bliss (1876), adapted by
// Stackapella". A person's own song says who arranged it, and claims nothing for us. Pure: the site's pages load it with
// the engraver, so the words come in as `t` (js/i18n.js's, which brings Vue).

/** The licence line of a song somebody made or brought in themselves (creator.js, sheet-import.js), never one of ours. */
const OWN = /^(made in Stackapella|by someone else)/; // i18n-ignore: as the song's file says it

/** Whether a song is one of ours (or a copy of one), so its file names Stackapella and its licence. */
export function isLibrarySong(template) {
    return !!template?.licence && !OWN.test(template.licence.arrangement ?? '');
}

/** `{ kind: 'arranged' | 'arrangement' | 'harmony', name }`, or null for a song with no such credit. */
export function harmonyCredit(template) {
    const name = (template?.credits?.arrangement ?? '').replace(/\s*\(draft\)$/, '').trim();
    if (!name) return null;
    if (!isLibrarySong(template) || /^Stackapella(?!['’])/.test(name)) return { kind: 'arranged', name };
    return { kind: /^Stackapella/.test(name) ? 'arrangement' : 'harmony', name };
}

/** The credit as a line: "Arranged by Stackapella", "Harmony: John Stainer's four parts, adapted by Stackapella", or ''; `t` words it. */
export function harmonyLine(template, t) {
    const credit = harmonyCredit(template);
    if (!credit) return '';
    if (credit.kind === 'harmony') return t('print.harmonyBy', { name: credit.name });
    return credit.kind === 'arranged' ? t('print.arrangedBy', { name: credit.name }) : t('print.arrangement', { name: credit.name });
}
