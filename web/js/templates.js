// Harmony templates: ready-made arrangements in web/templates/<id>.json (format in
// docs/templates-plan.md). Times are in beats from beat 0 (the first pickup beat); pitches are
// MIDI note numbers; a part's lyrics ride on its notes (a note without one continues a word).

import { api } from './api.js';
export { firstPhrase } from './first-phrase.js';
import { locale, t, tk } from './i18n.js';
import { local } from './storage.js';
import { fetchFile } from './silence.js';
import { beatsPerBar, TIME_SIGNATURES } from './theme.js';
import { barAt, lengthBeats } from './bars.js';

export { lengthBeats };

/** The songs free for everyone, bundled with the app (docs/decisions.md, "Four songs free", then Twinkle and Row, 2026-12-23, and Los pollitos dicen, 2026-12-27). The free course uses only these. */
export const FREE_SONGS = ['amazing-grace', 'are-you-sleeping', 'michael-row', 'happy-birthday', 'twinkle-twinkle-little-star', 'row-row-row', 'los-pollitos-dicen'];

// The two official sets: SATB, and barbershop's tenor, lead (the tune), baritone and bass.
const PART_NAMES = { soprano: tk('parts.soprano'), alto: tk('parts.alto'), tenor: tk('parts.tenor'), lead: tk('parts.lead'), baritone: tk('parts.baritone'), bass: tk('parts.bass') };

/** A template part's name in the person's language (part names are keys, not stored English). */
export function templatePartName(part) {
    return PART_NAMES[part?.key] ? t(PART_NAMES[part.key]) : part?.name ?? '';
}

/**
 * A project part's name: a template slot that still has its template's name shows it translated;
 * a part the singer named (or renamed) keeps their name.
 */
export function slotName(slot, template) {
    const part = slot?.templatePartKey ? template?.parts.find((p) => p.key === slot.templatePartKey) : null;
    return part && slot.name === part.name ? templatePartName(part) : slot?.name ?? '';
}

export class TemplateError extends Error {}

/**
 * Every song on the shelf: the free ones the app carries, then the rest of the library from the
 * catalogue (`library: false` for only those). Drafts (not yet checked by a musician) show as
 * showDrafts() says.
 */
export async function listTemplates({ drafts = showDrafts(), library = true } = {}) {
    const index = await fetchJson('/templates/index.json');
    const bundled = await Promise.all(index.templates.map((id) => loadBundled(id)));
    if (!library) return bundled.filter((t) => t.reviewed || drafts); // only the songs the app carries
    // The rest of the library from the catalogue, as summaries (never their notes) until one is started.
    const { catalogue, loadCatalogue } = await import('./stores/catalogue.js');
    await loadCatalogue();
    const rest = catalogue.list.filter((entry) => !index.templates.includes(entry.id)).map(songSummary);
    const all = [...bundled, ...rest];
    return all.filter((t) => t.reviewed || drafts);
}

/**
 * The song a link asks for (a song page's Start), on its own, never waiting on the whole catalogue (/api/templates): one
 * the app carries from its file; a library song from the library's one song (templates.show), only for someone signed
 * in, since a guest may hear an open song (`grant: "open"`) but needs a free account to start it, which the catalogue's
 * `access` says. Null otherwise (a guest's library song, a draft not shown, one not available here, none such): the
 * catalogue's summary then decides, as before. The first-open speed pass, 2026-11-13: from a song page, the sheet waited
 * on the catalogue's server time.
 */
export async function linkedTemplate(id, { signedIn = false, drafts = showDrafts() } = {}) {
    try {
        const index = await fetchJson('/templates/index.json');
        const template = index.templates.includes(id) ? await loadBundled(id) : signedIn ? await loadTemplate(id) : null;
        return template && (template.reviewed || drafts) ? template : null;
    } catch (error) {
        if (!(error instanceof TemplateError) && !error?.code) console.warn('The linked song did not load on its own', error);
        return null;
    }
}

/**
 * A song the app doesn't carry, as the catalogue lists it: its title, parts and ranges, its preview
 * clip and whether a guest may start it (`access`). `summary: true`:
 * loadTemplate() fetches the song itself.
 */
export function songSummary(entry) {
    return {
        id: entry.id,
        version: entry.version,
        title: entry.title,
        description: entry.description ?? '',
        difficulty: entry.difficulty,
        genre: entry.genre ?? [],
        key: entry.key,
        tempo: entry.tempo,
        timeSignature: entry.timeSignature,
        reviewed: entry.reviewed,
        access: entry.access,
        previewUrl: entry.previewUrl ?? null,
        parts: entry.parts.map((p) => ({ key: p.key, name: p.name, range: p.range })),
        voicings: entry.voicings ?? {}, // who sings for each number of singers: the card's "2 to 4"
        openedAt: entry.openedAt ?? null, // when it opened in the library (Home's New tag: song-news.js)
        season: entry.season ?? null, // a collection in season ({ key: 'carols', until }), or null
        group: entry.group ?? null, // the /songs group it's under (SongCollections::group), for the library's filters
        titles: entry.titles ?? {}, // its own title in a language that names it so ({ es: '…' }), shown and searched there
        songVersions: entry.songVersions ?? [], // its versions free here (song-versions.js): the UK's beside the song's own
        summary: true,
    };
}

/**
 * Whether a song can be started now: every library song with an account (Plus is for groups, Hillel
 * 2026-11-07: "lets make the main thing pay to use in a group"); a guest, the free songs (the rest
 * play their clip, and a free account starts them).
 */
export function canStart(song, signedIn) {
    return !song.summary || signedIn || song.access === 'free';
}

// Before the launch (the server's `prelaunch`, remembered so the first list after opening is right)
// and for an admin, every draft shows (Hillel's call: the full library while testing).
const drafts = { prelaunch: local.get('stackapella.prelaunch') === '1', admin: false, listeners: new Set() };

/** What the server says (auth.config's `prelaunch`) and whether an admin is signed in; the shelf lists again when it changes. */
export function setDraftsFor({ prelaunch = drafts.prelaunch, admin = drafts.admin } = {}) {
    const changed = drafts.prelaunch !== !!prelaunch || drafts.admin !== !!admin;
    Object.assign(drafts, { prelaunch: !!prelaunch, admin: !!admin });
    local.set('stackapella.prelaunch', drafts.prelaunch ? '1' : '');
    if (changed) drafts.listeners.forEach((listener) => listener());
}

/** Calls `listener` when drafts start or stop showing; returns the way to stop. */
export function onDraftsChange(listener) {
    drafts.listeners.add(listener);
    return () => drafts.listeners.delete(listener);
}

/**
 * Drafts show before the launch and to admins (docs/decisions.md, "drafts before launch"), on this
 * machine (localhost, or a Herd *.test site), on a `beta.` host, and in a browser that once opened
 * the app with ?drafts=1 (remembered, so they survive moving around the app and a tunnel's changing
 * address; ?drafts=0 forgets it). After the launch, on the app's own host, they hide.
 */
export function showDrafts(host = location.hostname) {
    const asked = new URLSearchParams(location.search).get('drafts');
    if (asked !== null) {
        local.set('stackapella.drafts', asked === '0' ? '' : '1');
    }
    const thisMachine = ['localhost', '127.0.0.1'].includes(host) || host.endsWith('.test');
    return drafts.prelaunch || drafts.admin || thisMachine || host.startsWith('beta.') || local.get('stackapella.drafts') === '1';
}

/**
 * A song in full: one the app carries (the free songs), one of the person's own on this
 * device, else from the account (templates.show: every library song with an account since 2026-11-07;
 * someone's own by its link or a choir group).
 */
export async function loadTemplate(id) {
    const index = await fetchJson('/templates/index.json');
    if (index.templates.includes(id)) return loadBundled(id);
    // One of the person's own, kept on this device (docs/template-creator-plan.md).
    const { ownTemplate } = await import('./stores/templates.js');
    const own = await ownTemplate(id);
    if (own) return validateTemplate(structuredClone(own));
    const { data } = await api.templates.show(id);
    // Its own title in other languages comes with the catalogue, not the song's file: carried, so a project started from
    // it keeps showing "Noche de paz" in Spanish (song-titles.js songTitle, project-title.js shownTitle).
    const { catalogue } = await import('./stores/catalogue.js');
    const titles = catalogue.list.find((entry) => entry.id === id)?.titles;
    return validateTemplate(titles && Object.keys(titles).length ? { ...data.template, titles } : data.template);
}

function loadBundled(id) {
    return fetchJson(`/templates/${encodeURIComponent(id)}.json`).then(validateTemplate);
}

async function fetchJson(url) {
    const response = await fetchFile(url);
    if (!response.ok) {
        throw new TemplateError(`Couldn't load ${url} (${response.status})`);
    }
    return response.json();
}

/** The numbers of singers a template can be sung by (from its voicings, or all its parts). */
export function singerOptions(template) {
    const counts = Object.keys(template.voicings ?? {}).map(Number).sort((a, b) => a - b);
    return counts.length ? counts : [template.parts.length];
}

/** The parts for `singers` singers, in the template's part order. */
export function partsFor(template, singers = Math.max(...singerOptions(template))) {
    const keys = template.voicings?.[String(singers)];
    // An instrument part plays whoever sings: it isn't one of the singers.
    return keys ? template.parts.filter((p) => keys.includes(p.key) || p.kind === 'instrument') : template.parts;
}

// A song's section names as the templates write them, in the page's language where the name is a generic one (Verse 2,
// Refrain, Ending); a lyric's first line ("Deep river") or a letter ("A2") stays as written, in the song's language
// (docs/languages/es-glossary.md). English shows the template's own words.
const SECTION_WORDS = {
    Verse: tk('songSection.verse'),
    Refrain: tk('songSection.refrain'),
    Chorus: tk('songSection.refrain'),
    Ending: tk('songSection.ending'),
    Round: tk('songSection.round'),
    'Soprano alone': tk('songSection.sopranoAlone'), // i18n-ignore: a template's section name
    'Alto joins': tk('songSection.altoJoins'), // i18n-ignore: a template's section name
    'Bass joins': tk('songSection.bassJoins'), // i18n-ignore: a template's section name
    'All parts': tk('songSection.allParts'), // i18n-ignore: a template's section name
    'First half': tk('songSection.firstHalf'), // i18n-ignore: a template's section name
    'First half again': tk('songSection.firstHalfAgain'), // i18n-ignore: a template's section name
    'Second half': tk('songSection.secondHalf'), // i18n-ignore: a template's section name
    'Second half again': tk('songSection.secondHalfAgain'), // i18n-ignore: a template's section name
    'The call': tk('songSection.theCall'), // i18n-ignore: a template's section name
    'First time': tk('songSection.firstTime'), // i18n-ignore: a template's section name
    'Second time': tk('songSection.secondTime'), // i18n-ignore: a template's section name
    'Third time, softly': tk('songSection.thirdTimeSoftly'), // i18n-ignore: a template's section name
};

/** A section's name as the page shows it (above): the template's words, or a generic name in the page's language. */
export function sectionName(name) {
    if (!name || locale.lang === 'en' || locale.lang.startsWith('en-')) return name;
    const verse = /^Verse (\d+)( again)?$/.exec(name);
    if (verse) return verse[2] ? t('songSection.verseNAgain', { n: verse[1] }) : t('songSection.verseN', { n: verse[1] });
    const day = /^Day (\d+)$/.exec(name); // The Twelve Days of Christmas
    if (day) return t('songSection.dayN', { n: day[1] });
    return SECTION_WORDS[name] ? t(SECTION_WORDS[name]) : name;
}

/** Every phrase in order, with its section's name. */
export function phrases(template) {
    return template.sections.flatMap((section) =>
        section.phrases.map(([startBeat, endBeat], index) => ({ section: section.name, index, startBeat, endBeat })),
    );
}

/**
 * A part's lyrics as lines of syllables; a note marked `br` starts a new line. With the song's
 * other parts, a part that comes in mid-word (the alto's "maz-" after the melody's pickup "A-")
 * gets the word's start too, marked `borrowed`: shown, never lit, since this part doesn't sing it.
 * Each syllable's `end` is where its last note ends (a melisma's notes held on it carry it on), so a
 * chord over the words goes on the syllable sounding when it starts (stage.js placeChords).
 */
export function lyricLines(part, others = []) {
    const lines = [];
    let sung = null; // the syllable the notes are on, while a melisma goes on
    for (const note of part.guide.notes) {
        if (note.br || !lines.length) {
            lines.push({ startBeat: note.beat, endBeat: note.beat + note.length, syllables: [] });
        }
        const line = lines[lines.length - 1];
        line.endBeat = note.beat + note.length;
        if (note.lyric) {
            const before = line.syllables.length ? null : wordStartBefore(note, part, others);
            if (before) line.syllables.push({ beat: before.beat, text: before.lyric, borrowed: true, end: Math.min(note.beat, before.beat + before.length) });
            sung = { beat: note.beat, text: note.lyric, end: note.beat + note.length };
            line.syllables.push(sung);
        } else if (sung && note.beat <= sung.end + 1e-6) {
            sung.end = note.beat + note.length; // a melisma: the same syllable, held on
        } else {
            sung = null;
        }
    }
    return lines.filter((line) => line.syllables.length);
}

/** Another part's syllable that starts the word `note` goes on with, sung just before it, if any. */
function wordStartBefore(note, part, others) {
    const own = part.guide.notes.filter((n) => n.lyric && n.beat < note.beat).at(-1);
    if (own?.lyric.endsWith('-')) return null; // its own word, going on
    for (const other of others) {
        if (other === part || other.key === part.key) continue;
        const notes = other.guide.notes;
        const i = notes.findIndex((n) => Math.abs(n.beat - note.beat) < 1e-6 && n.lyric === note.lyric);
        const start = i > 0 ? notes.slice(0, i).filter((n) => n.lyric).at(-1) : null;
        if (start?.lyric.endsWith('-') && start.beat < note.beat && start.beat >= (own ? own.beat + 1e-6 : -Infinity)) return start;
    }
    return null;
}

/** Checks a template thoroughly and returns it; throws a TemplateError naming every problem. */
const NOTE_FIELDS = new Set(['beat', 'length', 'pitch', 'lyric', 'br']); // contract/schemas/template.json, $defs.note

/**
 * A template made by the creator, put right before it's kept or sent (Hillel's 422 on a Start from
 * chords song): a note without a whole-number pitch goes (a rest, where a transcription once left a
 * NaN), each part's range fits its notes again, and chords from the song's end on go (each lasts
 * to the next or the end, so they did nothing). Returns `{ template, changed }`.
 */
export function repairTemplate(template) {
    let changed = false;
    const parts = template.parts.map((part) => {
        if (part.guide?.type !== 'notes') return part;
        // Only the schema's fields: the creator's working marks (Check's `sure`, a hum's) never leave
        // the device, as the account refuses a note with any other field.
        const notes = part.guide.notes.filter((n) => Number.isFinite(n.pitch)).map((n) => {
            const fit = Number.isInteger(n.pitch) ? n : { ...n, pitch: Math.round(n.pitch) };
            return Object.keys(fit).every((key) => NOTE_FIELDS.has(key)) ? fit : Object.fromEntries(Object.entries(fit).filter(([key]) => NOTE_FIELDS.has(key)));
        });
        const moved = notes.length !== part.guide.notes.length || notes.some((n, i) => n !== part.guide.notes[i]);
        const pitches = notes.map((n) => n.pitch);
        const range = pitches.length ? { low: Math.min(...pitches), high: Math.max(...pitches) } : part.range;
        const refit = pitches.length && (moved || !Number.isFinite(part.range?.low) || !Number.isFinite(part.range?.high) || part.range.low > range.low || part.range.high < range.high);
        if (!moved && !refit) return part;
        changed = true;
        return { ...part, ...(refit ? { range: { ...part.range, ...range } } : {}), guide: { ...part.guide, notes } };
    });
    const end = Math.max(0, ...parts.flatMap((p) => (p.guide?.notes ?? []).map((n) => n.beat + n.length)));
    // Both kinds of chords end with the notes (Play along's Easy chords too: validateTemplate holds them to the song).
    const cut = (list) => list?.filter((c, i) => i === 0 || c.beat < end - 1e-6);
    const chords = cut(template.chords);
    const playChords = cut(template.playChords);
    if (chords && chords.length !== template.chords.length) changed = true;
    if (playChords && playChords.length !== template.playChords.length) changed = true;
    return { changed, template: changed ? { ...template, parts, ...(chords ? { chords } : {}), ...(playChords ? { playChords } : {}) } : template };
}

// The server's twin (server/app/Support/Templates/TemplateRules.php) refuses the same files.
const MAX_PARTS = 6;
const PART_KEY = /^[a-z][a-z0-9-]{0,39}$/;

/** The song builder's record (optional): 1 to 64 bars of short numerals, at most 16 sections, swing and mix 0 to 1. */
function builderProblems(builder, need) {
    if (!builder || typeof builder !== 'object' || Array.isArray(builder)) return;
    const barsOk = (bars) => Array.isArray(bars) && bars.length > 0 && bars.length <= 64 && bars.every((bar) => Array.isArray(bar) && bar.length > 0 && bar.every((n) => typeof n === 'string' && n !== '' && [...n].length <= 12));
    const progression = builder.progression;
    const isObject = (v) => v && typeof v === 'object' && !Array.isArray(v);
    need(!isObject(progression) || barsOk(progression.bars), 'builder: the progression needs 1 to 64 bars of numerals (up to 12 characters each)');
    need(!isObject(progression) || progression.swing === undefined || (Number.isFinite(progression.swing) && progression.swing >= 0 && progression.swing <= 1), 'builder: swing must be 0 to 1');
    for (const level of Object.values(builder.mix ?? {})) need(Number.isFinite(level) && level >= 0 && level <= 1, 'builder: each mix level must be 0 to 1');
    const sections = Array.isArray(builder.sections) ? builder.sections : [];
    need(sections.length <= 16, 'builder: at most 16 sections');
    for (const section of sections) need(isObject(section) && barsOk(section.bars), 'builder: each section needs at most 64 bars of numerals (up to 12 characters each)');
}

/**
 * A song's own copy, to change or to keep. A song isn't always plain: the singer's own (`{ ...project.template }`) and one with its titles from
 * the catalogue have Vue's objects inside them, at any depth, and structuredClone refuses those. A song is JSON, so it's copied as that.
 */
export function songCopy(template) {
    return JSON.parse(JSON.stringify(template));
}

export function validateTemplate(t) {
    const problems = [];
    const need = (ok, message) => ok || problems.push(message);
    need(typeof t?.id === 'string' && /^[a-z0-9-]+$/.test(t.id), 'id must be lowercase letters, digits and dashes');
    need(Number.isInteger(t?.version) && t.version >= 1, 'version must be a whole number from 1');
    need(typeof t?.title === 'string' && t.title.trim(), 'title is missing');
    need(typeof t?.reviewed === 'boolean', 'reviewed must be true or false');
    need(Number.isFinite(t?.tempo) && t.tempo >= 30 && t.tempo <= 300, 'tempo must be 30 to 300');
    need(typeof t?.key === 'string', 'key is missing');
    need(TIME_SIGNATURES.includes(t?.timeSignature), `timeSignature must be one of ${TIME_SIGNATURES.join(', ')}`);
    // How it's sung (docs/vibrato-plan.md): the song's, and a part's own; free when unsaid. Metadata, no version.
    const STYLES = ['straight', 'free', 'vibrato'];
    need(t?.style === undefined || STYLES.includes(t.style), `style must be one of ${STYLES.join(', ')}`);
    need((t?.parts ?? []).every((p) => p.style === undefined || STYLES.includes(p.style)), `a part's style must be one of ${STYLES.join(', ')}`);
    need(t?.licence && typeof t.licence === 'object', 'licence is missing');
    const perBar = beatsPerBar(t?.timeSignature);
    need(Number.isFinite(t?.pickupBeats) && t.pickupBeats >= 0 && t.pickupBeats < perBar, 'pickupBeats must be 0 or more, and less than a bar');
    // A song whose time signature changes (docs/meters-plan.md): each change a known metre, after the last, on a bar line of
    // the metre before it, and a change (not the same metre again). A beat keeps its length across a change.
    if (t?.meters !== undefined) {
        need(Array.isArray(t.meters) && t.meters.length > 0, 'meters must be a list of changes, or left out');
        need(!Array.isArray(t.meters) || t.meters.length <= 200, 'meters: at most 200 changes');
        let previous = { beat: t.pickupBeats ?? 0, timeSignature: t.timeSignature };
        for (const [i, m] of (Array.isArray(t.meters) ? t.meters : []).entries()) {
            const name = `meters[${i}]`;
            need(Number.isFinite(m?.beat) && m.beat > previous.beat, `${name}: beat must come after the change before it (and after the pickup)`);
            need(TIME_SIGNATURES.includes(m?.timeSignature), `${name}: timeSignature must be one of ${TIME_SIGNATURES.join(', ')}`);
            need(m?.timeSignature !== previous.timeSignature, `${name}: the same time signature as before it`);
            const earlier = { timeSignature: t.timeSignature, pickupBeats: t.pickupBeats ?? 0, meters: t.meters.slice(0, i) };
            need(!Number.isFinite(m?.beat) || barAt(earlier, m.beat).downbeat, `${name}: beat ${m?.beat} is not on a bar line`);
            if (Number.isFinite(m?.beat) && m.beat > previous.beat) previous = m;
        }
    }
    // The printed bar numbers (theory.js numberBars): each mark on a whole bar's line, after the one before it, its bar a
    // whole number from 1 and the same as the one before or higher (a slow bar written as two of ours shows its number on both).
    if (t?.barNumbers !== undefined) {
        need(Array.isArray(t.barNumbers) && t.barNumbers.length > 0 && t.barNumbers.length <= 200, 'barNumbers must be a list of at most 200, or left out');
        let previous = null;
        for (const [i, m] of (Array.isArray(t.barNumbers) ? t.barNumbers : []).entries()) {
            const name = `barNumbers[${i}]`;
            need(Number.isFinite(m?.beat) && m.beat >= (t.pickupBeats ?? 0) - 1e-6 && barAt(t, m.beat).downbeat, `${name}: beat must be on a bar line, from the first whole bar`);
            need(Number.isInteger(m?.bar) && m.bar >= 1, `${name}: bar must be a whole number from 1`);
            need(!previous || (m?.beat > previous.beat && m?.bar >= previous.bar), `${name}: must come after the one before it, with the same bar or a higher one`);
            if (Number.isFinite(m?.beat)) previous = m;
        }
    }
    need(Array.isArray(t?.parts) && t.parts.length > 0, 'parts are missing');
    need((t?.parts?.length ?? 0) <= MAX_PARTS, `parts: at most ${MAX_PARTS}`);
    const keys = new Set();
    for (const part of t?.parts ?? []) {
        const name = `part "${part?.key}"`;
        need(typeof part?.key === 'string' && !keys.has(part.key), `${name}: key missing or repeated`);
        need(typeof part?.key === 'string' && PART_KEY.test(part.key), `${name}: key must be lower-case letters, digits and dashes, starting with a letter (up to 40)`);
        need(part?.kind === undefined || ['voice', 'instrument'].includes(part.kind), `${name}: kind must be voice or instrument`);
        keys.add(part?.key);
        need(typeof part?.name === 'string' && part.name !== '' && [...part.name].length <= 40, `${name}: name is missing or over 40 characters`);
        const range = part?.range;
        need(range && range.low <= range.high, `${name}: range needs low <= high`);
        need(part?.guide?.type === 'notes' && Array.isArray(part.guide.notes) && part.guide.notes.length, `${name}: guide needs notes`);
        let end = -Infinity;
        for (const [i, note] of (part?.guide?.notes ?? []).entries()) {
            const at = `${name}, note ${i + 1}`;
            need(Number.isFinite(note.beat) && note.beat >= 0, `${at}: beat must be 0 or more`);
            need(Number.isFinite(note.length) && note.length > 0, `${at}: length must be more than 0`);
            need(Number.isInteger(note.pitch), `${at}: pitch must be a MIDI note number`);
            need(note.beat >= end - 1e-9, `${at}: starts before the previous note ends (one note at a time, in order)`);
            if (range) need(note.pitch >= range.low && note.pitch <= range.high, `${at}: pitch ${note.pitch} is outside the part's range`);
            end = note.beat + note.length;
        }
    }
    for (const key of t?.order ?? []) {
        need(keys.has(key), `order names a part that doesn't exist: ${key}`);
    }
    // One set of voices, never a mix (the server's TemplateRules): SATB, or barbershop (a lead or a baritone).
    need(!((keys.has('lead') || keys.has('baritone')) && (keys.has('soprano') || keys.has('alto'))), 'parts: SATB (soprano, alto, tenor, bass) or barbershop (tenor, lead, baritone, bass), never a mix');
    const melody = (t?.parts ?? []).find((p) => p.melody)?.key;
    for (const [count, list] of Object.entries(t?.voicings ?? {})) {
        need(/^[1-8]$/.test(count) && Array.isArray(list) && list.length === Number(count), `voicings: "${count}" must list exactly ${count} parts`);
        need(new Set(list).size === list.length && list.every((key) => keys.has(key)), `voicings: "${count}" names a missing or repeated part`);
        need(!melody || list.includes(melody), `voicings: "${count}" must include the melody (${melody})`);
    }
    const total = problems.length ? 0 : lengthBeats(t);
    for (const section of t?.sections ?? []) {
        const name = `section "${section?.name}"`;
        need(section.startBeat >= 0 && section.endBeat > section.startBeat && (!total || section.endBeat <= total + 1e-9), `${name}: must lie inside the song`);
        let previous = section.startBeat;
        for (const [start, stop] of section.phrases ?? []) {
            need(start >= previous - 1e-9 && stop > start && stop <= section.endBeat + 1e-9, `${name}: phrases must be in order and inside the section`);
            previous = stop;
        }
    }
    // Chords underneath (optional): each lasts to the next one's beat, so in order and inside the song.
    let previousChord = -1;
    for (const [i, chord] of (t?.chords ?? []).entries()) {
        const beat = Number.isFinite(chord?.beat) ? chord.beat : -1;
        need(beat >= 0 && beat > previousChord && (!total || beat < total), `chord ${i}: beats must be ascending, from 0, inside the song`);
        previousChord = beat;
    }
    // Play along's Easy chords (optional, docs/play-along-plan.md): the same rules as chords; checked needs them.
    let previousPlay = -1;
    for (const [i, chord] of (t?.playChords ?? []).entries()) {
        const beat = Number.isFinite(chord?.beat) ? chord.beat : -1;
        need(beat >= 0 && beat > previousPlay && (!total || beat < total), `play chord ${i}: beats must be ascending, from 0, inside the song`);
        previousPlay = beat;
    }
    need(t?.playChecked !== true || (t?.playChords ?? []).length > 0, 'playChecked needs playChords');
    builderProblems(t?.builder, need);
    if (problems.length) {
        throw new TemplateError(`Template ${t?.id ?? '(no id)'}: ${problems.join('; ')}`);
    }
    return t;
}
